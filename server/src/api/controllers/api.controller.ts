import { inject } from '../../container.js';
import { ConfigService } from '../../services/config/index.js';
import { isLocalRequest } from '../middlewares/authValidation.middleware.js';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

export class ApiController {
  constructor(private app: FastifyInstance) {}

  public welcome(req: FastifyRequest, reply: FastifyReply): FastifyReply {
    const configService = inject('configService');
    const info = {
      message: 'Welcome to camera.ui API',
      homeAssistant: configService.INGRESS_TRUST_IP !== undefined,
    };
    if (!req.locals.user && !isLocalRequest(req)) return reply.code(200).send(info);

    const version = ConfigService.RUNNING_VERSION;
    const installedVersion = configService.STAGED_VERSION ?? ConfigService.VERSION;
    return reply.code(200).send({
      ...info,
      version,
      installedVersion,
      restartRequired: installedVersion !== version,
      electron: ConfigService.ENVIRONMENT.electron,
      instanceId: inject('dbs').settingsDB.get('settings')?.instanceId ?? '',
    });
  }

  public async health(_req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    return reply.code(200).send({ status: 'ok' });
  }
}
