import { AutomationsController } from '../controllers/automations.controller.js';
import { needs } from '../middlewares/access.middleware.js';
import { validJWTNeeded } from '../middlewares/authValidation.middleware.js';
import {
  automationParamsSchema,
  automationStoreParamsSchema,
  automationStoreQuerySchema,
  bulkDeleteAutomationsSchema,
  bulkPatchAutomationsSchema,
  clearAutomationVariableSchema,
  createAutomationSchema,
  draftAutomationSchema,
  geofenceParamsSchema,
  importBlueprintSchema,
  locationBodySchema,
  patchAutomationSchema,
  webhookBodySchema,
  webhookParamsSchema,
} from '../schemas/automations.schema.js';

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

export const AutomationsRoute: FastifyPluginAsync = async (app: FastifyInstance): Promise<void> => {
  const controller = new AutomationsController(app);

  app.route({
    url: '/',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('automations:read', 'automations_run:write')],
    handler: controller.list.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'List all automations',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needs('automations:write')],
    handler: controller.updateBulk.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Update multiple automations at once',
      body: bulkPatchAutomationsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('automations:write')],
    handler: controller.deleteBulk.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Delete multiple automations at once',
      body: bulkDeleteAutomationsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/store',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('automations:read')],
    handler: controller.storeList.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Browse the community automations store',
      querystring: automationStoreQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/store/:id',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('automations:read')],
    handler: controller.storeItem.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Get a community automation blueprint from the store',
      params: automationStoreParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('automations:read')],
    handler: controller.getById.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Get an automation by ID',
      params: automationParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('automations:write')],
    handler: controller.create.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Create a new automation',
      body: createAutomationSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needs('automations:write')],
    handler: controller.update.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Update an existing automation',
      params: automationParamsSchema,
      body: patchAutomationSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('automations:write')],
    handler: controller.delete.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Delete an automation',
      params: automationParamsSchema,
    },
  });

  app.route({
    url: '/variables',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('automations:read')],
    handler: controller.listVariables.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Values automations keep between runs',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/variables',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('automations:write')],
    handler: controller.clearVariable.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Forget a value an automation keeps between runs',
      body: clearAutomationVariableSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/draft',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('automations:write')],
    config: { audit: false },
    handler: controller.draft.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Let the assistant draft an automation from a description, nothing is saved',
      body: draftAutomationSchema,
    },
  });

  app.route({
    url: '/plugin-methods',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('automations:read')],
    handler: controller.pluginMethods.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'List available plugin action methods',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/import',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('automations:write')],
    handler: controller.importBlueprint.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Import an automation from a blueprint',
      body: importBlueprintSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id/export',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('automations:read')],
    handler: controller.exportBlueprint.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Export an automation as a blueprint',
      params: automationParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id/runs',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('automations:read')],
    handler: controller.listRuns.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'List recent runs of an automation with per-node trace',
      params: automationParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id/trigger',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('automations_run:write')],
    handler: controller.trigger.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Manually trigger an automation',
      params: automationParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/webhook/:webhookId',
    method: 'POST',
    handler: controller.webhook.bind(controller),
    config: { formBody: true },
    schema: {
      tags: ['Automations'],
      summary: 'Fire an automation via webhook',
      params: webhookParamsSchema,
      body: webhookBodySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/location/:geofenceId',
    method: 'POST',
    handler: controller.location.bind(controller),
    schema: {
      tags: ['Automations'],
      summary: 'Submit a geofence location event',
      params: geofenceParamsSchema,
      body: locationBodySchema,
    },
  });
};
