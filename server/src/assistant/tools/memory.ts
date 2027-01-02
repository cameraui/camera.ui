import { toolDefinition } from '@tanstack/ai';
import * as zod from 'zod';

import { inject } from '../../container.js';
import { approvalSchema, toolError } from './shared.js';

import type { CoreTool, ToolContext } from './shared.js';

const rememberInput = zod.object({ fact: zod.string().min(3).max(200).describe('One short statement, third person') });
const forgetInput = zod.object({ text: zod.string().min(2).max(200).describe('The fact or a distinctive part of it') });

const remember = toolDefinition({
  name: 'remember',
  description:
    'Remember a fact about the user for future conversations: names of people and pets, which camera watches what, how they want answers. ' +
    'Not for events. Requires user confirmation.',
  needsApproval: true,
  inputSchema: approvalSchema(rememberInput),
  metadata: { chatOnly: true, personal: true },
}).server<ToolContext['context']>(async (args, ctx) => {
  const parsed = rememberInput.safeParse(args);
  if (!parsed.success) return toolError(`Invalid arguments: ${parsed.error.issues.map((i) => i.message).join(', ')}`);
  const added = await inject('assistantManager').memory.add(ctx.context.userId, [parsed.data.fact], ctx.context.threadId);
  return added ? 'Remembered.' : 'Already known.';
});

const forget = toolDefinition({
  name: 'forget_memory',
  lazy: true,
  description: 'Forget remembered facts that match the text. Requires user confirmation.',
  needsApproval: true,
  inputSchema: approvalSchema(forgetInput),
  metadata: { chatOnly: true, personal: true },
}).server<ToolContext['context']>(async (args, ctx) => {
  const parsed = forgetInput.safeParse(args);
  if (!parsed.success) return toolError(`Invalid arguments: ${parsed.error.issues.map((i) => i.message).join(', ')}`);
  const removed = await inject('assistantManager').memory.removeMatching(ctx.context.userId, [parsed.data.text]);
  return removed ? `Forgot ${removed} fact(s).` : 'Nothing matched.';
});

export const memoryTools: CoreTool[] = [remember, forget];
