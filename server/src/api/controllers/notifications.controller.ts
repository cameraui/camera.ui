import { sensorAccess } from '@camera.ui/sdk/internal';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';

import { DeviceForbiddenError } from '../../manager/notificationManager.js';
import { DeviceInputError } from '../../manager/webPushNotifier.js';
import { NotificationTilesService } from '../services/notification-tiles.service.js';
import { NotificationsService } from '../services/notifications.service.js';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { DBNotificationSettings } from '../database/types.js';
import type {
  AuthLoginRequest,
  NotificationsClearRequest,
  NotificationsEntryRequest,
  NotificationsIdsRequest,
  NotificationsListRequest,
  NotificationsMuteRequest,
  NotificationsRegisterDeviceRequest,
  NotificationsRevokeDeviceRequest,
  NotificationsSeenRequest,
  NotificationsSettingsRequest,
  NotificationsTileChoicesRequest,
  NotificationsTileCommandRequest,
  NotificationsTilesRequest,
  NotificationsUnmuteRequest,
  NotificationsUpdateDeviceRequest,
  NotificationsWebPushImageRequest,
} from '../types/index.js';

export class NotificationsController {
  private service: NotificationsService;
  private tilesService: NotificationTilesService;

  constructor(_app: FastifyInstance) {
    this.service = new NotificationsService();
    this.tilesService = new NotificationTilesService();
  }

