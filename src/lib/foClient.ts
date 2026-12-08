/**
 * Wajo / Fo Direct REST + NDJSON Streaming Client
 *
 * Calls agent.api.wajo.ai and user.api.wajo.ai directly from native iOS/Android
 * (zero intermediate backend required). Uses XMLHttpRequest incremental onprogress
 * for reliable live NDJSON streaming on React Native Hermes.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getStoredSession, refreshWajoSession } from './foAuth';

export const AGENT_API_BASE = 'https://agent.api.wajo.ai';
export const USER_API_BASE = 'https://user.api.wajo.ai';

const AGENT_ID_CACHE_KEY = 'fomuse.wajo.default_agent_id.v1';

type ApiService = 'agent' | 'user';

async function buildHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const session = await getStoredSession();
  if (!session?.token) {
    throw new Error('Not signed in to Wajo.');
  }
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${session.token}`,
    ...(session.orgId ? { 'X-Wajo-Org': session.orgId } : {}),
    ...extra,
  };
  return headers;
}

export async function foFetchJson<T>(
  service: ApiService,
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined>;
  } = {},
  retryOn401 = true
): Promise<T> {
  const base = service === 'agent' ? AGENT_API_BASE : USER_API_BASE;
  let url = `${base}${path}`;

  if (options.query) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && v !== '') {
        params.append(k, String(v));
      }
    }
    const qs = params.toString();
    if (qs) url += (url.includes('?') ? '&' : '?') + qs;
  }

  const method = options.method ?? 'GET';
  const hasBody = options.body !== undefined && method !== 'GET' && method !== 'DELETE';
  const headers = await buildHeaders(
    hasBody ? { 'Content-Type': 'application/json; charset=utf-8' } : undefined
  );

  const res = await fetch(url, {
    method,
    headers,
    body: hasBody ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 401 && retryOn401) {
    const refreshed = await refreshWajoSession();
    if (refreshed) {
      return foFetchJson<T>(service, path, options, false);
    }
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Fo API ${method} ${path} failed (${res.status}): ${text || res.statusText}`);
  }

  const text = await res.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

// ---------------------------------------------------------------------------
// Agents & Sessions
// ---------------------------------------------------------------------------

export interface FoAgentRef {
  id: string;
  name?: string;
  publicName?: string;
  handle?: string;
}

export interface FoSessionSummary {
  sessionId: string;
  id?: string;
  name?: string;
  sessionName?: string;
  title?: string;
  agentId?: string;
  lastActivityAt?: string;
  updatedAt?: string;
  createdAt?: string;
  pinned?: boolean;
  archived?: boolean;
  system?: boolean;
}

export async function getAccessibleAgents(): Promise<FoAgentRef[]> {
  const data = await foFetchJson<{ agents?: FoAgentRef[] }>('agent', '/v1/agents:accessibleRefs');
  return data.agents ?? [];
}

export async function getDefaultAgentId(): Promise<string> {
  const cached = await AsyncStorage.getItem(AGENT_ID_CACHE_KEY);
  if (cached) return cached;

  try {
    const agents = await getAccessibleAgents();
    if (agents.length > 0 && agents[0].id) {
      await AsyncStorage.setItem(AGENT_ID_CACHE_KEY, agents[0].id);
      return agents[0].id;
    }
  } catch {
    // Fallback to handle lookup
  }

  const fo = await foFetchJson<FoAgentRef>('agent', '/v1/agentHandles/fo');
  if (fo?.id) {
    await AsyncStorage.setItem(AGENT_ID_CACHE_KEY, fo.id);
    return fo.id;
  }
  throw new Error('Could not resolve a Fo agent ID for this account.');
}

export async function generateSessionId(agentId?: string): Promise<string> {
  const resolvedAgentId = agentId || (await getDefaultAgentId());
  const data = await foFetchJson<{ sessionId: string }>(
    'agent',
    `/v1/agents/${encodeURIComponent(resolvedAgentId)}/sessions:generateId`,
    { method: 'POST', body: { agentId: resolvedAgentId } }
  );
  if (!data?.sessionId) {
    throw new Error('Fo did not return a sessionId.');
  }
  return data.sessionId;
}

export async function listRecentSessions(pageSize = 30): Promise<{
  sessions: FoSessionSummary[];
  pinnedSessions: FoSessionSummary[];
  nextPageToken?: string;
}> {
  const data = await foFetchJson<{
    sessions?: FoSessionSummary[];
    pinnedSessions?: FoSessionSummary[];
    nextPageToken?: string;
  }>('agent', '/v1/sessions:recent', {
    query: { page_size: pageSize, self_only: true },
  });
  return {
    sessions: data.sessions ?? [],
    pinnedSessions: data.pinnedSessions ?? [],
    nextPageToken: data.nextPageToken,
  };
}

export async function searchSessions(query: string, pageSize = 20): Promise<FoSessionSummary[]> {
  const data = await foFetchJson<{ results?: FoSessionSummary[] }>('agent', '/v1/sessions:search', {
    method: 'POST',
    body: { query, pageSize },
  });
  return data.results ?? [];
}

export async function getSessionEvents(sessionId: string): Promise<any[]> {
  const data = await foFetchJson<{ events?: any[] }>(
    'agent',
    `/v1/sessions/${encodeURIComponent(sessionId)}/events`
  );
  return data.events ?? [];
}

export async function renameSession(sessionId: string, name: string): Promise<void> {
  await foFetchJson('agent', `/v1/sessions/${encodeURIComponent(sessionId)}:rename`, {
    method: 'POST',
    body: { name },
  });
}

export async function deleteSession(sessionId: string): Promise<void> {
  await foFetchJson('agent', `/v1/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
}

export async function stopSessionRun(sessionId: string, dedupKey?: string): Promise<void> {
  await foFetchJson('agent', `/v1/sessions/${encodeURIComponent(sessionId)}:stop`, {
    method: 'POST',
    body: dedupKey ? { dedupKey } : {},
  });
}

// ---------------------------------------------------------------------------
// Live NDJSON Streaming (:run)
// ---------------------------------------------------------------------------

export interface FoStreamCallbacks {
  onTextDelta?: (delta: string, accumulated: string) => void;
  onTextFinal?: (text: string) => void;
  onToolCall?: (toolName: string, raw: any) => void;
  onToolEnd?: (toolName: string, raw: any) => void;
  onCursor?: (cursor: string, runId?: string) => void;
  onDone?: (finalText: string) => void;
  onError?: (errorMessage: string) => void;
}

export interface FoStreamHandle {
  abort: () => void;
}

function extractTextFromFrame(val: any): string {
  if (typeof val === 'string') return val;
  if (val && typeof val === 'object') {
    if (typeof val.text === 'string') return val.text;
    if (typeof val.delta === 'string') return val.delta;
    if (typeof val.content === 'string') return val.content;
    if (typeof val.message === 'string') return val.message;
  }
  return '';
}

function extractToolName(val: any): string {
  if (!val || typeof val !== 'object') return 'tool';
  return val.tool_name || val.toolName || val.name || val.server_id || val.connector_id || 'tool';
}

export async function streamSessionRun(
  sessionId: string,
  chatMessage: string,
  callbacks: FoStreamCallbacks
): Promise<FoStreamHandle> {
  const headers = await buildHeaders({
    'Content-Type': 'application/json; charset=utf-8',
  });

  const url = `${AGENT_API_BASE}/v1/sessions/${encodeURIComponent(sessionId)}:run`;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const utcOffsetMinutes = -new Date().getTimezoneOffset();

  const payload = JSON.stringify({
    chatMessage,
    clientTime: {
      timezone: tz,
      utcOffsetMinutes,
    },
    client: 'fomuse-ios',
  });

  const xhr = new XMLHttpRequest();
  xhr.open('POST', url, true);
  for (const [k, v] of Object.entries(headers)) {
    xhr.setRequestHeader(k, v);
  }

  let processedIndex = 0;
  let lineBuffer = '';
  let accumulatedText = '';
  let finished = false;

  const handleLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed: any;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return;
    }

    const frame = parsed?.result ?? parsed;
    if (!frame || typeof frame !== 'object') return;

    if (typeof frame.streamCursor === 'string') {
      callbacks.onCursor?.(frame.streamCursor, frame.runId);
    }

    if (frame.textDelta !== undefined) {
      const delta = extractTextFromFrame(frame.textDelta);
      if (delta) {
        accumulatedText += delta;
        callbacks.onTextDelta?.(delta, accumulatedText);
      }
    }

    if (frame.textFinal !== undefined) {
      const finalTxt = extractTextFromFrame(frame.textFinal);
      if (finalTxt) {
        accumulatedText = finalTxt;
        callbacks.onTextFinal?.(finalTxt);
      }
    }

    if (frame.toolCall !== undefined) {
      callbacks.onToolCall?.(extractToolName(frame.toolCall), frame.toolCall);
    }

    if (frame.toolEnd !== undefined) {
      callbacks.onToolEnd?.(extractToolName(frame.toolEnd), frame.toolEnd);
    }

    if (frame.error !== undefined) {
      const errMsg = extractTextFromFrame(frame.error) || 'Fo run encountered an error.';
      callbacks.onError?.(errMsg);
    }

    if (frame.runDone !== undefined && !finished) {
      finished = true;
      callbacks.onDone?.(accumulatedText);
    }
  };

  const drainChunk = () => {
    const text = xhr.responseText || '';
    if (text.length <= processedIndex) return;
    const chunk = text.slice(processedIndex);
    processedIndex = text.length;
    lineBuffer += chunk;

    const lines = lineBuffer.split('\n');
    lineBuffer = lines.pop() ?? '';
    for (const line of lines) {
      handleLine(line);
    }
  };

  xhr.onprogress = () => {
    drainChunk();
  };

  xhr.onload = () => {
    drainChunk();
    if (lineBuffer.trim()) {
      handleLine(lineBuffer);
      lineBuffer = '';
    }
    if (xhr.status >= 200 && xhr.status < 300) {
      if (!finished) {
        finished = true;
        callbacks.onDone?.(accumulatedText);
      }
    } else if (!finished) {
      finished = true;
      callbacks.onError?.(`HTTP ${xhr.status}: ${xhr.responseText || xhr.statusText}`);
    }
  };

  xhr.onerror = () => {
    if (!finished) {
      finished = true;
      callbacks.onError?.('Network error while streaming from Fo.');
    }
  };

  xhr.send(payload);

  return {
    abort: () => {
      try {
        xhr.abort();
      } catch {
        // ignore
      }
      stopSessionRun(sessionId).catch(() => {});
    },
  };
}

// ---------------------------------------------------------------------------
// Tasks, Attention / Suggestions, Artifacts, Fompts
// ---------------------------------------------------------------------------

export interface FoTask {
  id: string;
  title: string;
  status?: string;
  statusLine?: string;
  sessionId?: string;
  category?: string;
  updatedAtMillis?: number;
}

export async function listMyTasks(pageSize = 30): Promise<FoTask[]> {
  const data = await foFetchJson<{ tasks?: FoTask[] }>('agent', '/v1/tasks:mine', {
    query: { pageSize },
  });
  return data.tasks ?? [];
}

export async function completeFoTask(taskId: string): Promise<void> {
  await foFetchJson('agent', `/v1/tasks/${encodeURIComponent(taskId)}:complete`, {
    method: 'POST',
    body: {},
  });
}

export async function hideFoTask(taskId: string): Promise<void> {
  await foFetchJson('agent', `/v1/tasks/${encodeURIComponent(taskId)}:hide`, {
    method: 'POST',
    body: {},
  });
}

export interface FoAttentionItem {
  id: string;
  kind?: string;
  category?: string;
  summary?: string;
  suggestedPrompt?: string;
  sessionId?: string;
  createdAt?: string;
}

export async function listMySuggestions(pageSize = 20): Promise<FoAttentionItem[]> {
  const data = await foFetchJson<{ items?: FoAttentionItem[] }>('agent', '/v1/attention:mine', {
    query: {
      kinds: 'ATTENTION_KIND_SUGGESTED_ACTION',
      statuses: 'ATTENTION_STATUS_OPEN',
      pageSize,
    },
  });
  return data.items ?? [];
}

export async function refreshMySuggestions(): Promise<void> {
  await foFetchJson('agent', '/v1/attention/suggestions:refresh', {
    method: 'POST',
    body: {},
  });
}

export interface FoArtifact {
  id: string;
  kind?: string;
  filename?: string;
  content_type?: string;
  byte_size?: number;
  createdAt?: string;
  sessionId?: string;
}

export async function listMyArtifacts(pageSize = 25): Promise<FoArtifact[]> {
  const data = await foFetchJson<{ artifacts?: FoArtifact[] }>('agent', '/v1/artifacts', {
    query: { page_size: pageSize },
  });
  return data.artifacts ?? [];
}

export async function getArtifactSignedUrl(artifactId: string): Promise<string> {
  const data = await foFetchJson<{ signedUrl: string }>(
    'agent',
    `/v1/artifacts/${encodeURIComponent(artifactId)}:signedURL`
  );
  return data.signedUrl;
}

export interface FoFomptCard {
  fompt?: {
    id: string;
    title?: string;
    description?: string;
    items?: any[];
  };
  owner?: {
    displayName?: string;
    foTag?: string;
  };
}

export async function listFomptsFeed(pageSize = 20): Promise<FoFomptCard[]> {
  const data = await foFetchJson<{ fompts?: FoFomptCard[] }>('user', '/v1/users/fompts:feed', {
    query: { page_size: pageSize },
  });
  return data.fompts ?? [];
}

// ---------------------------------------------------------------------------
// Profile, Billing, Connectors, OAuth & MCP
// ---------------------------------------------------------------------------

export interface FoUserProfile {
  email?: string;
  displayName?: string;
  firstName?: string;
  lastName?: string;
  foTag?: string;
  pictureUrl?: string;
}

export interface FoBillingInfo {
  tier?: string;
  tierName?: string;
  status?: string;
  currentPeriodEnd?: string;
  meters?: Array<{ meter?: string; used?: number; limit?: number; resetsAt?: string }>;
}

export async function getUserProfile(): Promise<FoUserProfile> {
  return foFetchJson<FoUserProfile>('user', '/v1/users/me/profile');
}

export async function getMyBilling(): Promise<FoBillingInfo> {
  return foFetchJson<FoBillingInfo>('user', '/v1/users/me/billing');
}

export interface FoOAuthProvider {
  id: string;
  name: string;
  displayName?: string;
}

export interface FoOAuthGrant {
  providerId: string;
  accountKey?: string;
  accountLabel?: string;
  needsReconnect?: boolean;
}

export async function listOAuthProviders(): Promise<FoOAuthProvider[]> {
  const data = await foFetchJson<{ providers?: FoOAuthProvider[] }>('user', '/v1/oauth/providers');
  return data.providers ?? [];
}

export async function listOAuthGrants(): Promise<FoOAuthGrant[]> {
  const data = await foFetchJson<{ grants?: FoOAuthGrant[] }>('user', '/v1/users/me/oauth/grants');
  return data.grants ?? [];
}

export async function getOAuthConnectUrl(providerName: string): Promise<string> {
  const data = await foFetchJson<{ authUrl: string }>('user', '/v1/users/me/oauth/auth-url', {
    method: 'POST',
    body: {
      providerName,
      returnTo: 'fomuse://tools',
    },
  });
  return data.authUrl;
}

export async function revokeOAuthGrant(providerId: string, accountKey?: string): Promise<void> {
  await foFetchJson('user', `/v1/users/me/oauth/grants/${encodeURIComponent(providerId)}`, {
    method: 'DELETE',
    query: accountKey ? { account_key: accountKey } : undefined,
  });
}

export async function listMcpServers(): Promise<Array<{ id?: string; name?: string; url?: string }>> {
  const data = await foFetchJson<{ mcpServers?: Array<{ id?: string; name?: string; url?: string }> }>(
    'agent',
    '/v1/mcp-servers'
  );
  return data.mcpServers ?? [];
}
