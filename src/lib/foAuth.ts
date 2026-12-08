/**
 * Wajo / Fo Native OAuth2 PKCE Authentication & Session Storage
 *
 * Implements the exact mobile auth flow from ai.wajo.mobile:
 * - PKCE S256 redirect to https://login.wajo.ai/?return_to=wajo://auth&...
 * - POST https://login.wajo.ai/auth/native-redeem
 * - POST https://login.wajo.ai/auth/native-refresh
 * - POST https://login.wajo.ai/auth/native-signout
 * - Plus manual token sign-in fallback when the official Wajo app owns wajo://
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export const WAJO_LOGIN_BASE = 'https://login.wajo.ai';
export const WAJO_REDIRECT_URI = 'wajo://auth';

const SESSION_STORAGE_KEY = 'fomuse.wajo.session.v1';
const VERIFIER_STORAGE_KEY = 'fomuse.wajo.pkce_verifier.v1';

export interface FoAuthSession {
  token: string;
  refreshToken: string;
  userId: string;
  expiresAt?: string;
  orgId?: string;
}

interface NativeSessionWire {
  wajo_token?: string;
  refresh_token?: string;
  user_id?: string;
  session_expires_at?: string;
  first_landing_page?: string;
  token?: string;
  refreshToken?: string;
  userId?: string;
  expiresAt?: string;
}

// ---------------------------------------------------------------------------
// Pure-TypeScript SHA-256 & Base64URL (works in Hermes / iOS / Android / Web)
// ---------------------------------------------------------------------------

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Bytes(ascii: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < ascii.length; i++) {
    bytes.push(ascii.charCodeAt(i) & 0xff);
  }
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while ((bytes.length % 64) !== 56) {
    bytes.push(0);
  }
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
  bytes.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < bytes.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      const j = offset + i * 4;
      w[i] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const hs = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (let i = 0; i < 8; i++) {
    out[i * 4] = (hs[i] >>> 24) & 0xff;
    out[i * 4 + 1] = (hs[i] >>> 16) & 0xff;
    out[i * 4 + 2] = (hs[i] >>> 8) & 0xff;
    out[i * 4 + 3] = hs[i] & 0xff;
  }
  return out;
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function base64UrlEncode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    if (i + 1 < bytes.length) out += B64_CHARS[((b1 & 15) << 2) | (b2 >> 6)];
    if (i + 2 < bytes.length) out += B64_CHARS[b2 & 63];
  }
  return out;
}

export function generateCodeVerifier(): string {
  const bytes = new Uint8Array(32);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return base64UrlEncode(bytes);
}

export function createCodeChallenge(verifier: string): string {
  return base64UrlEncode(sha256Bytes(verifier));
}

// ---------------------------------------------------------------------------
// Session Persistence & OAuth Flows
// ---------------------------------------------------------------------------

function normalizeNativeSession(wire: NativeSessionWire, existing?: FoAuthSession | null): FoAuthSession {
  const token = wire.wajo_token || wire.token || '';
  const refreshToken = wire.refresh_token || wire.refreshToken || existing?.refreshToken || '';
  const userId = wire.user_id || wire.userId || existing?.userId || '';
  const expiresAt = wire.session_expires_at || wire.expiresAt;
  if (!token) {
    throw new Error('Wajo auth response did not include a session token.');
  }
  return { token, refreshToken, userId, expiresAt, orgId: existing?.orgId };
}

export async function getStoredSession(): Promise<FoAuthSession | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FoAuthSession;
    return parsed?.token ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveSession(session: FoAuthSession): Promise<void> {
  await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export async function clearSession(): Promise<void> {
  await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
}

export async function prepareWajoPkceLogin(): Promise<{ loginUrl: string; codeVerifier: string }> {
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = createCodeChallenge(codeVerifier);
  await AsyncStorage.setItem(VERIFIER_STORAGE_KEY, codeVerifier);

  const params = new URLSearchParams({
    return_to: WAJO_REDIRECT_URI,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });

  return {
    loginUrl: `${WAJO_LOGIN_BASE}/?${params.toString()}`,
    codeVerifier,
  };
}

export async function redeemWajoAuthCode(code: string, codeVerifier?: string): Promise<FoAuthSession> {
  const verifier = codeVerifier || (await AsyncStorage.getItem(VERIFIER_STORAGE_KEY)) || '';
  if (!verifier) {
    throw new Error('Missing PKCE verifier. Please start sign-in again.');
  }

  const res = await fetch(`${WAJO_LOGIN_BASE}/auth/native-redeem`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Accept: 'application/json',
    },
    body: JSON.stringify({ code, codeVerifier: verifier }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Login redeem failed (${res.status}): ${errText || res.statusText}`);
  }

  const wire = (await res.json()) as NativeSessionWire;
  const session = normalizeNativeSession(wire);
  await saveSession(session);
  await AsyncStorage.removeItem(VERIFIER_STORAGE_KEY);
  return session;
}

export async function saveManualTokenSession(token: string, refreshToken = ''): Promise<FoAuthSession> {
  const cleanToken = token.trim().replace(/^Bearer\s+/i, '');
  if (!cleanToken) {
    throw new Error('Please enter a valid Wajo token.');
  }
  const session: FoAuthSession = {
    token: cleanToken,
    refreshToken: refreshToken.trim(),
    userId: '',
  };
  await saveSession(session);
  return session;
}

let activeRefreshPromise: Promise<FoAuthSession | null> | null = null;

export async function refreshWajoSession(): Promise<FoAuthSession | null> {
  if (activeRefreshPromise) return activeRefreshPromise;

  activeRefreshPromise = (async () => {
    const current = await getStoredSession();
    if (!current?.refreshToken) return null;

    const res = await fetch(`${WAJO_LOGIN_BASE}/auth/native-refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Accept: 'application/json',
      },
      body: JSON.stringify({ refreshToken: current.refreshToken }),
    });

    if (!res.ok) {
      return null;
    }

    const wire = (await res.json()) as NativeSessionWire;
    const next = normalizeNativeSession(wire, current);
    await saveSession(next);
    return next;
  })();

  try {
    return await activeRefreshPromise;
  } finally {
    activeRefreshPromise = null;
  }
}

export async function signOutWajo(): Promise<void> {
  const current = await getStoredSession();
  if (current?.refreshToken) {
    try {
      await fetch(`${WAJO_LOGIN_BASE}/auth/native-signout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Accept: 'application/json',
        },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });
    } catch {
      // Ignore network sign-out failures and clear local session anyway
    }
  }
  await clearSession();
}

export function extractAuthCodeFromUrl(url: string): string | null {
  try {
    const qIdx = url.indexOf('?');
    if (qIdx === -1) return null;
    const query = url.slice(qIdx + 1).split('#')[0];
    const params = new URLSearchParams(query);
    return params.get('code');
  } catch {
    return null;
  }
}
