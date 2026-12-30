import { readFile } from 'node:fs/promises';

import { inject } from '../../container.js';
import { scaleJpeg, toArrayBuffer } from '../../utils/image.js';

import type { FastifyReply, FastifyRequest } from 'fastify';
import type { DBTrainingCandidate } from '../database/types.js';
import type {
  TrainingCandidateListQuery,
  TrainingCandidatePatchInput,
  TrainingImageQuery,
  TrainingSettingsPatchInput,
  TrainingSubmissionsQuery,
  TrainingSubmitInput,
} from '../schemas/training.schema.js';
import type { AuthLoginRequest } from '../types/index.js';

const PREVIEW_WIDTH = 640;
const PREVIEW_QUALITY = 80;

export class TrainingController {
  private manager = inject('trainingCandidateManager');

  public list(req: FastifyRequest<AuthLoginRequest & { Querystring: TrainingCandidateListQuery }>, reply: FastifyReply): FastifyReply {
    try {
      return reply.code(200).send(this.manager.list(req.query).filter((candidate) => shows(req, candidate)));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async image(req: FastifyRequest<AuthLoginRequest & { Params: { id: string }; Querystring: TrainingImageQuery }>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const path = this.candidate(req) && this.manager.imagePath(req.params.id);
      if (!path) return reply.code(404).send({ statusCode: 404, message: 'Candidate not found' });
      const image = await readFile(path);
      const preview = req.query.preview ? await scaleJpeg(toArrayBuffer(image), PREVIEW_WIDTH, PREVIEW_QUALITY) : undefined;
      return reply
        .code(200)
        .header('content-type', 'image/jpeg')
        .header('cache-control', 'private, max-age=31536000, immutable')
        .send(preview ? Buffer.from(preview) : image);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async update(req: FastifyRequest<AuthLoginRequest & { Params: { id: string }; Body: TrainingCandidatePatchInput }>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const existing = this.candidate(req);
      if (existing && this.manager.isUploadLocked(existing)) {
        return reply.code(409).send({ statusCode: 409, message: 'Upload in progress' });
      }
      const updated = existing && (await this.manager.update(req.params.id, req.body));
      if (!updated) return reply.code(404).send({ statusCode: 404, message: 'Candidate not found' });
      return reply.code(200).send(updated);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async remove(req: FastifyRequest<AuthLoginRequest & { Params: { id: string } }>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const existing = this.candidate(req);
      if (existing && this.manager.isUploadLocked(existing)) {
        return reply.code(409).send({ statusCode: 409, message: 'Upload in progress' });
      }
      const removed = existing && (await this.manager.remove(req.params.id));
      if (!removed) return reply.code(404).send({ statusCode: 404, message: 'Candidate not found' });
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async submit(req: FastifyRequest<AuthLoginRequest & { Body: TrainingSubmitInput }>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      return reply.code(202).send(await this.manager.queueSubmit(req.body.ids.filter((id) => shows(req, this.manager.get(id)))));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async submissions(req: FastifyRequest<AuthLoginRequest & { Querystring: TrainingSubmissionsQuery }>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      if (!seesSubmissions(req)) return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      return reply.code(200).send(await this.manager.listSubmissions(req.query));
    } catch (error: any) {
      return reply.code(502).send({ statusCode: 502, message: error.message });
    }
  }

  public async removeSubmission(req: FastifyRequest<AuthLoginRequest & { Params: { id: string } }>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      if (!seesSubmissions(req)) return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      await this.manager.removeSubmission(req.params.id);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(502).send({ statusCode: 502, message: error.message });
    }
  }

  public settings(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    try {
      return reply.code(200).send(this.manager.getSettings());
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async updateSettings(req: FastifyRequest<AuthLoginRequest & { Body: TrainingSettingsPatchInput }>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      return reply.code(200).send(await this.manager.updateSettings(req.body));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  private candidate(req: FastifyRequest<AuthLoginRequest & { Params: { id: string } }>): DBTrainingCandidate | undefined {
    const candidate = this.manager.get(req.params.id);
    if (!candidate || !shows(req, candidate)) return undefined;
    req.locals.cameraIds = [candidate.cameraId];
    return candidate;
  }
}

function shows(req: FastifyRequest<AuthLoginRequest>, candidate: DBTrainingCandidate | undefined): boolean {
  return !!candidate && req.locals.access.can('events:read', candidate.cameraId);
}

function seesSubmissions(req: FastifyRequest<AuthLoginRequest>): boolean {
  return req.locals.access.cameras('events:read') === 'all';
}
