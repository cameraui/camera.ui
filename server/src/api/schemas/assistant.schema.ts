import * as zod from 'zod';

import { partialWithoutDefaults } from './common.schema.js';
import { LANGUAGES } from './users.schema.js';
import { validationError } from './validation.js';

export const assistantBuiltinProviderSchema = zod.enum(['openai-compatible', 'ollama', 'openai', 'anthropic', 'gemini', 'openrouter']);

export const assistantProviderSchema = zod.union([assistantBuiltinProviderSchema, zod.string().regex(/^plugin:[a-zA-Z0-9@/._-]{1,200}$/)]);

const usdPerMillion = zod.number().min(0).max(10_000);

export const assistantModelPriceSchema = zod.object({ input: usdPerMillion, cachedInput: usdPerMillion.nullable(), output: usdPerMillion }).strict();

export const assistantModelInputSchema = zod
  .object({
    id: zod.string().trim().min(1).max(64).optional(),
    name: zod.string().trim().max(40).optional(),
    provider: assistantProviderSchema,
    baseURL: zod.string().trim().max(500).nullable().optional(),
    apiKey: zod.string().max(1000).nullable().optional(),
    copyKeyFrom: zod.string().trim().min(1).max(64).optional(),
    model: zod.string().trim().max(200),
    sendImages: zod.boolean().optional(),
    userAccess: zod.boolean().optional(),
    enabled: zod.boolean().optional(),
    contextTokens: zod.number().int().min(1_000).max(400_000).nullable().optional(),
    toolRouting: zod.boolean().nullable().optional(),
    price: assistantModelPriceSchema.nullable().optional(),
    retest: zod.boolean().optional(),
  })
  .strict();

export const patchAssistantSchema = zod
  .object({
    enabled: zod.boolean().optional(),
    models: zod.array(assistantModelInputSchema).max(20).optional(),
    defaultModelId: zod.string().trim().min(1).max(64).nullable().optional(),
    plugins: zod
      .array(zod.object({ pluginId: zod.string().trim().min(1).max(200), modelId: zod.string().trim().min(1).max(64) }).strict())
      .max(50)
      .optional(),
    language: zod.enum(LANGUAGES).nullable().optional(),
    maxIterations: zod.number().int().min(1).max(30).optional(),
    maxToolCalls: zod.number().int().min(1).max(100).optional(),
    contextTokens: zod.number().int().min(8_000).max(400_000).optional(),
    historyThreads: zod.number().int().min(5).max(500).optional(),
    historyImages: zod.number().int().min(0).max(200).optional(),
    terminalEnabled: zod.boolean().optional(),
    webSearchEnabled: zod.boolean().optional(),
    reasoning: zod.enum(['default', 'off', 'low', 'high']).optional(),
    systemPromptExtra: zod.string().max(4000).optional(),
    mcpEnabled: zod.boolean().optional(),
    mcpWrites: zod.boolean().optional(),
    mcpServers: zod
      .array(
        zod
          .object({
            id: zod.string().trim().min(1).max(64).optional(),
            name: zod.string().trim().min(1).max(40),
            url: zod.url().max(500),
            token: zod.string().max(4000).nullable().optional(),
            enabled: zod.boolean().default(true),
            insecure: zod.boolean().default(false),
            userAccess: zod.boolean().optional(),
            toolApproval: zod.record(zod.string().max(200), zod.boolean()).optional(),
          })
          .strict(),
      )
      .max(10)
      .optional(),
    memoryEnabled: zod.boolean().optional(),
  })
  .strict();

export const assistantChatResumeSchema = zod.object({
  runId: zod.coerce.string().min(1).max(128).optional(),
  offset: zod.coerce.string().max(300).optional(),
  threadId: zod.coerce.string().min(1).max(128).optional(),
});

export const assistantChatCancelSchema = zod.object({
  runId: zod.string().min(1).max(128),
});

export const assistantSearchSchema = zod.object({
  text: zod.string().trim().min(1).max(500),
  language: zod.string().max(10).optional(),
  timezone: zod.string().max(64).optional(),
});

