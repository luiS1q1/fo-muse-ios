/**
 * Fo Tasks Service — wraps /v1/tasks:mine, :complete, and :hide.
 */

import { completeFoTask, FoTask, hideFoTask, listMyTasks } from '@/lib/foClient';

export type ScheduledAgentTask = {
  id: string;
  title: string;
  status: string;
  statusLine: string;
  sessionId?: string;
  category?: string;
  updatedAt?: string;
};

function mapTask(t: FoTask): ScheduledAgentTask {
  return {
    id: t.id,
    title: t.title || 'Untitled task',
    status: (t.status || 'active').toLowerCase(),
    statusLine: t.statusLine || t.category || 'Fo autonomous task',
    sessionId: t.sessionId,
    category: t.category,
    updatedAt: t.updatedAtMillis ? new Date(t.updatedAtMillis).toLocaleString() : undefined,
  };
}

export async function fetchScheduledAgentTasks(): Promise<ScheduledAgentTask[]> {
  const tasks = await listMyTasks(40);
  return tasks.map(mapTask);
}

export async function markFoTaskComplete(taskId: string): Promise<void> {
  await completeFoTask(taskId);
}

export async function dismissFoTask(taskId: string): Promise<void> {
  await hideFoTask(taskId);
}
