import { OAuthController } from '../controllers/oauth.controller.js';
import { needs } from '../middlewares/access.middleware.js';
import { notOnSharedAccount, onlySessionCanDoThisAction } from '../middlewares/authPermission.middleware.js';
import { validJWTNeeded } from '../middlewares/authValidation.middleware.js';
import { oauthAnswerSchema, oauthAppParamsSchema, oauthAuthorizeQuerySchema, oauthRequestParamsSchema } from '../schemas/oauth.schema.js';
import { MCP_RESOURCE_PATH } from '../services/oauth.service.js';

import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

export const OAuthRoute: FastifyPluginAsync = async (app) => {
  const controller = new OAuthController();

  app.route({
    url: '/register',
    method: 'POST',
    handler: controller.register.bind(controller),
    schema: {
      tags: ['OAuth'],
      summary: 'Register an MCP client (dynamic client registration)',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/authorize',
    method: 'GET',
    handler: controller.authorize.bind(controller),
    schema: {
      tags: ['OAuth'],
      summary: 'Start the sign-in of an MCP client, leads to the consent page',
      querystring: oauthAuthorizeQuerySchema,
    },
  });

  app.route({
    url: '/token',
    method: 'POST',
    config: { formBody: true },
    handler: controller.token.bind(controller),
    schema: {
      tags: ['OAuth'],
      summary: 'Exchange an authorization code or refresh token for MCP tokens',
    },
  });

  app.route({
    url: '/revoke',
    method: 'POST',
    config: { formBody: true },
    handler: controller.revoke.bind(controller),
    schema: {
      tags: ['OAuth'],
      summary: 'Revoke an MCP token',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/requests/:id',
    method: 'GET',
    onRequest: [validJWTNeeded],
    handler: controller.consentRequest.bind(controller),
    schema: {
      tags: ['OAuth'],
      summary: 'Show which app asks for access',
      params: oauthRequestParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/requests/:id',
    method: 'POST',
    onRequest: [validJWTNeeded, notOnSharedAccount, onlySessionCanDoThisAction],
    config: { audit: true },
    handler: controller.answer.bind(controller),
    schema: {
      tags: ['OAuth'],
      summary: 'Allow or deny the access an app asked for',
      params: oauthRequestParamsSchema,
      body: oauthAnswerSchema,
    },
  });

  app.route({
    url: '/apps',
    method: 'GET',
    onRequest: [validJWTNeeded, notOnSharedAccount],
    handler: controller.listApps.bind(controller),
    schema: {
      tags: ['OAuth'],
      summary: 'List the apps connected to the current user',
    },
  });

  app.route({
    url: '/apps/all',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('users:read')],
    handler: controller.listAllApps.bind(controller),
    schema: {
      tags: ['OAuth'],
      summary: 'List the apps connected to any user (admin only)',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/apps/:id',
    method: 'DELETE',
    onRequest: [validJWTNeeded, notOnSharedAccount],
    config: { audit: true },
    handler: controller.removeApp.bind(controller),
    schema: {
      tags: ['OAuth'],
      summary: 'Disconnect an app',
      params: oauthAppParamsSchema,
    },
  });
};

export const WellKnownRoute: FastifyPluginAsync = async (app) => {
  const controller = new OAuthController();
  const protectedResource = controller.protectedResource.bind(controller);

  app.get('/oauth-protected-resource', { schema: { hide: true } }, protectedResource);
  app.get(`/oauth-protected-resource${MCP_RESOURCE_PATH}`, { schema: { hide: true } }, protectedResource);
  app.get('/oauth-authorization-server', { schema: { hide: true } }, controller.authorizationServer.bind(controller));
};
