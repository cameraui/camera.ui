import { WorkersController } from '../controllers/workers.controller.js';
import { onlyAdminCanDoThisAction } from '../middlewares/authPermission.middleware.js';
import { validJWTNeeded } from '../middlewares/authValidation.middleware.js';
import {
  agentParamsSchema,
  assignCameraSchema,
  assignPluginSchema,
  createPairingSchema,
  pairWorkerSchema,
  patchWorkersConfigSchema,
  patchWorkerSchema,
  unassignCameraSchema,
  unassignPluginSchema,
  updateWorkerSchema,
} from '../schemas/workers.schema.js';

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

export const WorkersRoute: FastifyPluginAsync = async (app: FastifyInstance): Promise<void> => {
  const workersController = new WorkersController(app);

  app.route({
    url: '/',
    method: 'GET',
    onRequest: [validJWTNeeded, onlyAdminCanDoThisAction],
    handler: workersController.getWorkers.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'List all registered remote workers',
    },
  });

  app.route({
    url: '/frame-links',
    method: 'GET',
    onRequest: [validJWTNeeded, onlyAdminCanDoThisAction],
    handler: workersController.getCrossHostFrameLinks.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'List cameras whose frames go to a detection plugin on another host',
    },
  });

  app.route({
    url: '/config',
    method: 'GET',
    onRequest: [validJWTNeeded, onlyAdminCanDoThisAction],
    handler: workersController.getConfig.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'Get the master workers configuration',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/config',
    method: 'PATCH',
    onRequest: [validJWTNeeded, onlyAdminCanDoThisAction],
    handler: workersController.patchConfig.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'Update the master workers configuration (enable/disable, address, port)',
      body: patchWorkersConfigSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/pairings',
    method: 'POST',
    onRequest: [validJWTNeeded, onlyAdminCanDoThisAction],
    handler: workersController.createPairing.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'Create a one-time pairing code for a new worker, or one that replaces a worker while it is online',
      body: createPairingSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/pair',
    method: 'POST',
    handler: workersController.pair.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'Exchange a pairing code for worker credentials',
      body: pairWorkerSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:agentId',
    method: 'DELETE',
    onRequest: [validJWTNeeded, onlyAdminCanDoThisAction],
    handler: workersController.removeWorker.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'Remove a worker and revoke its credentials',
      params: agentParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/assign',
    method: 'POST',
    onRequest: [validJWTNeeded, onlyAdminCanDoThisAction],
    handler: workersController.assignCamera.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'Assign a camera to a worker agent',
      body: assignCameraSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/unassign',
    method: 'POST',
    onRequest: [validJWTNeeded, onlyAdminCanDoThisAction],
    handler: workersController.unassignCamera.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'Unassign a camera from its worker agent',
      body: unassignCameraSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/assign-plugin',
    method: 'POST',
    onRequest: [validJWTNeeded, onlyAdminCanDoThisAction],
    handler: workersController.assignPlugin.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'Assign a plugin to a worker agent',
      body: assignPluginSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/unassign-plugin',
    method: 'POST',
    onRequest: [validJWTNeeded, onlyAdminCanDoThisAction],
    handler: workersController.unassignPlugin.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'Unassign a plugin from its worker agent',
      body: unassignPluginSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:agentId',
    method: 'PATCH',
    onRequest: [validJWTNeeded, onlyAdminCanDoThisAction],
    handler: workersController.patchWorker.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'Rename a worker or set the addresses its plugins use',
      params: agentParamsSchema,
      body: patchWorkerSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:agentId/restart',
    method: 'POST',
    onRequest: [validJWTNeeded, onlyAdminCanDoThisAction],
    handler: workersController.restartWorker.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'Restart a specific worker agent',
      params: agentParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:agentId/update',
    method: 'POST',
    onRequest: [validJWTNeeded, onlyAdminCanDoThisAction],
    handler: workersController.updateWorker.bind(workersController),
    schema: {
      tags: ['Workers'],
      summary: 'Update a worker agent, to the master version or the one in the body',
      params: agentParamsSchema,
      body: updateWorkerSchema,
    },
  });
};
