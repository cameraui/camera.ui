import { fetchViableNetworkAddresses, isLoopbackAddress } from '@camera.ui/common/network';
import { X509Certificate } from 'node:crypto';

import { shownWorker } from '../../access/workers.js';
import { inject } from '../../container.js';
import { caPin, splitPairingCode } from '../../workers/pairing-code.js';
import { updatesService } from '../services/updates.service.js';
import { WorkersService } from '../services/workers.service.js';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { LoggerService } from '../../services/logger/index.js';
import type { WorkerManager } from '../../workers/manager.js';
import type {
  AuthLoginRequest,
  WorkerAssignPluginRequest,
  WorkerAssignRequest,
  WorkerConfigPatchRequest,
  WorkerPairingCreateRequest,
  WorkerPairRequest,
  WorkerRemoveRequest,
  WorkerPatchRequest,
  WorkerRestartRequest,
  WorkerUnassignPluginRequest,
  WorkerUnassignRequest,
  WorkerUpdateRequest,
} from '../types/index.js';

export class WorkersController {
  private logger: LoggerService;
  private workersService: WorkersService;
  private workerManager: WorkerManager;

  constructor(_app: FastifyInstance) {
    this.logger = inject('logger');
    this.workerManager = inject('workerManager');
    this.workersService = new WorkersService();
  }

