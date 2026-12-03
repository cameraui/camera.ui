import type { FlowSnapshot } from './useFlowHistory.js';

let copied: string | null = null;
let pastes = 0;

export function copyToFlowClipboard(snapshot: FlowSnapshot): void {
  copied = JSON.stringify(snapshot);
  pastes = 0;
}

export function readFlowClipboard(): { snapshot: FlowSnapshot; pastes: number } | undefined {
  if (!copied) return undefined;
  pastes++;
  return { snapshot: JSON.parse(copied), pastes };
}
