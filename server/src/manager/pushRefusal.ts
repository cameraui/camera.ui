import type { NotifyResult } from '../rpc/interfaces/notification.js';

export function pushRefusal(results: NotifyResult[]): string | undefined {
  if (results.some((result) => result.ok)) return undefined;
  return results.find((result) => !result.held)?.error;
}