  public async getSettings(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const userId = req.locals.user!._id;
      const settings = await this.service.getSettings(userId);
      return reply.code(200).send(settings);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async setSettings(req: FastifyRequest<AuthLoginRequest & NotificationsSettingsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const userId = req.locals.user!._id;
      // automations and the mute buttons set these, the settings page does not send them
      const { suppressed, mutedUntil, mutedCameras } = await this.service.getSettings(userId);
      // _id goes last, a client must not pick another user
      const settings: DBNotificationSettings = {
        ...req.body,
        ...(suppressed && { suppressed }),
        ...(mutedUntil !== undefined && { mutedUntil }),
        ...(mutedCameras && { mutedCameras }),
        _id: userId,
      };
      await this.service.setSettings(userId, settings);
      return reply.code(200).send(settings);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async tiles(req: FastifyRequest<AuthLoginRequest & NotificationsTilesRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { cameraIds, language } = req.query;
      return reply.code(200).send(this.tilesService.list(cameraIds, req.locals.access, language));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async tileChoices(req: FastifyRequest<AuthLoginRequest & NotificationsTileChoicesRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const choices = this.tilesService.choices(req.query.cameraId, req.locals.access);
      if (!choices) return reply.code(404).send({ statusCode: 404, message: 'Camera not found' });
      return reply.code(200).send(choices);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async tileCommand(req: FastifyRequest<AuthLoginRequest & NotificationsTileCommandRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const sensor = this.tilesService.sensor(req.params.id, req.locals.access);
      req.locals.right = sensor && sensorAccess(sensor.type).write;
      req.locals.cameraIds = sensor?.assignedCameraIds;
      const result = sensor ? await this.tilesService.command(sensor, req.body, req.locals.access) : 'not-found';
      if (typeof result === 'object') return reply.code(400).send({ statusCode: 400, message: result.rejected });

      switch (result) {
        case 'not-found':
          return reply.code(404).send({ statusCode: 404, message: 'Sensor not found' });
        case 'forbidden':
          return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
        case 'read-only':
          return reply.code(400).send({ statusCode: 400, message: 'Sensor can not be switched this way' });
        case 'disconnected':
          return reply.code(409).send({ statusCode: 409, message: 'Sensor is not connected' });
        case 'ok':
          return reply.code(204).send();
      }
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async mute(req: FastifyRequest<AuthLoginRequest & NotificationsMuteRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const settings = await this.service.mute(req.locals.user!._id, req.body.minutes, req.body.cameraIds);
      return reply.code(200).send(settings);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async unmute(req: FastifyRequest<AuthLoginRequest & NotificationsUnmuteRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { scope, cameraIds } = req.query;
      const { _id: userId } = req.locals.user!;
      if (scope && scope !== 'user' && !req.locals.access.full) {
        return reply.code(403).send({ statusCode: 403, message: 'Only an admin can end a mute that applies to others' });
      }
      const settings = scope ? await this.service.liftMute(userId, scope) : await this.service.unmute(userId, cameraIds);
      return reply.code(200).send(settings);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async muteState(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      return reply.code(200).send(this.service.muteState(req.locals.user!._id, req.locals.access));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async listDevices(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const userId = req.locals.user!._id;
      const devices = await this.service.listDevices(userId, req.locals.access);
      return reply.code(200).send(devices);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async listSources(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const sources = this.service.listSources(req.locals.access);
      return reply.code(200).send(sources);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async list(req: FastifyRequest<AuthLoginRequest & NotificationsListRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      return reply.code(200).send(this.service.list(req.locals.user!._id, req.query, req.locals.access));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async get(req: FastifyRequest<AuthLoginRequest & NotificationsEntryRequest>, reply: FastifyReply): Promise<FastifyReply> {
    const entry = this.service.get(req.locals.user!._id, req.params.id, req.locals.access);
    if (!entry) {
      return reply.code(404).send({ statusCode: 404, message: 'Notification not found' });
    }
    return reply.code(200).send(entry);
  }

  public async remove(req: FastifyRequest<AuthLoginRequest & NotificationsEntryRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.service.remove(req.locals.user!._id, req.locals.access, [req.params.id]);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async removeMany(req: FastifyRequest<AuthLoginRequest & NotificationsIdsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.service.remove(req.locals.user!._id, req.locals.access, req.body?.ids);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async clear(req: FastifyRequest<AuthLoginRequest & NotificationsClearRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.service.remove(req.locals.user!._id, req.locals.access, undefined, req.query.bell);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async markUnseen(req: FastifyRequest<AuthLoginRequest & NotificationsEntryRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.service.markUnseen(req.locals.user!._id, req.locals.access, req.params.id);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async getHistory(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const history = this.service.getHistory(req.locals.user!._id, req.locals.access);
      return reply.code(200).send(history);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async clearHistory(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.service.remove(req.locals.user!._id, req.locals.access);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async historyImage(req: FastifyRequest<AuthLoginRequest & { Params: { id: string } }>, reply: FastifyReply): Promise<FastifyReply> {
    return this.sendImage(reply, this.service.getHistoryImagePath(req.locals.user!._id, req.params.id, req.locals.access));
  }

  public async webPushKey(_req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    try {
      return reply.code(200).send({ publicKey: await this.service.webPushKey() });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async webPushImage(req: FastifyRequest<NotificationsWebPushImageRequest>, reply: FastifyReply): Promise<FastifyReply> {
    return this.sendImage(reply, this.service.getWebPushImagePath(req.params.deviceId, req.params.id, req.query.sig));
  }

  public async historyVideo(req: FastifyRequest<AuthLoginRequest & { Params: { id: string } }>, reply: FastifyReply): Promise<FastifyReply> {
    const path = this.service.getHistoryVideoPath(req.locals.user!._id, req.params.id, req.locals.access);
    if (!path) {
      return reply.code(404).send({ statusCode: 404, message: 'No video for this notification' });
    }
    try {
      const { size } = await stat(path);
      reply.header('accept-ranges', 'bytes').header('cache-control', 'private, max-age=31536000, immutable').type('video/mp4');

      // Safari refuses to play <video> without range responses
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
      if (range && (range[1] || range[2])) {
        const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
        const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        if (start >= size || start > end) {
          return reply.code(416).header('content-range', `bytes */${size}`).send();
        }
        return reply
          .code(206)
          .header('content-range', `bytes ${start}-${end}/${size}`)
          .header('content-length', end - start + 1)
          .send(createReadStream(path, { start, end }));
      }
      return reply.code(200).header('content-length', size).send(createReadStream(path));
    } catch {
      return reply.code(404).send({ statusCode: 404, message: 'No video for this notification' });
    }
  }

  public async markSeen(req: FastifyRequest<AuthLoginRequest & NotificationsEntryRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.service.markSeen(req.locals.user!._id, req.locals.access, [req.params.id]);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async markManySeen(req: FastifyRequest<AuthLoginRequest & NotificationsSeenRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.service.markSeen(req.locals.user!._id, req.locals.access, req.body?.ids, req.body?.bell);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async registerDevice(req: FastifyRequest<AuthLoginRequest & NotificationsRegisterDeviceRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const userId = req.locals.user!._id;
      if (!req.body?.pluginName || typeof req.body.pluginName !== 'string') {
        return reply.code(400).send({ statusCode: 400, message: 'pluginName is required' });
      }
      const device = await this.service.registerDevice(userId, req.body, req.locals.jwt?.device_id);
      return reply.code(201).send(device);
    } catch (error: any) {
      const message = error?.message ?? String(error);
      // plugin state issues, a 503 lets the UI hint to install or start the plugin
      const isStateIssue = /not found|not running|does not implement/i.test(message);
      const status = error instanceof DeviceInputError ? 400 : isStateIssue ? 503 : 500;
      req.log.warn({ pluginName: req.body?.pluginName, err: message }, 'registerDevice failed');
      return reply.code(status).send({ statusCode: status, message });
    }
  }

  public async revokeDevice(req: FastifyRequest<AuthLoginRequest & NotificationsRevokeDeviceRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.service.revokeDevice(req.params.id, req.locals.user!._id, req.locals.access);
      return reply.code(204).send();
    } catch (error: any) {
      if (error instanceof DeviceForbiddenError) {
        return reply.code(403).send({ statusCode: 403, message: error.message });
      }
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async updateDevice(req: FastifyRequest<AuthLoginRequest & NotificationsUpdateDeviceRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      if (Object.keys(req.body).length === 0) {
        return reply.code(400).send({ statusCode: 400, message: 'No editable fields supplied (name, active, muteActions)' });
      }

      const updated = await this.service.updateDevice(req.params.id, req.body, req.locals.user!._id, req.locals.access);
      return reply.code(200).send(updated);
    } catch (error: any) {
      if (error instanceof DeviceForbiddenError) {
        return reply.code(403).send({ statusCode: 403, message: error.message });
      }
      const status = (error?.message ?? '').includes('not found') ? 404 : 500;
      return reply.code(status).send({ statusCode: status, message: error.message });
    }
  }

  private async sendImage(reply: FastifyReply, path: string | null): Promise<FastifyReply> {
    const data = path ? await readFile(path).catch(() => undefined) : undefined;
    if (!data) return reply.code(404).send({ statusCode: 404, message: 'No image for this notification' });
    return reply.code(200).header('cache-control', 'private, max-age=31536000, immutable').type(this.imageMime(data)).send(data);
  }

  private imageMime(data: Buffer): string {
    if (data[0] === 0x89 && data[1] === 0x50) return 'image/png';
    if (data[0] === 0x47 && data[1] === 0x49) return 'image/gif';
    if (data.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
    return 'image/jpeg';
  }
}
