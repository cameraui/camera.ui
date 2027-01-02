import { CAMERA_LOG_RIGHTS } from '../../access/catalog.js';
import { CamerasController } from '../controllers/cameras.controller.js';
import { needs, needsOnCamera } from '../middlewares/access.middleware.js';
import { validJWTNeeded, validStreamTokenNeeded } from '../middlewares/authValidation.middleware.js';
import { pages } from '../middlewares/pagination.middleware.js';
import {
  bulkDeleteCamerasSchema,
  bulkPatchCamerasSchema,
  cameraParamsSchema,
  cameraPluginParamsSchema,
  cameraSensorConfigParamsSchema,
  cameraSensorUseParamsSchema,
  cameraSensorUseSchema,
  cameraSourceParamsSchema,
  createCameraSchema,
  extensionTypeQuerySchema,
  patchCameraSchema,
  previewCameraSchema,
  probeQuerySchema,
  scopedPluginParamsSchema,
  scopedSensorParamsSchema,
  snapshotQuerySchema,
  streamParamsSchema,
  streamQuerySchema,
  zoneConfigSchema,
} from '../schemas/cameras.schema.js';
import { paginationQuerySchema } from '../schemas/common.schema.js';
import { patchStorageSchema, setStorageSchema, submitStorageSchema } from '../schemas/storage.schema.js';

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

