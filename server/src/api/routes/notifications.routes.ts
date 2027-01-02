import { NotificationsController } from '../controllers/notifications.controller.js';
import { needs } from '../middlewares/access.middleware.js';
import { notOnSharedAccount, onlyTokenWithoutLimitCanDoThisAction } from '../middlewares/authPermission.middleware.js';
import { validJWTNeeded } from '../middlewares/authValidation.middleware.js';
import {
  deviceParamsSchema,
  notificationClearQuerySchema,
  notificationIdsSchema,
  notificationListQuerySchema,
  notificationMuteSchema,
  notificationSeenSchema,
  notificationSettingsSchema,
  notificationTileChoicesQuerySchema,
  notificationTileCommandSchema,
  notificationTileParamsSchema,
  notificationTilesQuerySchema,
  notificationUnmuteQuerySchema,
  registerDeviceSchema,
  updateDeviceSchema,
  webPushImageParamsSchema,
  webPushImageQuerySchema,
} from '../schemas/notifications.schema.js';

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

export const NotificationsRoute: FastifyPluginAsync = async (app: FastifyInstance): Promise<void> => {
  const controller = new NotificationsController(app);

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: controller.list.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'List notifications, newest first',
      querystring: notificationListQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'DELETE',
    onRequest: [validJWTNeeded, notOnSharedAccount],
    handler: controller.clear.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Delete all notifications, or only what the bell shows',
      querystring: notificationClearQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/seen',
    method: 'POST',
    onRequest: [validJWTNeeded],
    handler: controller.markManySeen.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Mark the given notifications as seen, without ids all or only what the bell shows',
      body: notificationSeenSchema.nullish(),
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/delete',
    method: 'POST',
    onRequest: [validJWTNeeded, notOnSharedAccount],
    handler: controller.removeMany.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Delete the given notifications',
      body: notificationIdsSchema,
    },
  });

  app.route({
    url: '/settings',
    method: 'GET',
    onRequest: [validJWTNeeded, onlyTokenWithoutLimitCanDoThisAction],
    handler: controller.getSettings.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Get the notification settings for the current user',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/settings',
    method: 'PUT',
    onRequest: [validJWTNeeded, notOnSharedAccount, onlyTokenWithoutLimitCanDoThisAction],
    handler: controller.setSettings.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Replace the notification settings for the current user',
      body: notificationSettingsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/mute',
    method: 'PUT',
    onRequest: [validJWTNeeded, notOnSharedAccount, onlyTokenWithoutLimitCanDoThisAction],
    handler: controller.mute.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Mute push and desktop alerts for the current user, or only those of the given cameras',
      body: notificationMuteSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/mute',
    method: 'DELETE',
    onRequest: [validJWTNeeded, notOnSharedAccount, onlyTokenWithoutLimitCanDoThisAction],
    handler: controller.unmute.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'End the mute of the current user or of the given cameras, or with a scope the one an automation set, for everyone and cameras only as admin',
      querystring: notificationUnmuteQuerySchema,
    },
  });

  app.route({
    url: '/mute',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: controller.muteState.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Show whether an automation muted push for everyone, the current user or single cameras',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/tiles',
    method: 'GET',
    config: { pushToken: true },
    onRequest: [validJWTNeeded],
    handler: controller.tiles.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'List the sensors an opened camera notification shows, with their state and what a press does',
      querystring: notificationTilesQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/tiles/choices',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: controller.tileChoices.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'List the sensors a camera notification can show and the ones it picks by itself',
      querystring: notificationTileChoicesQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/tiles/:id',
    method: 'POST',
    config: { pushToken: true },
    onRequest: [validJWTNeeded, needs('controls:write', 'locks:write', 'ptz:write')],
    handler: controller.tileCommand.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Switch a sensor from an opened notification',
      params: notificationTileParamsSchema,
      body: notificationTileCommandSchema,
    },
  });

  app.route({
    url: '/devices',
    method: 'GET',
    onRequest: [validJWTNeeded, notOnSharedAccount, onlyTokenWithoutLimitCanDoThisAction],
    handler: controller.listDevices.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'List the registered push devices for the current user',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/devices',
    method: 'POST',
    onRequest: [validJWTNeeded, notOnSharedAccount, onlyTokenWithoutLimitCanDoThisAction],
    handler: controller.registerDevice.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Register a push device',
      body: registerDeviceSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/devices/:id',
    method: 'DELETE',
    onRequest: [validJWTNeeded, notOnSharedAccount, onlyTokenWithoutLimitCanDoThisAction],
    handler: controller.revokeDevice.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Revoke a registered push device',
      params: deviceParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/devices/:id',
    method: 'PATCH',
    onRequest: [validJWTNeeded, notOnSharedAccount, onlyTokenWithoutLimitCanDoThisAction],
    handler: controller.updateDevice.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Update a registered push device',
      params: deviceParamsSchema,
      body: updateDeviceSchema,
    },
  });

  app.route({
    url: '/sources',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: controller.listSources.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'List the available notification sources',
    },
  });

  app.route({
    url: '/history',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: controller.getHistory.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Get the notification history',
    },
  });

  app.route({
    url: '/history',
    method: 'DELETE',
    onRequest: [validJWTNeeded, notOnSharedAccount],
    handler: controller.clearHistory.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Clear the notification history',
    },
  });

  app.route({
    url: '/history/seen',
    method: 'POST',
    onRequest: [validJWTNeeded],
    handler: controller.markManySeen.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Mark all notifications as seen',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/history/:id/seen',
    method: 'POST',
    onRequest: [validJWTNeeded],
    handler: controller.markSeen.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Mark a notification as seen',
      params: deviceParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/history/:id/image',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: controller.historyImage.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Get the stored image of a notification',
      params: deviceParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/web-push',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: controller.webPushKey.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Get the public key browsers sign up for push with',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/web-push/:deviceId/image/:id',
    method: 'GET',
    handler: controller.webPushImage.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Get the image of a browser push',
      params: webPushImageParamsSchema,
      querystring: webPushImageQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/history/:id/video',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: controller.historyVideo.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Get the stored clip of a notification',
      params: deviceParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: controller.get.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Get one notification',
      params: deviceParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id',
    method: 'DELETE',
    onRequest: [validJWTNeeded, notOnSharedAccount],
    handler: controller.remove.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Delete a notification',
      params: deviceParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id/seen',
    method: 'POST',
    onRequest: [validJWTNeeded],
    handler: controller.markSeen.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Mark a notification as seen',
      params: deviceParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:id/unseen',
    method: 'POST',
    onRequest: [validJWTNeeded],
    handler: controller.markUnseen.bind(controller),
    schema: {
      tags: ['Notifications'],
      summary: 'Mark a notification as unseen',
      params: deviceParamsSchema,
    },
  });
};
