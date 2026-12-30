import { fetchViableNetworkAddresses } from '@camera.ui/common/network';
import { APP_SERVER_NAME, isEqual } from '@camera.ui/common/utils';
import { readFile } from 'node:fs';
import { join } from 'node:path';

import { instanceLocation } from '../../automations/sun.js';
import { inject } from '../../container.js';
import { diagnostics } from '../../diagnostics/index.js';
import { instanceLanguage, instanceUnitSystem } from '../../i18n/index.js';
import { ConfigService } from '../../services/config/index.js';
import { isHostAddress } from '../../services/config/platform-values.js';
import { createLogDownload } from '../../services/logger/logReader.js';
import { attachmentHeader } from '../../utils/attachment.js';
import { getVersionsAndDistTags } from '../../utils/npm/index.js';
import { ServerService } from '../services/server.service.js';
import { updatesService } from '../services/updates.service.js';
import { customCertificateState, removeCustomCertificate, storeCustomCertificate } from '../utils/custom-cert.js';
import { isOffered, serverUpdateState } from '../utils/update-state.js';
import { emitLogCleared } from '../websocket/nsp/logs.js';

import type { MultipartFile } from '@fastify/multipart';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Go2RtcApi } from '../../go2rtc/api/index.js';
import type { ProxyServer } from '../../rpc/index.js';
import type { LoggerService } from '../../services/logger/index.js';
import type { LogManager } from '../../services/logger/logManager.js';
import type { DBServer } from '../database/types.js';
import type {
  AuthLoginRequest,
  DiagnosticsRequest,
  FilesParamsRequest,
  Go2RtcInfo,
  NatsInfo,
  ServerChangelogRequest,
  ServerInfo,
  ServerLanguageRequest,
  ServerUnitSystemRequest,
  ServerLocationRequest,
  ServerPatchRequest,
  ServerUpdateRequest,
} from '../types/index.js';
import type { SocketService } from '../websocket/index.js';
import type { ServerNamespace } from '../websocket/nsp/server.js';

const SYSTEM_LOG_SOURCES = new Set(['server', 'go2rtc', 'nats', 'tunnel']);
const GITHUB_RELEASE_REPO = 'cameraui/camera.ui';

async function readUpload(file: MultipartFile | undefined): Promise<string | undefined> {
  if (!file?.toBuffer) return undefined;
  const text = (await file.toBuffer()).toString('utf8').trim();
  return text || undefined;
}

export class ServerController {
  private configService: ConfigService;
  private go2rtcApi: Go2RtcApi;
  private proxy: ProxyServer;
  private logger: LoggerService;
  private logManager: LogManager;
  private socketService: SocketService;

  private service: ServerService;

  constructor(private app: FastifyInstance) {
    this.configService = inject('configService');
    this.go2rtcApi = inject('go2rtcApi');
    this.proxy = inject('proxy');
    this.logger = inject('logger');
    this.logManager = inject('logManager');
    this.socketService = inject('socketService');

    this.service = new ServerService();
  }