export const CamerasRoute: FastifyPluginAsync = async (app: FastifyInstance): Promise<void> => {
  const camerasController = new CamerasController(app);

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'GET',
    onRequest: [validJWTNeeded],
    preSerialization: [pages],
    handler: camerasController.list.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'List all cameras',
      querystring: paginationQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('cameras:write')],
    handler: camerasController.insert.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Create a new camera',
      body: createCameraSchema,
    },
  });

  app.route({
    url: '/rooms',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: camerasController.listRooms.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'List all camera rooms',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/streams/:cameraid/:sourcename',
    method: 'GET',
    onRequest: [validStreamTokenNeeded],
    handler: camerasController.getStreamUrl.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Get the custom stream URL for a camera source',
      params: streamParamsSchema,
      querystring: streamQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/streams/:cameraid/:sourcename/talk',
    method: 'GET',
    onRequest: [validStreamTokenNeeded],
    handler: camerasController.getTalkUrl.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Get the talkback URL for a camera source',
      params: streamParamsSchema,
      querystring: streamQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/preview',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('cameras:write', 'sources:write')],
    config: { audit: false },
    handler: camerasController.preview.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Capture a preview snapshot from a stream URL',
      body: previewCameraSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('cameras:write')],
    handler: camerasController.removeAll.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Delete all cameras, or only the ones named in the body',
      body: bulkDeleteCamerasSchema.optional(),
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needs('settings:write', 'privacy:write')],
    handler: camerasController.patchBulk.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Update multiple cameras at once',
      body: bulkPatchCamerasSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname',
    method: 'GET',
    onRequest: [validJWTNeeded, needsOnCamera()],
    handler: camerasController.getByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Get a camera by name or ID',
      params: cameraParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/probe/:sourcename',
    method: 'GET',
    onRequest: [validJWTNeeded, needsOnCamera('sources:read')],
    handler: camerasController.probeSourceByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Probe a camera source for stream information',
      params: cameraSourceParamsSchema,
      querystring: probeQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/info/:sourcename',
    method: 'GET',
    onRequest: [validJWTNeeded, needsOnCamera('sources:read')],
    handler: camerasController.streamSourceInfoByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Get stream info for a camera source',
      params: cameraSourceParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/rtsp',
    method: 'GET',
    onRequest: [validJWTNeeded, needsOnCamera('live:read')],
    handler: camerasController.getRtspUrlsByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Get ready-to-use RTSP URLs for all stream sources of a camera',
      params: cameraParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/snapshot',
    method: 'GET',
    onRequest: [validJWTNeeded, needsOnCamera('live:read')],
    handler: camerasController.getSnapshotByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Get the latest snapshot for a camera, scaled down to fit width and height',
      params: cameraParamsSchema,
      querystring: snapshotQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/extensions',
    method: 'GET',
    onRequest: [validJWTNeeded, needsOnCamera()],
    handler: camerasController.getExtensionsByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'List the assigned plugin extensions for a camera',
      params: cameraParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write', 'privacy:write', 'sources:write', 'rooms:write')],
    handler: camerasController.patchByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Update a camera by name',
      params: cameraParamsSchema,
      body: patchCameraSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/log/download',
    method: 'GET',
    onRequest: [validJWTNeeded, needsOnCamera(...CAMERA_LOG_RIGHTS)],
    handler: camerasController.downloadLog.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Download the log file for a camera',
      params: cameraParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/log',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.clearLog.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Clear the log for a camera',
      params: cameraParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/zone-config',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.patchZoneConfig.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Update motion, object, privacy and alert zones in one call',
      params: cameraParamsSchema,
      body: zoneConfigSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname/config',
    method: 'GET',
    onRequest: [validJWTNeeded, needsOnCamera('settings:read')],
    handler: camerasController.getExtensionConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Get the plugin extension config for a camera',
      params: cameraPluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/@:scope/:pluginname/config',
    method: 'GET',
    onRequest: [validJWTNeeded, needsOnCamera('settings:read')],
    handler: camerasController.getExtensionConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Get the scoped plugin extension config for a camera',
      params: scopedPluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname/config',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.patchExtensionConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Update the plugin extension config for a camera',
      params: cameraPluginParamsSchema,
      body: patchStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/@:scope/:pluginname/config',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.patchExtensionConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Update the scoped plugin extension config for a camera',
      params: scopedPluginParamsSchema,
      body: patchStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname/config',
    method: 'POST',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.submitExtensionConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Submit a plugin extension config action for a camera',
      params: cameraPluginParamsSchema,
      body: submitStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:scope/:pluginname/config',
    method: 'POST',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.submitExtensionConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Submit a scoped plugin extension config action for a camera',
      params: scopedPluginParamsSchema,
      body: submitStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname/config',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.setExtensionConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Reset a plugin extension config key for a camera',
      params: cameraPluginParamsSchema,
      body: setStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:scope/:pluginname/config',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.setExtensionConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Reset a scoped plugin extension config key for a camera',
      params: scopedPluginParamsSchema,
      body: setStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname/sensor/:sensorId/config',
    method: 'GET',
    onRequest: [validJWTNeeded, needsOnCamera('settings:read')],
    handler: camerasController.getSensorConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Get the sensor config for a camera plugin',
      params: cameraSensorConfigParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/@:scope/:pluginname/sensor/:sensorId/config',
    method: 'GET',
    onRequest: [validJWTNeeded, needsOnCamera('settings:read')],
    handler: camerasController.getSensorConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Get the scoped sensor config for a camera plugin',
      params: scopedSensorParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname/sensor/:sensorId/config',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.patchSensorConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Update the sensor config for a camera plugin',
      params: cameraSensorConfigParamsSchema,
      body: patchStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/@:scope/:pluginname/sensor/:sensorId/config',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.patchSensorConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Update the scoped sensor config for a camera plugin',
      params: scopedSensorParamsSchema,
      body: patchStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname/sensor/:sensorId/config',
    method: 'POST',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.submitSensorConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Submit a sensor config action for a camera plugin',
      params: cameraSensorConfigParamsSchema,
      body: submitStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/@:scope/:pluginname/sensor/:sensorId/config',
    method: 'POST',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.submitSensorConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Submit a scoped sensor config action for a camera plugin',
      params: scopedSensorParamsSchema,
      body: submitStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname/sensor/:sensorId/config',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.setSensorConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Reset a sensor config key for a camera plugin',
      params: cameraSensorConfigParamsSchema,
      body: setStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/@:scope/:pluginname/sensor/:sensorId/config',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.setSensorConfigByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Reset a scoped sensor config key for a camera plugin',
      params: scopedSensorParamsSchema,
      body: setStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname/activate',
    method: 'POST',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.activateExtensionByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Activate a plugin extension for a camera',
      params: cameraPluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:scope/:pluginname/activate',
    method: 'POST',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.activateExtensionByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Activate a scoped plugin extension for a camera',
      params: scopedPluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname/deactivate',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.deactivateExtensionByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Deactivate a plugin extension for a camera',
      params: cameraPluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:scope/:pluginname/deactivate',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.deactivateExtensionByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Deactivate a scoped plugin extension for a camera',
      params: scopedPluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/sensors/:sensorId/use',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.setSensorInUse.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Use a sensor on a camera or stop using it. A single sensor type such as PTZ or battery holds one sensor, accessories are used one by one.',
      params: cameraSensorUseParamsSchema,
      body: cameraSensorUseSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname/enable',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.enableExtensionByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Enable a plugin extension assignment for a camera',
      params: cameraPluginParamsSchema,
      querystring: extensionTypeQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:scope/:pluginname/enable',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.enableExtensionByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Enable a scoped plugin extension assignment for a camera',
      params: scopedPluginParamsSchema,
      querystring: extensionTypeQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname/disable',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.disableExtensionByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Disable a plugin extension assignment for a camera',
      params: cameraPluginParamsSchema,
      querystring: extensionTypeQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:scope/:pluginname/disable',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.disableExtensionByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Disable a scoped plugin extension assignment for a camera',
      params: scopedPluginParamsSchema,
      querystring: extensionTypeQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname',
    method: 'POST',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.addExtensionByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Add a plugin extension to a camera',
      params: cameraPluginParamsSchema,
      querystring: extensionTypeQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:scope/:pluginname',
    method: 'POST',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.addExtensionByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Add a scoped plugin extension to a camera',
      params: scopedPluginParamsSchema,
      querystring: extensionTypeQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:pluginname',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.removeExtensionByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Remove a plugin extension from a camera',
      params: cameraPluginParamsSchema,
      querystring: extensionTypeQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname/:scope/:pluginname',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needsOnCamera('settings:write')],
    handler: camerasController.removeExtensionByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Remove a scoped plugin extension from a camera',
      params: scopedPluginParamsSchema,
      querystring: extensionTypeQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:cameraname',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needsOnCamera('cameras:write')],
    handler: camerasController.removeByName.bind(camerasController),
    schema: {
      tags: ['Cameras'],
      summary: 'Delete a camera by name',
      params: cameraParamsSchema,
    },
  });
};
