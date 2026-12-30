import * as zod from 'zod';

import { SensorsController } from '../controllers/sensors.controller.js';
import { needs } from '../middlewares/access.middleware.js';
import { validJWTNeeded } from '../middlewares/authValidation.middleware.js';
import {
  bulkDeleteSensorsSchema,
  createSensorDeviceSchema,
  createVirtualSensorSchema,
  patchSensorDeviceSchema,
  patchSensorSchema,
  sensorCommandSchema,
  sensorParamsSchema,
} from '../schemas/sensors.schema.js';

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

export const SensorsRoute: FastifyPluginAsync = async (app: FastifyInstance): Promise<void> => {
  const controller = new SensorsController(app);

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: controller.list.bind(controller),
    schema: {
      tags: ['Sensors'],
      summary: 'List all sensors',
      querystring: zod.object({ camera: zod.string().min(1).optional() }),
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: controller.getById.bind(controller),
    schema: {
      tags: ['Sensors'],
      summary: 'Get a sensor by ID',
      params: sensorParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('sensors:write')],
    handler: controller.createVirtual.bind(controller),
    schema: {
      tags: ['Sensors'],
      summary: 'Create a virtual sensor',
      body: createVirtualSensorSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needs('sensors:write', 'settings:write')],
    handler: controller.update.bind(controller),
    schema: {
      tags: ['Sensors'],
      summary: 'Update a sensor (display name, camera assignments, export, device, capabilities and inputs of a virtual sensor)',
      params: sensorParamsSchema,
      body: patchSensorSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('sensors:write', 'settings:write')],
    handler: controller.deleteBulk.bind(controller),
    schema: {
      tags: ['Sensors'],
      summary: 'Delete multiple sensors at once',
      body: bulkDeleteSensorsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('sensors:write', 'settings:write')],
    handler: controller.delete.bind(controller),
    schema: {
      tags: ['Sensors'],
      summary: 'Delete a sensor',
      params: sensorParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/devices',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('sensors:write', 'settings:write')],
    handler: controller.createDevice.bind(controller),
    schema: {
      tags: ['Sensors'],
      summary: 'Group virtual sensors into a new device',
      body: createSensorDeviceSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/devices/:id',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needs('sensors:write', 'settings:write')],
    handler: controller.updateDevice.bind(controller),
    schema: {
      tags: ['Sensors'],
      summary: 'Update a sensor device (display name, export of all its sensors)',
      params: sensorParamsSchema,
      body: patchSensorDeviceSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/devices/:id',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('sensors:write', 'settings:write')],
    handler: controller.deleteDevice.bind(controller),
    schema: {
      tags: ['Sensors'],
      summary: 'Delete a sensor device with all its sensors',
      params: sensorParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id/history',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: controller.getHistory.bind(controller),
    schema: {
      tags: ['Sensors'],
      summary: 'Get recent state changes of a sensor',
      params: sensorParamsSchema,
      querystring: zod.object({ limit: zod.coerce.number().int().min(1).max(500).optional() }),
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id/command',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('controls:write', 'locks:write', 'ptz:write')],
    handler: controller.command.bind(controller),
    schema: {
      tags: ['Sensors'],
      summary: 'Send a command to a sensor',
      params: sensorParamsSchema,
      body: sensorCommandSchema,
    },
  });
};
