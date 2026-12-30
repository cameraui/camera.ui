import { ServerController } from '../controllers/server.controller.js';
import { needs } from '../middlewares/access.middleware.js';
import { onlyMasterCanDoThisAction } from '../middlewares/authPermission.middleware.js';
import { validJWTNeeded } from '../middlewares/authValidation.middleware.js';
import {
  diagnosticsQuerySchema,
  patchServerSchema,
  serverChangelogQuerySchema,
  serverLanguageSchema,
  serverLocationSchema,
  serverUnitSystemSchema,
  updateServerSchema,
} from '../schemas/server.schema.js';

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

export const ServerRoute: FastifyPluginAsync = async (app: FastifyInstance): Promise<void> => {
  const serverController = new ServerController(app);

  app.route({
    url: '/',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('system:read')],
    handler: serverController.getServerInfo.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Get server info and network addresses',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needs('system:write')],
    handler: serverController.patchServerInfo.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Update server network address settings, restarts go2rtc when the addresses change',
      body: patchServerSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/language',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('system:write')],
    handler: serverController.setLanguage.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Set the instance language for notifications and texts plugins write',
      body: serverLanguageSchema,
    },
  });

  app.route({
    url: '/unit-system',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: serverController.getUnitSystem.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Units readings are shown in, metric or imperial',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/unit-system',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('system:write')],
    handler: serverController.setUnitSystem.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Set the units readings are shown in, metric or imperial',
      body: serverUnitSystemSchema,
    },
  });

  app.route({
    url: '/location',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('system:read')],
    handler: serverController.getLocation.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Location used for sunrise and sunset in automations',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/location',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('system:write')],
    handler: serverController.setLocation.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Set the location used for sunrise and sunset in automations, null removes it',
      body: serverLocationSchema,
    },
  });

  app.route({
    url: '/certificate',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('system:read')],
    handler: serverController.getCertificate.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'State of the custom TLS certificate',
    },
  });

  app.route({
    url: '/certificate',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('system:write'), onlyMasterCanDoThisAction],
    handler: serverController.uploadCertificate.bind(serverController),
    config: {
      multipartOptions: { limits: { fileSize: 512 * 1024, files: 3 } },
    },
    schema: {
      tags: ['Server'],
      summary: 'Upload a custom TLS certificate, key and optional chain',
    },
  });

  app.route({
    url: '/certificate',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('system:write'), onlyMasterCanDoThisAction],
    handler: serverController.removeCertificate.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Remove the custom TLS certificate',
    },
  });

  app.route({
    url: '/endpoints',
    method: 'GET',
    config: { pushToken: true },
    onRequest: [validJWTNeeded],
    handler: serverController.getEndpoints.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Return internal and external base URLs this server is reachable at',
    },
  });

  app.route({
    url: '/version',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('updates:read')],
    handler: serverController.checkVersion.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Check available server versions on npm',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/changelog',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('updates:read')],
    handler: serverController.getServerChangelog.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Get GitHub release notes for a server version',
      querystring: serverChangelogQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/update',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('updates:write')],
    handler: serverController.updateServer.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Install a specific server version',
      description: 'Answers 409 with the workers that would no longer connect after the update, unless confirmWorkers is set.',
      body: updateServerSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/diagnostics',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('system:write')],
    handler: serverController.startDiagnostics.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Check system, video hardware, plugins and cameras, or return the check that is running',
      querystring: diagnosticsQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/diagnostics',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('system:write')],
    handler: serverController.getDiagnostics.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'The running or last check, with a text to share once it is done',
      querystring: diagnosticsQuerySchema,
    },
  });

  app.route({
    url: '/log/download',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('logs:read')],
    handler: serverController.downloadLog.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Download the server log file',
    },
  });

  app.route({
    url: '/log',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('logs:write')],
    handler: serverController.clearLog.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Clear the server log',
    },
  });

  app.route({
    url: '/cert',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('system:read')],
    handler: serverController.downloadCert.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Download the TLS CA certificate',
    },
  });

  app.route({
    url: '/restart',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('system:write', 'updates:write')],
    handler: serverController.restart.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Restart the server process',
    },
  });

  app.route({
    url: '/reset',
    method: 'PUT',
    onRequest: [validJWTNeeded, onlyMasterCanDoThisAction],
    config: { audit: true },
    handler: serverController.reset.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Reset the server to factory defaults',
    },
  });

  app.route({
    url: '/restart/go2rtc',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('streaming:write')],
    handler: serverController.restartGo2rtc.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Restart the go2rtc process',
    },
  });

  app.route({
    url: '/go2rtc',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('config:write')],
    handler: serverController.go2rtcInfo.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Get go2rtc connection info',
    },
  });

  app.route({
    url: '/nats',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('config:write')],
    config: { audit: true },
    handler: serverController.natsInfo.bind(serverController),
    schema: {
      tags: ['Server'],
      summary: 'Get NATS bus connection info',
    },
  });
};
