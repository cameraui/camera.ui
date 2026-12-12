import { inject } from '../../container.js';

import type { ActionContext } from '../actions/types.js';
import type { ConditionResult } from './types.js';

export function conditionCooldown(ctx: ActionContext, data: Record<string, unknown>): ConditionResult {
  const periodMs = typeof data.periodMs === 'number' && data.periodMs > 0 ? data.periodMs : 0;
  const key = ctx.resolve((data.key as string) ?? '').trim();
  const passed = inject('automationMemory').pass(ctx.flowId, ctx.nodeId, key, periodMs);
  return { handle: passed ? 'true' : 'false' };
}
