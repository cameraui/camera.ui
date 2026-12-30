import { CertificateConfirmationError, InstanceAddressError, InstancesService, UntrustedCertificateError } from '../services/instances.service.js';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type {
  AuthLoginRequest,
  CreateInstanceRequest,
  InstanceLoginRequest,
  InstanceParamsRequest,
  InstancesBulkDeleteRequest,
  UpdateInstanceRequest,
} from '../types/index.js';

export class InstancesController {
  private service: InstancesService;

  constructor(_app: FastifyInstance) {
    this.service = new InstancesService();
  }

  public getAll(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    try {
      const result = this.service.getAll();
      return reply.code(200).send(result);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async create(req: FastifyRequest<AuthLoginRequest & CreateInstanceRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const result = await this.service.create(req.body, req.locals.user!.username, req.locals.access);
      return reply.code(201).send({ ...result.instance, requires2fa: result.requires2fa });
    } catch (error: any) {
      if (error instanceof CertificateConfirmationError) return askToConfirm(reply, error);
      const statusCode = error instanceof InstanceAddressError ? 400 : 500;
      return reply.code(statusCode).send({ statusCode, message: error.message });
    }
  }

  public async update(req: FastifyRequest<AuthLoginRequest & InstanceParamsRequest & UpdateInstanceRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const result = await this.service.update(req.params.id, req.body, req.locals.access);
      if (!result) {
        return reply.code(404).send({ statusCode: 404, message: 'Instance not found' });
      }
      return reply.code(200).send({ ...result.instance, requires2fa: result.requires2fa });
    } catch (error: any) {
      if (error instanceof CertificateConfirmationError) return askToConfirm(reply, error);
      const statusCode = error instanceof InstanceAddressError ? 400 : 500;
      return reply.code(statusCode).send({ statusCode, message: error.message });
    }
  }

  public async toggleFavorite(req: FastifyRequest<AuthLoginRequest & InstanceParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const result = await this.service.toggleFavorite(req.params.id);
      if (result === undefined) {
        return reply.code(404).send({ statusCode: 404, message: 'Instance not found' });
      }
      return reply.code(200).send({ favorite: result });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async remove(req: FastifyRequest<AuthLoginRequest & InstanceParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const success = await this.service.remove(req.params.id);
      if (!success) {
        return reply.code(404).send({ statusCode: 404, message: 'Instance not found' });
      }
      return reply.code(200).send({ message: 'Instance removed' });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async removeBulk(req: FastifyRequest<AuthLoginRequest & InstancesBulkDeleteRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const result = await this.service.removeMany(req.body.ids);
      return reply.code(200).send(result);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async loginToRemote(req: FastifyRequest<AuthLoginRequest & InstanceParamsRequest & InstanceLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const result = await this.service.loginToRemote(req.params.id, req.body?.code);
      return reply.code(200).send(result);
    } catch (error: any) {
      const status = error.message.includes('not found') ? 404 : error.message.includes('No credentials') ? 400 : 502;
      return reply.code(status).send({ statusCode: status, message: error.message });
    }
  }

  public getIdentity(_req: FastifyRequest, reply: FastifyReply): FastifyReply {
    try {
      const result = this.service.getIdentity();
      return reply.code(200).send(result);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async getLocalStatus(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const status = await this.service.getLocalStatus();
      return reply.code(200).send(status);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async getRemoteStatus(req: FastifyRequest<AuthLoginRequest & InstanceParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const status = await this.service.getRemoteStatus(req.params.id);
      return reply.code(200).send(status);
    } catch (error: any) {
      const statusCode = error.message.includes('not found') ? 404 : 502;
      const code = error instanceof UntrustedCertificateError ? 'untrusted_certificate' : undefined;
      return reply.code(statusCode).send({ statusCode, message: error.message, ...(code && { code }) });
    }
  }
}

function askToConfirm(reply: FastifyReply, { message, fingerprint, previous }: CertificateConfirmationError): FastifyReply {
  return reply.code(409).send({ statusCode: 409, message, code: 'confirm_certificate', fingerprint, previous });
}