  public async getWorkers(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { access } = req.locals;
      return reply.code(200).send(this.workerManager.getWorkers().map((worker) => shownWorker(worker, access)));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async getCrossHostFrameLinks(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { access } = req.locals;
      return reply.code(200).send(this.workerManager.getCrossHostFrameLinks().filter(({ cameraId }) => access.sees(cameraId)));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async getConfig(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const configService = inject('configService');
      const workers = configService.config.workers;

      const suggestedAddresses = fetchViableNetworkAddresses()
        .filter((entry) => !isLoopbackAddress(entry.address))
        .sort((a, b) => Number(b.isPrivate) - Number(a.isPrivate))
        .map((entry) => entry.address);

      return reply.code(200).send({
        enabled: !!workers?.enabled,
        address: workers?.address ?? '',
        port: workers?.port ?? 7422,
        suggestedAddresses,
        pairedWorkers: this.workersService.listCredentials().length,
        acceptorError: workers?.enabled ? inject('proxy').server.leafAcceptorError : undefined,
      });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async patchConfig(req: FastifyRequest<AuthLoginRequest & WorkerConfigPatchRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const configService = inject('configService');
      const proxyServer = inject('proxy');

      const current = configService.config.workers ?? {};
      const wasEnabled = !!current.enabled;
      const prevAddress = current.address ?? '';

      const next = {
        enabled: req.body.enabled ?? wasEnabled,
        address: req.body.address ?? prevAddress,
        port: req.body.port ?? current.port ?? 7422,
      };

      if (next.enabled && !next.address) {
        return reply.code(400).send({ statusCode: 400, message: 'A master address is required to enable workers' });
      }

      configService.writeConfig({ workers: next });

      // the cert SANs need the new address before the acceptor restarts
      if (next.enabled && next.address !== prevAddress) {
        configService.reissueSslCertificate();
      }

      if (next.enabled && !wasEnabled) {
        await this.workerManager.enable();
      } else if (!next.enabled && wasEnabled) {
        await this.workerManager.disable();
      } else if (next.enabled) {
        await proxyServer.applyLeafNodeAuth();
      }

      this.logger.log(`Workers config updated: enabled=${next.enabled}, address=${next.address}, port=${next.port}`);

      return reply.code(200).send(next);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async createPairing(req: FastifyRequest<AuthLoginRequest & WorkerPairingCreateRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const configService = inject('configService');
      const workersConfig = configService.config.workers;

      if (!workersConfig?.enabled) {
        return reply.code(400).send({ statusCode: 400, message: 'Workers are not enabled on this instance' });
      }

      const replaces = req.body?.replaces;
      if (replaces && !this.workerManager.isWorkerKnown(replaces)) {
        return reply.code(404).send({ statusCode: 404, message: `Worker ${replaces} not found` });
      }

      const pairing = await this.workersService.createPairingCode(replaces);
      const ca = new X509Certificate(configService.ssl.ca);
      // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
      const address = workersConfig.address || null;

      return reply.code(200).send({
        code: `${pairing.code}.${caPin(ca)}`,
        expiresAt: pairing.expiresAt,
        address,
        leafPort: workersConfig.port ?? 7422,
        apiPort: configService.config.port,
        caFingerprint: ca.fingerprint256,
      });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async pair(req: FastifyRequest<WorkerPairRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const configService = inject('configService');
      const workersConfig = configService.config.workers;

      if (!workersConfig?.enabled) {
        return reply.code(403).send({ statusCode: 403, message: 'Workers are not enabled on this instance' });
      }

      const { agentId, name } = req.body;
      const code = splitPairingCode(req.body.code).secret;

      const pairing = this.workersService.findPairing(code);
      if (!pairing) {
        this.logger.warn(`Worker pairing rejected for ${name} (${agentId}): invalid or expired code`);
        return reply.code(401).send({ statusCode: 401, message: 'Invalid or expired pairing code' });
      }

      if (pairing.replaces !== agentId && this.workerManager.isWorkerOnline(agentId)) {
        const known = this.workerManager.nameOf(agentId);
        this.logger.warn(`Worker pairing rejected for ${name} (${agentId}): worker ${known} is online with this identity`);
        return reply.code(409).send({
          statusCode: 409,
          message: `Worker ${known} is online with this identity. Remove it on the master first, or pair with a code that replaces it.`,
        });
      }

      const credential = await this.workersService.issueCredentials(agentId, name);
      await this.workerManager.noteWorkerPaired(agentId, name);

      const proxyServer = inject('proxy');
      await proxyServer.applyLeafNodeAuth();

      // consume the code last, a failure above must not invalidate it
      await this.workersService.consumePairingCode(code);

      this.logger.log(`Worker paired: ${name} (${agentId})`);

      return reply.code(200).send({
        user: credential.user,
        secret: credential.secret,
        ca: configService.ssl.ca.toString('utf-8'),
        leafPort: workersConfig.port ?? 7422,
      });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async removeWorker(req: FastifyRequest<AuthLoginRequest & WorkerRemoveRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.workerManager.removeWorker(req.params.agentId);
      return reply.code(204).send();
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({ statusCode, message: error.message });
    }
  }

  public async assignCamera(req: FastifyRequest<AuthLoginRequest & WorkerAssignRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { cameraId, agentId, workerOnly } = req.body;
      const result = await this.workerManager.assignCamera(cameraId, agentId, workerOnly);
      return reply.code(result === 'moving' ? 202 : 204).send();
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({ statusCode, message: error.message });
    }
  }

  public async unassignCamera(req: FastifyRequest<AuthLoginRequest & WorkerUnassignRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { cameraId } = req.body;
      const result = await this.workerManager.unassignCamera(cameraId);
      return reply.code(result === 'moving' ? 202 : 204).send();
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({ statusCode, message: error.message });
    }
  }

  public async assignPlugin(req: FastifyRequest<AuthLoginRequest & WorkerAssignPluginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { pluginName, agentId, workerOnly } = req.body;
      const result = await this.workerManager.assignPlugin(pluginName, agentId, workerOnly);
      return reply.code(result === 'moving' ? 202 : 204).send();
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({ statusCode, message: error.message });
    }
  }

  public async unassignPlugin(req: FastifyRequest<AuthLoginRequest & WorkerUnassignPluginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { pluginName } = req.body;
      const result = await this.workerManager.unassignPlugin(pluginName);
      return reply.code(result === 'moving' ? 202 : 204).send();
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({ statusCode, message: error.message });
    }
  }

  public async patchWorker(req: FastifyRequest<AuthLoginRequest & WorkerPatchRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { name, serverAddresses } = req.body;
      if (serverAddresses !== undefined && !req.locals.access.can('workers_pair:write')) {
        req.locals.right = 'workers_pair:write';
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden: missing right workers_pair:write' });
      }
      if (name !== undefined) {
        await this.workerManager.renameWorker(req.params.agentId, name);
      }
      if (serverAddresses !== undefined) {
        await this.workerManager.setServerAddresses(req.params.agentId, serverAddresses);
      }
      return reply.code(204).send();
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({ statusCode, message: error.message });
    }
  }

  public async restartWorker(req: FastifyRequest<AuthLoginRequest & WorkerRestartRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.workerManager.restartWorker(req.params.agentId);
      return reply.code(204).send();
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({ statusCode, message: error.message });
    }
  }

  public async updateWorker(req: FastifyRequest<AuthLoginRequest & WorkerUpdateRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      updatesService().assertManualAllowed('worker');
      const { targetServerVersion } = updatesService().pending();
      const version = req.body?.version ?? targetServerVersion;
      if (version !== targetServerVersion && !req.locals.access.can('config:write')) {
        req.locals.right = 'config:write';
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden: only the version of the server' });
      }
      await this.workerManager.updateWorker(req.params.agentId, version);

      const worker = this.workerManager.getWorkers().find((entry) => entry.agentId === req.params.agentId);
      updatesService().notifyWorkerUpdate(req.params.agentId, worker?.name ?? req.params.agentId, version);

      return reply.code(204).send();
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({ statusCode, message: error.message });
    }
  }
}
