import { AuditController } from '../controllers/audit.controller.js';
import { needs } from '../middlewares/access.middleware.js';
import { validJWTNeeded } from '../middlewares/authValidation.middleware.js';
import { auditQuerySchema, patchAuditSettingsSchema } from '../schemas/audit.schema.js';

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

export const AuditRoute: FastifyPluginAsync = async (app: FastifyInstance): Promise<void> => {
  const auditController = new AuditController();

  app.withTypeProvider<ZodTypeProvider>().route({
    method: 'GET',
    url: '/',
    onRequest: [validJWTNeeded, needs('audit:read')],
    handler: auditController.list.bind(auditController),
    schema: {
      tags: ['Audit'],
      summary: 'List who changed what, the newest first',
      querystring: auditQuerySchema,
    },
  });

  app.route({
    method: 'GET',
    url: '/settings',
    onRequest: [validJWTNeeded, needs('audit:read')],
    handler: auditController.settings.bind(auditController),
    schema: {
      tags: ['Audit'],
      summary: 'Get how long the audit log is kept',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    method: 'PATCH',
    url: '/settings',
    onRequest: [validJWTNeeded, needs('system:write')],
    handler: auditController.patchSettings.bind(auditController),
    schema: {
      tags: ['Audit'],
      summary: 'Change how long the audit log is kept',
      body: patchAuditSettingsSchema,
    },
  });
};
