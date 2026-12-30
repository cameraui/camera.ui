import { TrainingController } from '../controllers/training.controller.js';
import { needs } from '../middlewares/access.middleware.js';
import { validJWTNeeded } from '../middlewares/authValidation.middleware.js';
import {
  trainingCandidateListQuerySchema,
  trainingCandidateParamsSchema,
  trainingCandidatePatchSchema,
  trainingImageQuerySchema,
  trainingSettingsPatchSchema,
  trainingSubmissionParamsSchema,
  trainingSubmissionsQuerySchema,
  trainingSubmitSchema,
} from '../schemas/training.schema.js';

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

export const TrainingRoute: FastifyPluginAsync = async (app: FastifyInstance): Promise<void> => {
  const controller = new TrainingController();

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/candidates',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('training:read')],
    handler: controller.list.bind(controller),
    schema: {
      tags: ['Training'],
      summary: 'List training candidates',
      querystring: trainingCandidateListQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/candidates/:id/image',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('training:read')],
    handler: controller.image.bind(controller),
    schema: {
      tags: ['Training'],
      summary: 'The candidate frame as JPEG',
      params: trainingCandidateParamsSchema,
      querystring: trainingImageQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/candidates/:id',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needs('training:write')],
    handler: controller.update.bind(controller),
    schema: {
      tags: ['Training'],
      summary: 'Update candidate boxes or status',
      params: trainingCandidateParamsSchema,
      body: trainingCandidatePatchSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/candidates/:id',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('training:write')],
    handler: controller.remove.bind(controller),
    schema: {
      tags: ['Training'],
      summary: 'Delete a candidate and its frame',
      params: trainingCandidateParamsSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/candidates/submit',
    method: 'POST',
    onRequest: [validJWTNeeded, needs('training:write')],
    handler: controller.submit.bind(controller),
    schema: {
      tags: ['Training'],
      summary: 'Submit verified candidates to the community training pool',
      body: trainingSubmitSchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/submissions',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('training:read')],
    handler: controller.submissions.bind(controller),
    schema: {
      tags: ['Training'],
      summary: "List this account's community pool contributions",
      querystring: trainingSubmissionsQuerySchema,
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/submissions/:id',
    method: 'DELETE',
    onRequest: [validJWTNeeded, needs('training:write')],
    handler: controller.removeSubmission.bind(controller),
    schema: {
      tags: ['Training'],
      summary: 'Delete one contribution from the community pool',
      params: trainingSubmissionParamsSchema,
    },
  });

  app.route({
    url: '/settings',
    method: 'GET',
    onRequest: [validJWTNeeded, needs('training:read')],
    handler: controller.settings.bind(controller),
    schema: {
      tags: ['Training'],
      summary: 'Training candidate collection settings',
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    url: '/settings',
    method: 'PATCH',
    onRequest: [validJWTNeeded, needs('training:write')],
    handler: controller.updateSettings.bind(controller),
    schema: {
      tags: ['Training'],
      summary: 'Update training candidate collection settings',
      body: trainingSettingsPatchSchema,
    },
  });
};
