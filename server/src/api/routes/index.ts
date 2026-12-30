import { ApiRoute } from './api.routes.js';
import { AssistantRoute } from './assistant.routes.js';
import { AuditRoute } from './audit.routes.js';
import { AuthRoute } from './auth.routes.js';
import { AutomationsRoute } from './automations.routes.js';
import { BackupRoute } from './backup.routes.js';
import { CamerasRoute } from './cameras.routes.js';
import { CastRoute } from './cast.routes.js';
import { ConfigRoute } from './config.routes.js';
import { DownloadRoute } from './download.routes.js';
import { FilesRoute } from './files.routes.js';
import { FloorPlanRoute } from './floorplan.routes.js';
import { FrameWorkersRoute } from './frameWorkers.routes.js';
import { InstancesRoute } from './instances.routes.js';
import { MqttRoute } from './mqtt.routes.js';
import { NotificationsRoute } from './notifications.routes.js';
import { NvrRoute } from './nvr.routes.js';
import { OAuthRoute, WellKnownRoute } from './oauth.routes.js';
import { OAuthCallbackRoute } from './oauthCallback.routes.js';
import { PluginsRoute } from './plugins.routes.js';
import { RemoteRoute } from './remote.routes.js';
import { RolesRoute } from './roles.routes.js';
import { RoomsRoute } from './rooms.routes.js';
import { SensorsRoute } from './sensors.routes.js';
import { ServerRoute } from './server.routes.js';
import { SharesRoute } from './shares.routes.js';
import { TrainingRoute } from './training.routes.js';
import { TunnelRoute } from './tunnel.routes.js';
import { UpdatesRoute } from './updates.routes.js';
import { UsersRoute } from './users.routes.js';
import { WorkersRoute } from './workers.routes.js';

import { isProxySignIn, normalizeBase, normalizeEmbed, renderIndexHtml } from '../render-index.js';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

const ASSET_EXT = /\.(?:js|mjs|css|map|json|wasm|webmanifest|png|jpe?g|gif|svg|ico|webp|avif|woff2?|ttf|eot|xml|txt)$/i;

export class FastifyRoutes {
  private app: FastifyInstance;

  constructor(app: FastifyInstance<any, any, any, any>) {
    this.app = app;
  }

  public async register(): Promise<void> {
    await this.app.register(ApiRoute, { prefix: '/api' });
    await this.app.register(AuditRoute, { prefix: '/api/audit' });
    await this.app.register(AuthRoute, { prefix: '/api/auth' });
    await this.app.register(BackupRoute, { prefix: '/api/backup' });
    await this.app.register(CamerasRoute, { prefix: '/api/cameras' });
    await this.app.register(CastRoute, { prefix: '/api/cast' });
    await this.app.register(ConfigRoute, { prefix: '/api/config' });
    await this.app.register(DownloadRoute, { prefix: '/api/download' });
    await this.app.register(FilesRoute, { prefix: '/api/files' });
    await this.app.register(FloorPlanRoute, { prefix: '/api/floorplan' });
    await this.app.register(RolesRoute, { prefix: '/api/roles' });
    await this.app.register(RoomsRoute, { prefix: '/api/rooms' });
    await this.app.register(FrameWorkersRoute, { prefix: '/api/frameworkers' });
    await this.app.register(PluginsRoute, { prefix: '/api/plugins' });
    await this.app.register(ServerRoute, { prefix: '/api/server' });
    await this.app.register(RemoteRoute, { prefix: '/api/remote' });
    await this.app.register(MqttRoute, { prefix: '/api/mqtt' });
    await this.app.register(AssistantRoute, { prefix: '/api/assistant' });
    await this.app.register(UsersRoute, { prefix: '/api/users' });
    await this.app.register(WorkersRoute, { prefix: '/api/workers' });
    await this.app.register(UpdatesRoute, { prefix: '/api/updates' });
    await this.app.register(InstancesRoute, { prefix: '/api/instances' });
    await this.app.register(SharesRoute, { prefix: '/api/shares' });
    await this.app.register(AutomationsRoute, { prefix: '/api/automations' });
    await this.app.register(SensorsRoute, { prefix: '/api/sensors' });
    await this.app.register(NotificationsRoute, { prefix: '/api/notifications' });
    await this.app.register(NvrRoute, { prefix: '/api/nvr' });
    await this.app.register(TrainingRoute, { prefix: '/api/training' });
    await this.app.register(OAuthRoute, { prefix: '/api/oauth' });
    await this.app.register(OAuthCallbackRoute, { prefix: '/oauth' });
    await this.app.register(WellKnownRoute, { prefix: '/.well-known' });

    const serveIndex = (req: FastifyRequest, reply: FastifyReply): void => {
      try {
        const base = normalizeBase(req.headers['x-cui-base']);
        const embed = normalizeEmbed(req.headers['x-cui-embed']);
        reply
          .type('text/html')
          .header('cache-control', 'no-store')
          .send(renderIndexHtml(base, embed, isProxySignIn(req.headers['x-cui-auth'])));
      } catch {
        reply.sendFile('index.html');
      }
    };

    this.app.get('/', serveIndex);
    this.app.get('/index.html', serveIndex);

    this.app.setNotFoundHandler((req, reply) => {
      const path = (req.url ?? '').split('?')[0];
      const isAsset = path.startsWith('/assets/') || ASSET_EXT.test(path);
      const isApi = path.startsWith('/api/') || path.startsWith('/oauth/') || path.startsWith('/tunnel/') || path.startsWith('/.well-known/');

      if (req.method !== 'GET' || isApi || isAsset) {
        reply.code(404).send({ statusCode: 404, error: 'Not Found', message: `Route ${req.method}:${path} not found` });
        return;
      }

      serveIndex(req, reply);
    });
  }

  public async registerInternal(): Promise<void> {
    await this.app.register(TunnelRoute, { prefix: '/tunnel' });
  }
}
