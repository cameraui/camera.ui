import { load } from 'js-yaml';

import { ConfigController } from '../controllers/config.controller.js';
import { needs } from '../middlewares/access.middleware.js';
import { validJWTNeeded } from '../middlewares/authValidation.middleware.js';
import { configQuerySchema, patchConfigSchema } from '../schemas/config.schema.js';
import { patchGo2RtcSchema } from '../schemas/go2rtc.schema.js';
import { settingsPatchSchema } from '../schemas/settings.schema.js';

import type { FastifyInstance, FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

export const ConfigRoute: FastifyPluginAsync = async (app: FastifyInstance): Promise<void> => {
  const configController = new ConfigController(app);

  app.addContentTypeParser('text/yaml', { parseAs: 'string', bodyLimit: 1024 * 1024 }, async (_req: FastifyRequest, body: string) => {
    return body.trim() ? load(body) : undefined;
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('config:write')],
    config: { audit: true },
    handler: configController.showConfig.bind(configController),
    schema: {
      tags: ['Config'],
      summary: 'Get the server configuration (YAML or JSON)',
      querystring: configQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/go2rtc',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('config:write')],
    config: { audit: true },
    handler: configController.showGo2RtcConfig.bind(configController),
    schema: {
      tags: ['Config'],
      summary: 'Get the go2rtc configuration (YAML or JSON)',
      querystring: configQuerySchema,
    },
  });

  app.route({
    url: '/settings',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('system:read', 'remote:read', 'streaming:read')],
    handler: configController.showSettings.bind(configController),
    schema: {
      tags: ['Config'],
      summary: 'Get the settings the settings pages edit, with the ones the environment sets',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/settings',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needs('system:write', 'remote:write', 'streaming:write', 'config:write')],
    attachValidation: true,
    handler: configController.patchSettings.bind(configController),
    schema: {
      tags: ['Config'],
      summary: 'Change settings, applies each change without a restart where it can and says what it restarted',
      body: settingsPatchSchema,
    },
  });

  app.route({
    url: '/download',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('config:write')],
    config: { audit: true },
    handler: configController.downloadConfig.bind(configController),
    schema: {
      tags: ['Config'],
      summary: 'Download the server configuration file',
    },
  });

  app.route({
    url: '/download/go2rtc',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('config:write')],
    config: { audit: true },
    handler: configController.downloadGo2RtcConfig.bind(configController),
    schema: {
      tags: ['Config'],
      summary: 'Download the go2rtc configuration file',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needs('config:write')],
    handler: configController.patchConfig.bind(configController),
    schema: {
      tags: ['Config'],
      summary: 'Apply a partial update to the server configuration',
      body: patchConfigSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/go2rtc',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needs('config:write')],
    handler: configController.patchGo2RtcConfig.bind(configController),
    schema: {
      tags: ['Config'],
      summary: 'Apply a partial update to the go2rtc configuration',
      body: patchGo2RtcSchema,
    },
  });
};
