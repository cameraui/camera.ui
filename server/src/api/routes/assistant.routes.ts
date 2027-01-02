import { AssistantController } from '../controllers/assistant.controller.js';
import { needs } from '../middlewares/access.middleware.js';
import { notOnSharedAccount } from '../middlewares/authPermission.middleware.js';
import { validJWTNeeded } from '../middlewares/authValidation.middleware.js';
import {
  assistantChatCancelSchema,
  assistantChatResumeSchema,
  assistantMemoryParamsSchema,
  assistantProfileParamsSchema,
  assistantProfilesQuerySchema,
  assistantScheduleParamsSchema,
  assistantSearchSchema,
  assistantThreadParamsSchema,
  branchAssistantThreadSchema,
  createAssistantProfileSchema,
  createAssistantScheduleSchema,
  patchAssistantProfileSchema,
  patchAssistantScheduleSchema,
  patchAssistantSchema,
  patchAssistantThreadSchema,
  replaceAssistantThreadMessagesSchema,
  testAssistantSchema,
} from '../schemas/assistant.schema.js';

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

export const AssistantRoute: FastifyPluginAsync = async (app: FastifyInstance): Promise<void> => {
  const controller = new AssistantController(app);

  app.route({
    url: '/',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('assistant:write', 'assistant_settings:read')],
    handler: controller.getInfo.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Get assistant settings, status and the available tools',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needs('assistant_settings:write')],
    handler: controller.patchInfo.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Update assistant settings',
      body: patchAssistantSchema,
    },
  });

  app.route({
    url: '/status',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('assistant:write', 'assistant_settings:read')],
    handler: controller.getStatus.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Get the assistant state',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/test',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('assistant_settings:write')],
    config: { audit: false },
    handler: controller.test.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Probe the model with the given (unsaved) settings: connectivity, tool calling, vision',
      body: testAssistantSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/models',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('assistant_settings:write')],
    config: { audit: false },
    handler: controller.models.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'List the models the provider offers for the given (unsaved) settings',
      body: testAssistantSchema,
    },
  });

  app.route({
    url: '/models/unavailable',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('assistant_settings:read')],
    handler: controller.unavailableModels.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'List the ids of the configured models their provider no longer offers',
    },
  });

  app.route({
    url: '/chat',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('assistant:write')],
    handler: controller.chat.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Run one chat turn and stream the answer as server-sent events',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/chat',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('assistant:write')],
    handler: controller.chatResume.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Hydrate a conversation (threadId) or replay a run (runId, resumable stream)',
      querystring: assistantChatResumeSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/chat/cancel',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('assistant:write')],
    handler: controller.chatCancel.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Stop a running chat run',
      body: assistantChatCancelSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/search',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('assistant:write')],
    handler: controller.search.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Turn a wish in words into recordings page filters',
      body: assistantSearchSchema,
    },
  });

  app.route({
    url: '/mcp',
    method: 'POST',
    onRequest: [validJWTNeeded],
    handler: controller.mcp.bind(controller),
    config: { oauthResource: true },
    schema: {
      tags: ['Assistant'],
      summary: 'MCP endpoint (Streamable HTTP, stateless) exposing the assistant tools to external AI clients',
    },
  });

  app.route({
    url: '/mcp',
    method: ['GET', 'DELETE'],
    onRequest: [validJWTNeeded],
    handler: controller.mcpMethodNotAllowed.bind(controller),
    config: { oauthResource: true },
    schema: { hide: true },
  });

  app.route({
    url: '/threads',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('assistant:write')],
    handler: controller.listThreads.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'List the conversations of the current user',
    },
  });

  app.route({
    url: '/threads',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('assistant:write')],
    handler: controller.deleteAllThreads.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Delete every conversation of the current user',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/threads/:threadId',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('assistant:write')],
    preHandler: [controller.threadNeeded.bind(controller)],
    handler: controller.getThread.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Get one conversation with its messages',
      params: assistantThreadParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/threads/:threadId',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needs('assistant:write')],
    preHandler: [controller.threadNeeded.bind(controller)],
    handler: controller.patchThread.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Rename or pin a conversation',
      params: assistantThreadParamsSchema,
      body: patchAssistantThreadSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/threads/:threadId/messages',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('assistant:write')],
    preHandler: [controller.threadNeeded.bind(controller)],
    handler: controller.replaceThreadMessages.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Replace the messages of a conversation',
      params: assistantThreadParamsSchema,
      body: replaceAssistantThreadMessagesSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/threads/:threadId/branch',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('assistant:write')],
    preHandler: [controller.threadNeeded.bind(controller)],
    handler: controller.branchThread.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Copy a conversation up to one message into a new one',
      params: assistantThreadParamsSchema,
      body: branchAssistantThreadSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/threads/:threadId',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('assistant:write')],
    preHandler: [controller.threadNeeded.bind(controller)],
    handler: controller.deleteThread.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Delete a conversation',
      params: assistantThreadParamsSchema,
    },
  });

  app.route({
    url: '/usage',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('assistant:write')],
    handler: controller.getUsage.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Token usage of the current user per month',
    },
  });

  app.route({
    url: '/usage/all',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('assistant_settings:read')],
    handler: controller.getUsageAll.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Token usage of every user per month',
    },
  });

  app.route({
    url: '/usage/all',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('assistant_settings:write')],
    handler: controller.clearUsage.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Reset the token usage of every user',
    },
  });

  app.route({
    url: '/memory',
    method: 'GET',
    onRequest: [validJWTNeeded, notOnSharedAccount, needs('assistant:write')],
    handler: controller.listMemory.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'What the assistant remembers about the current user',
    },
  });

  app.route({
    url: '/memory',
    method: 'DELETE',
    onRequest: [validJWTNeeded, notOnSharedAccount, needs('assistant:write')],
    handler: controller.deleteMemory.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Forget everything about the current user',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/memory/:factId',
    method: 'DELETE',
    onRequest: [validJWTNeeded, notOnSharedAccount, needs('assistant:write')],
    handler: controller.deleteMemoryFact.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Forget one remembered fact',
      params: assistantMemoryParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/profiles',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('assistant:write')],
    handler: controller.listProfiles.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'List the conversation profiles of the current user, admins may name another user',
      querystring: assistantProfilesQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/profiles',
    method: 'POST',
    onRequest: [validJWTNeeded, notOnSharedAccount, needs('assistant:write')],
    handler: controller.createProfile.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Create a conversation profile',
      body: createAssistantProfileSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/profiles/:profileId',
    method: 'PATCH',
    onRequest: [validJWTNeeded, notOnSharedAccount, needs('assistant:write')],
    handler: controller.patchProfile.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Update a conversation profile',
      params: assistantProfileParamsSchema,
      body: patchAssistantProfileSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/profiles/:profileId',
    method: 'DELETE',
    onRequest: [validJWTNeeded, notOnSharedAccount, needs('assistant:write')],
    handler: controller.deleteProfile.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Delete a conversation profile',
      params: assistantProfileParamsSchema,
    },
  });

  app.route({
    url: '/schedules',
    method: 'GET',
    onRequest: [validJWTNeeded, notOnSharedAccount, needs('assistant:write')],
    handler: controller.listSchedules.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'List the scheduled prompts of the current user',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/schedules',
    method: 'POST',
    onRequest: [validJWTNeeded, notOnSharedAccount, needs('assistant:write')],
    handler: controller.createSchedule.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Create a scheduled prompt',
      body: createAssistantScheduleSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/schedules/:scheduleId',
    method: 'PATCH',
    onRequest: [validJWTNeeded, notOnSharedAccount, needs('assistant:write')],
    handler: controller.patchSchedule.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Update a scheduled prompt',
      params: assistantScheduleParamsSchema,
      body: patchAssistantScheduleSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/schedules/:scheduleId',
    method: 'DELETE',
    onRequest: [validJWTNeeded, notOnSharedAccount, needs('assistant:write')],
    handler: controller.deleteSchedule.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Delete a scheduled prompt',
      params: assistantScheduleParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/schedules/:scheduleId/run',
    method: 'POST',
    onRequest: [validJWTNeeded, notOnSharedAccount, needs('assistant:write')],
    handler: controller.runSchedule.bind(controller),
    schema: {
      tags: ['Assistant'],
      summary: 'Run a scheduled prompt now',
      params: assistantScheduleParamsSchema,
    },
  });
};
