import { RolesController } from '../controllers/roles.controller.js';
import { needs } from '../middlewares/access.middleware.js';
import { onlySessionCanDoThisAction } from '../middlewares/authPermission.middleware.js';
import { validJWTNeeded } from '../middlewares/authValidation.middleware.js';
import { createRoleSchema, patchRoleSchema, roleParamsSchema } from '../schemas/roles.schema.js';

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

export const RolesRoute: FastifyPluginAsync = async (app: FastifyInstance): Promise<void> => {
  const rolesController = new RolesController();

  app.route({
    method: 'GET',
    url: '/',
    onRequest: [validJWTNeeded, needs('users:read')],
    handler: rolesController.list.bind(rolesController),
    schema: {
      tags: ['Roles'],
      summary: 'List the built-in and own roles',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    method: 'POST',
    url: '/',
    onRequest: [validJWTNeeded, needs('users:write'), onlySessionCanDoThisAction],
    handler: rolesController.insert.bind(rolesController),
    schema: {
      tags: ['Roles'],
      summary: 'Create a role',
      body: createRoleSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    method: 'PATCH',
    url: '/:roleid',
    onRequest: [validJWTNeeded, needs('users:write'), onlySessionCanDoThisAction],
    handler: rolesController.patchById.bind(rolesController),
    schema: {
      tags: ['Roles'],
      summary: 'Rename a role or change its rights for everyone who has it',
      params: roleParamsSchema,
      body: patchRoleSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    method: 'DELETE',
    url: '/:roleid',
    onRequest: [validJWTNeeded, needs('users:write'), onlySessionCanDoThisAction],
    handler: rolesController.removeById.bind(rolesController),
    schema: {
      tags: ['Roles'],
      summary: 'Delete a role nobody has',
      params: roleParamsSchema,
    },
  });
};
