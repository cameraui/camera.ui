import { inject } from '../../container.js';
import { MAX_VARIABLE_NAME_LENGTH, MAX_VARIABLE_VALUE_LENGTH } from '../memory.js';

import type { ActionContext } from './types.js';

export function actionVariable(ctx: ActionContext, data: Record<string, unknown>): void {
  const varName = data.variableName as string;
  const operator = (data.operator as string) ?? '=';
  const scope = data.scope === 'automation' || data.scope === 'global' ? data.scope : undefined;

  if (!scope) {
    if (operator === 'clear') ctx.variables.delete(varName);
    else ctx.variables.set(varName, apply(operator, ctx.variables.get(varName), ctx.resolve(data.value as string)));
    return;
  }

  if (!varName) throw new Error('The variable needs a name');
  if (varName.length > MAX_VARIABLE_NAME_LENGTH) throw new Error(`The variable name is longer than ${MAX_VARIABLE_NAME_LENGTH} characters`);
  const memory = inject('automationMemory');
  const readAs = `${scope === 'global' ? 'global' : 'state'}.${varName}`;
  if (operator === 'clear') {
    memory.clear(scope, ctx.flowId, varName);
    ctx.variables.delete(readAs);
    return;
  }

  const next = apply(operator, memory.get(scope, ctx.flowId, varName), ctx.resolve(data.value as string));
  if (next.length > MAX_VARIABLE_VALUE_LENGTH) throw new Error('The value is too large to keep');
  memory.set(scope, ctx.flowId, varName, next, typeof data.ttlMs === 'number' && data.ttlMs > 0 ? data.ttlMs : undefined);
  ctx.variables.set(readAs, next);
}

function apply(operator: string, current: string | undefined, value: string): string {
  if (operator === '+=') return String(Number(current ?? '0') + Number(value));
  if (operator === '-=') return String(Number(current ?? '0') - Number(value));
  return value;
}
