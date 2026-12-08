import type { AssistantThreadSummary } from '@shared/types';

export type AssistantThreadGroupKey = 'pinned' | 'today' | 'yesterday' | 'week' | 'month' | 'older';

export interface AssistantThreadGroup {
  key: AssistantThreadGroupKey;
  threads: AssistantThreadSummary[];
}

const GROUP_ORDER: AssistantThreadGroupKey[] = ['pinned', 'today', 'yesterday', 'week', 'month', 'older'];

export function groupThreads(threads: AssistantThreadSummary[]): AssistantThreadGroup[] {
  const buckets = new Map<AssistantThreadGroupKey, AssistantThreadSummary[]>();
  for (const thread of [...threads].sort((a, b) => b.updatedAt - a.updatedAt)) {
    const key = thread.pinned ? 'pinned' : dayGroup(thread.updatedAt);
    buckets.set(key, [...(buckets.get(key) ?? []), thread]);
  }
  return GROUP_ORDER.filter((key) => buckets.has(key)).map((key) => ({ key, threads: buckets.get(key)! }));
}

function dayGroup(timestamp: number): AssistantThreadGroupKey {
  const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(new Date(timestamp))) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days <= 7) return 'week';
  if (days <= 30) return 'month';
  return 'older';
}