export const assistantMemoryParamsSchema = zod.object({
  factId: zod.string().min(1).max(128),
});

export const testAssistantSchema = assistantModelInputSchema;

export const assistantThreadParamsSchema = zod.object({
  threadId: zod.string().min(1).max(128),
});

export const patchAssistantThreadSchema = zod.object({
  title: zod.string().trim().min(1).max(60).optional(),
  pinned: zod.boolean().optional(),
});

export const replaceAssistantThreadMessagesSchema = zod.object({ messages: zod.array(zod.unknown()).max(200) }).strict();

export const branchAssistantThreadSchema = zod.object({ until: zod.number().int().min(0).max(10_000) }).strict();

export const createAssistantProfileSchema = zod
  .object({
    name: zod.string().trim().min(1).max(40),
    modelId: zod.string().trim().max(64).default(''),
    disabledGroups: zod.array(zod.string().max(100)).max(50).default([]),
    instructions: zod.string().max(2000).default(''),
  })
  .strict();

export const patchAssistantProfileSchema = partialWithoutDefaults(createAssistantProfileSchema).strict();

export const assistantProfileParamsSchema = zod.object({
  profileId: zod.string().min(1).max(128),
});

export const assistantProfilesQuerySchema = zod.object({
  user: zod.string().trim().min(1).max(100).optional(),
});

export const assistantScheduleDeliverySchema = zod.enum(['push', 'thread', 'both']);

export const createAssistantScheduleSchema = zod
  .object({
    title: zod.string().trim().min(1).max(80),
    prompt: zod.string().trim().min(1).max(2000),
    cron: zod.string().trim().min(9, validationError('required')).max(100),
    profileId: zod.string().trim().max(64).nullable().optional(),
    modelId: zod.string().trim().max(64).nullable().optional(),
    timezone: zod.string().trim().max(64).optional(),
    language: zod.string().trim().min(2).max(10).optional(),
    deliver: assistantScheduleDeliverySchema.default('push'),
    enabled: zod.boolean().default(true),
  })
  .strict();

export const patchAssistantScheduleSchema = partialWithoutDefaults(createAssistantScheduleSchema).strict();

export const assistantScheduleParamsSchema = zod.object({
  scheduleId: zod.string().min(1).max(128),
});

export type PatchAssistantInput = zod.output<typeof patchAssistantSchema>;
export type TestAssistantInput = zod.output<typeof testAssistantSchema>;
export type AssistantModelInput = zod.output<typeof assistantModelInputSchema>;
export type AssistantProfilesQueryInput = zod.output<typeof assistantProfilesQuerySchema>;
export type AssistantThreadParamsInput = zod.output<typeof assistantThreadParamsSchema>;
export type PatchAssistantThreadInput = zod.output<typeof patchAssistantThreadSchema>;
export type ReplaceAssistantThreadMessagesInput = zod.output<typeof replaceAssistantThreadMessagesSchema>;
export type BranchAssistantThreadInput = zod.output<typeof branchAssistantThreadSchema>;
export type CreateAssistantScheduleInput = zod.output<typeof createAssistantScheduleSchema>;
export type PatchAssistantScheduleInput = zod.output<typeof patchAssistantScheduleSchema>;
export type AssistantScheduleParamsInput = zod.output<typeof assistantScheduleParamsSchema>;
export type CreateAssistantProfileInput = zod.output<typeof createAssistantProfileSchema>;
export type PatchAssistantProfileInput = zod.output<typeof patchAssistantProfileSchema>;
export type AssistantProfileParamsInput = zod.output<typeof assistantProfileParamsSchema>;
export type AssistantMemoryParamsInput = zod.output<typeof assistantMemoryParamsSchema>;
export type AssistantChatResumeInput = zod.output<typeof assistantChatResumeSchema>;
export type AssistantChatCancelInput = zod.output<typeof assistantChatCancelSchema>;
export type AssistantSearchInput = zod.output<typeof assistantSearchSchema>;
