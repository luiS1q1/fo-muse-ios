/**
 * Chat History Service — backed directly by Wajo Fo Sessions API.
 */

import {
  deleteSession,
  FoSessionSummary,
  generateSessionId,
  getSessionEvents,
  listRecentSessions,
  renameSession,
  searchSessions,
} from '@/lib/foClient';
import { ChatMessage } from '@/types';

export interface FoThread {
  id: string;
  title: string;
  pinned?: boolean;
  updatedAt?: string;
}

function mapSummary(s: FoSessionSummary): FoThread {
  return {
    id: s.sessionId || s.id || '',
    title: s.name || s.sessionName || s.title || 'Untitled chat',
    pinned: Boolean(s.pinned),
    updatedAt: s.lastActivityAt || s.updatedAt || s.createdAt,
  };
}

export async function createFoThread(title?: string): Promise<FoThread> {
  const sessionId = await generateSessionId();
  if (title && title.trim()) {
    renameSession(sessionId, title.trim()).catch(() => {});
  }
  return { id: sessionId, title: title || 'New chat' };
}

export async function listFoThreads(): Promise<{
  pinned: FoThread[];
  recent: FoThread[];
}> {
  const { pinnedSessions, sessions } = await listRecentSessions(40);
  return {
    pinned: pinnedSessions.map(mapSummary).filter((t) => Boolean(t.id)),
    recent: sessions.map(mapSummary).filter((t) => Boolean(t.id)),
  };
}

export async function searchFoThreads(query: string): Promise<FoThread[]> {
  const results = await searchSessions(query, 20);
  return results.map(mapSummary).filter((t) => Boolean(t.id));
}

export async function deleteFoThread(sessionId: string): Promise<void> {
  await deleteSession(sessionId);
}

function extractEventText(ev: any): string {
  if (!ev || typeof ev !== 'object') return '';
  if (typeof ev.text === 'string') return ev.text;
  if (typeof ev.content === 'string') return ev.content;
  if (typeof ev.message === 'string') return ev.message;
  if (typeof ev.chatMessage === 'string') return ev.chatMessage;
  if (ev.userMessage && typeof ev.userMessage === 'object') {
    return ev.userMessage.text || ev.userMessage.content || '';
  }
  if (ev.textFinal && typeof ev.textFinal === 'object') {
    return ev.textFinal.text || '';
  }
  if (Array.isArray(ev.parts)) {
    return ev.parts
      .map((p: any) => (typeof p === 'string' ? p : p?.text || ''))
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

export async function loadFoMessages(sessionId: string): Promise<ChatMessage[]> {
  if (!sessionId) return [];
  const events = await getSessionEvents(sessionId);
  const out: ChatMessage[] = [];

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const text = extractEventText(ev).trim();
    if (!text) continue;

    const author = String(ev.author || ev.role || ev.sender || '').toLowerCase();
    const isUser =
      author === 'user' ||
      author === 'human' ||
      ev.userMessage !== undefined ||
      ev.type === 'user_message';

    const tsRaw = ev.createdAt || ev.timestamp || ev.time;
    const timestamp = tsRaw
      ? new Date(tsRaw).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';

    out.push({
      id: ev.eventId || ev.id || `ev-${i}`,
      sender: isUser ? 'user' : 'agent',
      text,
      timestamp,
    });
  }

  return out;
}