  public async updateServer(req: FastifyRequest<AuthLoginRequest & ServerUpdateRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { access } = req.locals;
      if (!access.can('config:write') && !isOffered(await serverUpdateState(), req.body.version)) {
        req.locals.right = 'config:write';
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden: only the newest version of camera.ui' });
      }

      updatesService().assertManualAllowed('server');
      await updatesService().assertWorkersFollow(req.body.version, req.body.confirmWorkers === true);

      this.logger.log(`Updating server: ${APP_SERVER_NAME}@${req.body.version}`);

      await this.service.install(req.body.version);

      this.logger.log(`Server updated: ${APP_SERVER_NAME}@${ConfigService.VERSION}`);

      const serverNsp = this.socketService.namespaces.get('/server');
      (serverNsp as ServerNamespace).checkServer();

      return reply.code(204).send();
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({
        statusCode,
        message: error.message,
        workers: error.workers,
        target: error.target,
      });
    }
  }

  public async getServerInfo(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const info = this.service.info();
      const networkAddresses = fetchViableNetworkAddresses();

      const serverInfo: ServerInfo = {
        availableAddresses: networkAddresses,
        serverAddresses: info.serverAddresses ?? [],
        localUrl: info.localUrl ?? '',
        language: instanceLanguage(),
      };

      return reply.code(200).send(serverInfo);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public getEndpoints(_req: FastifyRequest, reply: FastifyReply): FastifyReply {
    try {
      return reply.code(200).send(this.service.networkEndpoints());
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public getCertificate(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    try {
      return reply.code(200).send(customCertificateState());
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async uploadCertificate(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      if (!req.isMultipart()) {
        return reply.code(400).send({ statusCode: 400, message: 'No multipart request' });
      }

      const body = req.body as Record<string, MultipartFile | undefined>;
      const cert = await readUpload(body.cert);
      const key = await readUpload(body.key);
      const chain = await readUpload(body.chain);

      if (!cert || !key) {
        return reply.code(400).send({ statusCode: 400, message: 'Certificate and key are required' });
      }

      const result = await storeCustomCertificate(cert, key, chain);
      if ('problem' in result) {
        return reply.code(400).send({ statusCode: 400, message: result.problem.code, detail: result.problem.detail });
      }

      await this.configService.refreshGo2RtcCertificate();
      this.logger.log(`Custom certificate stored for ${result.info.names.join(', ')}`);

      return reply.code(201).send(customCertificateState());
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async removeCertificate(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await removeCustomCertificate();
      await this.configService.refreshGo2RtcCertificate();
      this.logger.log('Custom certificate removed, the instance certificate is served again');

      return reply.code(200).send(customCertificateState());
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async patchServerInfo(req: FastifyRequest<AuthLoginRequest & ServerPatchRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const oldServer = JSON.parse(JSON.stringify(this.service.info())) as DBServer;
      const { localUrl, serverAddresses } = req.body;
      const foreign = serverAddresses.some((address) => !oldServer.serverAddresses?.includes(address) && !isHostAddress(address));
      // the apps sign in at these addresses
      if ((foreign || localUrl !== (oldServer.localUrl ?? '')) && !req.locals.access.can('config:write')) {
        req.locals.right = 'config:write';
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden: missing right config:write' });
      }

      const serverInfo = await this.service.patch(req.body);

      const serverAddressesChanged = isEqual(oldServer.serverAddresses, serverInfo.serverAddresses, true) !== true;
      if (serverAddressesChanged) {
        const ips = [...(this.configService.go2rtcConfig.webrtc.filters?.ips ?? [])];
        await this.configService.updateGo2RtcWebRtcFilter(serverInfo.serverAddresses, oldServer.serverAddresses, true);
        // go2rtc takes the candidate filter as saved, the IP filter only at its start
        if (!isEqual(ips, this.configService.go2rtcConfig.webrtc.filters?.ips ?? [])) {
          await req.system.restartGo2rtc();
        }
      }

      if (serverAddressesChanged || oldServer.localUrl !== serverInfo.localUrl) {
        this.configService.refreshHostCertificate();
      }

      return reply.code(200).send(serverInfo);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async setLanguage(req: FastifyRequest<AuthLoginRequest & ServerLanguageRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.service.setLanguage(req.body.language);
      return reply.code(200).send({ language: req.body.language });
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public getLocation(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    return reply.code(200).send({ location: instanceLocation() ?? null });
  }

  public async setLocation(req: FastifyRequest<AuthLoginRequest & ServerLocationRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.service.setLocation(req.body.location ?? undefined);
      return reply.code(200).send({ location: req.body.location });
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public getUnitSystem(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    return reply.code(200).send({ unitSystem: instanceUnitSystem() });
  }

  public async setUnitSystem(req: FastifyRequest<AuthLoginRequest & ServerUnitSystemRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.service.setUnitSystem(req.body.unitSystem);
      return reply.code(200).send({ unitSystem: req.body.unitSystem });
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async checkVersion(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const data = await getVersionsAndDistTags(APP_SERVER_NAME);

      return reply.code(200).send(data);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async getServerChangelog(req: FastifyRequest<AuthLoginRequest & ServerChangelogRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const version = encodeURIComponent(req.query.version.replace(/^v/, ''));
      const url = `https://api.github.com/repos/${GITHUB_RELEASE_REPO}/releases/tags/server-v${version}`;

      const response = await fetch(url, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': APP_SERVER_NAME },
      });

      if (response.status === 404) {
        return reply.code(404).send({ statusCode: 404, message: 'Release notes not found' });
      }

      if (!response.ok) {
        return reply.code(502).send({ statusCode: 502, message: `GitHub API responded with ${response.status}` });
      }

      const release = (await response.json()) as { body?: string };

      reply.header('Content-Type', 'text/plain');
      return reply.code(200).send(release.body ?? '');
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async natsInfo(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const nats: NatsInfo = {
        auth: this.proxy.auth.server,
      };

      return reply.code(200).send(nats);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async go2rtcInfo(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const go2rtcAddress = this.configService.go2rtcAddress('api');
      const port = parseInt(go2rtcAddress.split(':')[2], 10);

      const go2rtc: Go2RtcInfo = {
        url: go2rtcAddress,
        wsURL: `${go2rtcAddress}/api/ws`,
        port,
        auth: {
          username: this.configService.go2rtcConfig.api.username,
          password: this.configService.go2rtcConfig.api.password,
        },
        info: await this.go2rtcApi.applicationRoute.info(),
      };

      return reply.code(200).send(go2rtc);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async clearLog(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const source = (req.query as { source?: string } | undefined)?.source;
      await this.logManager.clearLog(this.resolveLogFile(source));

      this.app.io.of('/logs').emit('clear-log', source ?? 'all');
      emitLogCleared(this.app.io, source && SYSTEM_LOG_SOURCES.has(source) ? `system:${source}` : 'all');

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public startDiagnostics(req: FastifyRequest<AuthLoginRequest & DiagnosticsRequest>, reply: FastifyReply): FastifyReply {
    diagnostics.start();
    return this.getDiagnostics(req, reply);
  }

  public getDiagnostics(req: FastifyRequest<AuthLoginRequest & DiagnosticsRequest>, reply: FastifyReply): FastifyReply {
    return reply.code(200).send(diagnostics.status(req.query.language));
  }

  public downloadLog(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply | void {
    try {
      const source = (req.query as { source?: string } | undefined)?.source;
      const filename = source && source !== 'all' ? `${source}.log.txt` : 'camera.ui.log.txt';

      reply.header('Content-Type', 'application/octet-stream');
      reply.header('Content-Disposition', attachmentHeader(filename));

      return reply.code(200).send(createLogDownload(this.resolveLogFile(source)));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async downloadCert(_req: FastifyRequest<AuthLoginRequest & FilesParamsRequest>, reply: FastifyReply): Promise<FastifyReply | void> {
    try {
      readFile(this.configService.ROOT_CERT_FILE, (error, fileBuffer) => {
        if (error) {
          this.logger.error(error);
        }

        reply.send(error ?? fileBuffer);
      });

      reply.header('Content-Type', 'application/octet-stream');
      reply.header('Content-Disposition', 'attachment; filename=cert.pem');

      return reply;
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async restart(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply | void> {
    try {
      reply.code(204).send();
      setTimeout(() => req.system.close('restart'), 500);
      return reply;
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async reset(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply | void> {
    try {
      this.configService.reset();
      req.system.close('reset');
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async restartGo2rtc(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply | void> {
    try {
      await req.system.restartGo2rtc();
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  private resolveLogFile(source?: string): string {
    if (source && SYSTEM_LOG_SOURCES.has(source)) {
      return join(this.configService.LOGS_PATH, `system-${source}.log`);
    }
    return this.configService.LOG_FILE;
  }
}
