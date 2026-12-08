/**
 * Local Multi-Bot / Persona Store
 *
 * Lets the user create specialized Fo teammates (each backed by its own Fo
 * session + custom role/system prompt injected on the first turn).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors } from '@/constants/colors';

const BOTS_STORAGE_KEY = 'fomuse.bots.v1';

export interface FoBotPersona {
  id: string;
  name: string;
  subtitle: string;
  icon: string;
  color: string;
  rolePrompt: string;
  sessionId?: string;
  promptInjected?: boolean;
}

const DEFAULT_BOTS: FoBotPersona[] = [
  {
    id: 'fo-main',
    name: 'Fo',
    subtitle: 'Personal Assistant',
    icon: 'cooper',
    color: Colors.primary,
    rolePrompt: '',
  },
];

export async function loadBots(): Promise<FoBotPersona[]> {
  try {
    const raw = await AsyncStorage.getItem(BOTS_STORAGE_KEY);
    if (!raw) return DEFAULT_BOTS;
    const parsed = JSON.parse(raw) as FoBotPersona[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_BOTS;
  } catch {
    return DEFAULT_BOTS;
  }
}

export async function saveBots(bots: FoBotPersona[]): Promise<void> {
  await AsyncStorage.setItem(BOTS_STORAGE_KEY, JSON.stringify(bots));
}

export async function upsertBot(bot: FoBotPersona): Promise<FoBotPersona[]> {
  const bots = await loadBots();
  const idx = bots.findIndex((b) => b.id === bot.id);
  const next = idx >= 0 ? bots.map((b, i) => (i === idx ? bot : b)) : [...bots, bot];
  await saveBots(next);
  return next;
}

export async function deleteBot(botId: string): Promise<FoBotPersona[]> {
  const bots = await loadBots();
  const next = bots.filter((b) => b.id !== botId);
  const safeNext = next.length > 0 ? next : DEFAULT_BOTS;
  await saveBots(safeNext);
  return safeNext;
}

export async function getBotById(botId: string): Promise<FoBotPersona | undefined> {
  const bots = await loadBots();
  return bots.find((b) => b.id === botId);
}
