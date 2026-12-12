import type { NodeRunStatus } from './types.js';

export function useNodeRunStatus(nodeId: () => string): ComputedRef<NodeRunStatus | undefined> {
  const store = useAutomationsStore();
  return computed(() => {
    const run = store.shownRun;
    if (!run) return undefined;
    return run.entries.findLast((entry) => entry.nodeId === nodeId())?.status ?? 'idle';
  });
}
