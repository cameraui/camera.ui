import { PluginsController } from '../controllers/plugins.controller.js';
import { needs, needsOnPluginSettings } from '../middlewares/access.middleware.js';
import { validJWTNeeded } from '../middlewares/authValidation.middleware.js';
import { pages } from '../middlewares/pagination.middleware.js';
import { paginationQuerySchema } from '../schemas/common.schema.js';
import {
  bulkInstallPluginsSchema,
  bulkPluginNamesSchema,
  installPluginSchema,
  pluginParamsSchema,
  pluginScopedParamsSchema,
  pluginVersionQuerySchema,
  removeStorageQuerySchema,
  searchQuerySchema,
  setupPluginsSchema,
} from '../schemas/plugins.schema.js';
import { patchStorageSchema, setStorageSchema, submitStorageSchema } from '../schemas/storage.schema.js';

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

const MAX_LOCAL_PLUGIN_SIZE = 512 * 1024 * 1024;

export const PluginsRoute: FastifyPluginAsync = async (app: FastifyInstance): Promise<void> => {
  const pluginsController = new PluginsController(app);

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'GET',
    onRequest: [validJWTNeeded],
    preSerialization: [pages],
    handler: pluginsController.list.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'List all installed plugins',
      querystring: paginationQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/extensions',
    method: 'GET',
    onRequest: [validJWTNeeded],
    preSerialization: [pages],
    handler: pluginsController.listExtensions.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'List all plugin extensions',
      querystring: paginationQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/search',
    method: 'GET',
    onRequest: [validJWTNeeded],
    preSerialization: [pages],
    handler: pluginsController.search.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Search the npm registry for camera.ui plugins',
      querystring: searchQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/progress',
    method: 'GET',
    onRequest: [validJWTNeeded],
    preSerialization: [pages],
    handler: pluginsController.installProgress.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'List plugins currently being installed or updated',
      querystring: paginationQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('plugins_install:write', 'updates:write')],
    handler: pluginsController.installOrUpdate.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Install or update a plugin',
      body: installPluginSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('plugins_install:write')],
    handler: pluginsController.uninstallAll.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Uninstall all plugins, or only the ones named in the body',
      querystring: removeStorageQuerySchema,
      body: bulkPluginNamesSchema.optional(),
    },
  });

  app.route({
    url: '/local',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('plugins_install:write')],
    handler: pluginsController.installLocal.bind(pluginsController),
    config: {
      uploadToDisk: true,
      multipartOptions: { limits: { fileSize: MAX_LOCAL_PLUGIN_SIZE, files: 1 } },
    },
    schema: {
      tags: ['Plugins'],
      summary: 'Install or update a plugin from a packed build, sent as the form field upload',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/local',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('plugins_install:write')],
    handler: pluginsController.localTarget.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'The platform a plugin build for this server targets',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/setup',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('plugins:read')],
    handler: pluginsController.setup.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Whether the server is still without cameras and plugins, which object detection plugin fits it and which camera plugins exist',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/setup',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('plugins_install:write')],
    handler: pluginsController.installSetup.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Install the named plugins in the background, answers right away',
      body: setupPluginsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/setup',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('plugins_install:write')],
    handler: pluginsController.clearFailedInstalls.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Forget the failed background installs of the named plugins',
      body: bulkPluginNamesSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/install',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('plugins_install:write', 'updates:write')],
    handler: pluginsController.installBulk.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Install or update multiple plugins at once',
      body: bulkInstallPluginsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/enable',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('plugins:write')],
    handler: pluginsController.enableBulk.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Enable multiple plugins at once',
      body: bulkPluginNamesSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/disable',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('plugins:write')],
    handler: pluginsController.disableBulk.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Disable multiple plugins at once',
      body: bulkPluginNamesSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get a plugin by name',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get a scoped plugin by name',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/versions',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getVersionsByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get available versions for a plugin',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/versions',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getVersionsByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get available versions for a scoped plugin',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/compat',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getEngineCompatByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Check engine compatibility for a plugin version',
      params: pluginParamsSchema,
      querystring: pluginVersionQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/compat',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getEngineCompatByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Check engine compatibility for a scoped plugin version',
      params: pluginScopedParamsSchema,
      querystring: pluginVersionQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/update',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getPluginUpdateByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Check for an available update for a plugin',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/update',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getPluginUpdateByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Check for an available update for a scoped plugin',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/contract',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getContractByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get the contract and camera assignments for a plugin',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/contract',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getContractByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get the contract and camera assignments for a scoped plugin',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/config',
    method: 'GET',
    onRequest: [validJWTNeeded, needsOnPluginSettings('read')],
    handler: pluginsController.getConfigByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get the storage configuration for a plugin',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/config',
    method: 'GET',
    onRequest: [validJWTNeeded, needsOnPluginSettings('read')],
    handler: pluginsController.getConfigByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get the storage configuration for a scoped plugin',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/config',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needsOnPluginSettings('write')],
    handler: pluginsController.patchConfigByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Partially update the storage configuration for a plugin',
      params: pluginParamsSchema,
      body: patchStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/config',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needsOnPluginSettings('write')],
    handler: pluginsController.patchConfigByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Partially update the storage configuration for a scoped plugin',
      params: pluginScopedParamsSchema,
      body: patchStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/config',
    method: 'POST',
    onRequest: [validJWTNeeded, needsOnPluginSettings('write')],
    handler: pluginsController.submitConfigByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Submit a configuration value for a plugin',
      params: pluginParamsSchema,
      body: submitStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/config',
    method: 'POST',
    onRequest: [validJWTNeeded, needsOnPluginSettings('write')],
    handler: pluginsController.submitConfigByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Submit a configuration value for a scoped plugin',
      params: pluginScopedParamsSchema,
      body: submitStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/config',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnPluginSettings('write')],
    handler: pluginsController.setConfigByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Delete a configuration key for a plugin',
      params: pluginParamsSchema,
      body: setStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/config',
    method: 'PUT',
    onRequest: [validJWTNeeded, needsOnPluginSettings('write')],
    handler: pluginsController.setConfigByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Delete a configuration key for a scoped plugin',
      params: pluginScopedParamsSchema,
      body: setStorageSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/logo',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getPluginLogoByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get the logo for a plugin',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/logo',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getPluginLogoByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get the logo for a scoped plugin',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/readme',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getReadmeByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get the README for a plugin',
      params: pluginParamsSchema,
      querystring: pluginVersionQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/readme',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getReadmeByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get the README for a scoped plugin',
      params: pluginScopedParamsSchema,
      querystring: pluginVersionQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/changelog',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getChangelogByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get the changelog for a plugin',
      params: pluginParamsSchema,
      querystring: pluginVersionQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/changelog',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getChangelogByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get the changelog for a scoped plugin',
      params: pluginScopedParamsSchema,
      querystring: pluginVersionQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/interface',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getPluginInterface.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get the detection interface settings for a plugin',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/interface',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: pluginsController.getPluginInterface.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Get the detection interface settings for a scoped plugin',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/start',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('plugins:write')],
    handler: pluginsController.startByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Start a plugin process',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/start',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('plugins:write')],
    handler: pluginsController.startByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Start a scoped plugin process',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/stop',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('plugins:write')],
    handler: pluginsController.stopByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Stop a plugin process',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/stop',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('plugins:write')],
    handler: pluginsController.stopByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Stop a scoped plugin process',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/restart',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('plugins:write')],
    handler: pluginsController.restartByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Restart a plugin process',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/restart',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('plugins:write')],
    handler: pluginsController.restartByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Restart a scoped plugin process',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/enable',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('plugins:write')],
    handler: pluginsController.enableByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Enable a plugin',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/enable',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('plugins:write')],
    handler: pluginsController.enableByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Enable a scoped plugin',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/disable',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('plugins:write')],
    handler: pluginsController.disableByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Disable a plugin',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/disable',
    method: 'PUT',
    onRequest: [validJWTNeeded, needs('plugins:write')],
    handler: pluginsController.disableByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Disable a scoped plugin',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/log/download',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('logs:read')],
    handler: pluginsController.downloadLog.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Download the log file for a scoped plugin',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/log/download',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('logs:read')],
    handler: pluginsController.downloadLog.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Download the log file for a plugin',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname/log',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('logs:write')],
    handler: pluginsController.clearLog.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Clear the log for a plugin',
      params: pluginParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname/log',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('logs:write')],
    handler: pluginsController.clearLog.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Clear the log for a scoped plugin',
      params: pluginScopedParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/:pluginname',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('plugins_install:write')],
    handler: pluginsController.uninstallByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Uninstall a plugin by name',
      params: pluginParamsSchema,
      querystring: removeStorageQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/@:scope/:pluginname',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('plugins_install:write')],
    handler: pluginsController.uninstallByName.bind(pluginsController),
    schema: {
      tags: ['Plugins'],
      summary: 'Uninstall a scoped plugin by name',
      params: pluginScopedParamsSchema,
      querystring: removeStorageQuerySchema,
    },
  });
};
