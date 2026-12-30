import { FrameWorkersController } from '../controllers/frameWorkers.controller.js';
import { needs, needsOnCamera } from '../middlewares/access.middleware.js';
import { validJWTNeeded } from '../middlewares/authValidation.middleware.js';
import { pages } from '../middlewares/pagination.middleware.js';
import { paginationQuerySchema } from '../schemas/common.schema.js';
import { frameWorkerBenchmarkSchema, frameWorkerParamsSchema } from '../schemas/frameWorkers.schema.js';

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

export const FrameWorkersRoute: FastifyPluginAsync = async (app: FastifyInstance): Promise<void> => {
  const frameWorkersController = new FrameWorkersController(app);

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'GET',
    onRequest: [validJWTNeeded],
    preSerialization: [pages],
    handler: frameWorkersController.list.bind(frameWorkersController),
    schema: {
      tags: ['Frame Workers'],
      summary: 'List all frame workers with pagination',
      querystring: paginationQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/perf/benchmark',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('system:write')],
    handler: frameWorkersController.benchmark.bind(frameWorkersController),
    schema: {
      tags: ['Frame Workers'],
      summary: 'Saturate the object detector with test frames and report its throughput',
      body: frameWorkerBenchmarkSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/perf/reset',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('system:write')],
    handler: frameWorkersController.resetPerf.bind(frameWorkersController),
    schema: {
      tags: ['Frame Workers'],
      summary: 'Reset the measured detection performance of all frame workers',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:frameworkername/start',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: frameWorkersController.startByName.bind(frameWorkersController),
    schema: {
      tags: ['Frame Workers'],
      summary: 'Start a frame worker by name',
      params: frameWorkerParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:frameworkername/stop',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: frameWorkersController.stopByName.bind(frameWorkersController),
    schema: {
      tags: ['Frame Workers'],
      summary: 'Stop a frame worker by name',
      params: frameWorkerParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:frameworkername/restart',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: frameWorkersController.restartByName.bind(frameWorkersController),
    schema: {
      tags: ['Frame Workers'],
      summary: 'Restart a frame worker by name',
      params: frameWorkerParamsSchema,
    },
  });
};
