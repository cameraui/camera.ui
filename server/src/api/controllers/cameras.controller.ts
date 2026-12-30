import { orderBy } from '@camera.ui/common/utils';

import { withoutSecrets } from '../../access/secrets.js';
import { sourceRefusal } from '../../access/sources.js';
import { movesCamera, readsSensor, seesRoom } from '../../access/visible.js';
import { inject, tryInject } from '../../container.js';
import { createLogDownload } from '../../services/logger/logReader.js';
import { attachmentHeader } from '../../utils/attachment.js';
import { createSourceName, isCommandSource } from '../../utils/camera.js';
import { sourceOrigin, withoutSourceCredentials } from '../../utils/credentials.js';
import { CamerasService } from '../services/cameras.service.js';
import { PluginsService } from '../services/plugins.service.js';
import { RoomsService } from '../services/rooms.service.js';
import { collectBulk } from '../utils/bulk.js';
import { isInternalCall } from '../utils/internal-call.js';
import { newCameraRefusal } from '../utils/new-camera.js';
import { resolvePluginName } from '../utils/plugin.js';

import type { AccessRight, AssignedPlugin, ProbeConfig, SchemaConfig } from '@camera.ui/sdk';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { CameraUiAPI } from '../../api.js';
import type { CameraController } from '../../camera/controller.js';
import type { Go2RtcApi } from '../../go2rtc/api/index.js';
import type { RtspAccess } from '../../go2rtc/rtsp-access.js';
import type { Go2RTCProbe } from '../../go2rtc/types.js';
import type { ConfigService } from '../../services/config/index.js';
import type { LogManager } from '../../services/logger/logManager.js';
import type { DBCamera } from '../database/types.js';
import type {
  AuthLoginRequest,
  CameraProbeSourceQueryRequest,
  CameraSnapshotQueryRequest,
  CameraSourceParamsRequest,
  CameraZoneConfigPatchRequest,
  CamerasBulkDeleteRequest,
  CamerasBulkPatchRequest,
  CamerasExtensionsParamsRequest,
  CamerasExtensionsRequest,
  CamerasInsertRequest,
  CamerasParamsRequest,
  CamerasPatchRequest,
  CamerasPreviewRequest,
  CamerasSensorStorageParamsRequest,
  CamerasSensorUseRequest,
  CamerasStreamRequest,
  PaginationRequest,
  PluginExtension,
  PluginExtensionConfig,
  StoragePatchRequest,
  StorageSetRequest,
  StorageSubmitRequest,
} from '../types/index.js';

const PATCH_RIGHTS: Record<string, AccessRight> = {
  privacy: 'privacy:write',
  sources: 'sources:write',
  room: 'rooms:write',
  roomId: 'rooms:write',
};

export class CamerasController {
  private api: CameraUiAPI;
  private go2rtcApi: Go2RtcApi;
  private rtspAccess: RtspAccess;
  private configService: ConfigService;
  private logManager: LogManager;
  private service: CamerasService;
  private pluginsService: PluginsService;

  constructor(private app: FastifyInstance) {
    this.service = new CamerasService();
    this.pluginsService = new PluginsService();

    this.api = inject('api');
    this.configService = inject('configService');
    this.logManager = inject('logManager');
    this.go2rtcApi = inject('go2rtcApi');
    this.rtspAccess = inject('rtspAccess');
  }

  public listRooms(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    try {
      return reply.code(200).send(this.service.getRooms((roomId) => seesRoom(req.locals.access, roomId)));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public getByName(req: FastifyRequest<AuthLoginRequest & CamerasParamsRequest>, reply: FastifyReply): FastifyReply {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      return reply.code(200).send(shownCamera(req, camera));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async patchZoneConfig(req: FastifyRequest<AuthLoginRequest & CamerasParamsRequest & CameraZoneConfigPatchRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const updated = await this.service.patchZoneConfig(camera.name, req.body);

      return reply.code(200).send(updated && shownCamera(req, updated));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public getExtensionsByName(req: FastifyRequest<AuthLoginRequest & CamerasParamsRequest>, reply: FastifyReply): FastifyReply {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const cameraExtensions: PluginExtension[] = [];

      camera.plugins.forEach((extension: AssignedPlugin) => {
        const plugin = this.pluginsService.getPluginByName(extension.name);
        if (plugin) {
          cameraExtensions.push({
            pluginName: plugin.pluginName,
            displayName: plugin.displayName,
            contract: plugin.contract,
          });
        }
      });

      const ordered = orderBy(cameraExtensions, ['displayName'], ['asc', 'asc']);

      return reply.code(200).send(ordered);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async getExtensionConfigByName(req: FastifyRequest<AuthLoginRequest & CamerasExtensionsParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);
      const cameraDevice = this.api.getCamera(camera._id);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      if (!cameraDevice) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const proxy = cameraDevice.storageProxy(plugin.id);
      const cameraSchemaConfig = await proxy.getConfig();

      const cameraExtension: PluginExtensionConfig = {
        pluginName: plugin.pluginName,
        displayName: plugin.displayName,
        contract: plugin.contract,
        ...(req.locals.access.can('settings:write', camera._id) ? cameraSchemaConfig : withoutSecrets(cameraSchemaConfig)),
      };

      return reply.code(200).send(cameraExtension);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async patchExtensionConfigByName(
    req: FastifyRequest<AuthLoginRequest & CamerasExtensionsParamsRequest & StoragePatchRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);
      const cameraDevice = this.api.getCamera(camera._id);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      if (!cameraDevice) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const proxy = cameraDevice.storageProxy(plugin.id);
      await proxy.setConfig(req.body);

      return reply.code(200).send(req.body);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async setExtensionConfigByName(
    req: FastifyRequest<AuthLoginRequest & CamerasExtensionsParamsRequest & StorageSetRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);
      const cameraDevice = this.api.getCamera(camera._id);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      if (!cameraDevice) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const proxy = cameraDevice.storageProxy(plugin.id);
      await proxy.setValue<undefined>(req.body.key, undefined);

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async submitExtensionConfigByName(
    req: FastifyRequest<AuthLoginRequest & CamerasExtensionsParamsRequest & StorageSubmitRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);
      const cameraDevice = this.api.getCamera(camera._id);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      if (!cameraDevice) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const proxy = cameraDevice.storageProxy(plugin.id);
      const response = await proxy.submitValue(req.body.key, req.body.payload);

      return reply.code(200).send(response);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async probeSourceByName(
    req: FastifyRequest<AuthLoginRequest & CamerasParamsRequest & CameraSourceParamsRequest & CameraProbeSourceQueryRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);
    const cameraController = this.api.getCamera(camera?._id ?? '');

    if (!camera || !cameraController) {
      return reply.code(404).send({
        statusCode: 404,
        message: 'Camera not exists',
      });
    }

    const source = cameraController.sources.find((s) => s.name === req.params.sourcename);

    if (!source) {
      return reply.code(404).send({
        statusCode: 404,
        message: 'Source not exists',
      });
    }

    const probeConfig: ProbeConfig = {
      video: req.query.video,
      audio: req.query.audio,
      microphone: req.query.microphone,
    };

    try {
      const probe = await this.service.probeCameraSource(camera, source, probeConfig, req.query.refresh);
      return reply.code(200).send({ rtspUrl: source.urls.rtsp.base, onvifUrl: source.urls.rtsp.onvif, probe: shownProbe(req, camera, probe) });
    } catch {
      return reply.code(200).send({
        rtspUrl: source.urls.rtsp.base,
        onvifUrl: source.urls.rtsp.onvif,
        probe: { producers: [], consumers: [], offers: { state: 'unknown', sdp: '', video: [], audio: [], backchannel: null } } satisfies Go2RTCProbe,
      });
    }
  }

  public async streamSourceInfoByName(
    req: FastifyRequest<AuthLoginRequest & CamerasParamsRequest & CameraSourceParamsRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);
      const cameraController = this.api.getCamera(camera?._id ?? '');

      if (!camera || !cameraController) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const source = cameraController.sources.find((s) => s.name === req.params.sourcename);

      if (!source) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Source not exists',
        });
      }

      const streamInfo = await this.service.streamSourceInfo(camera, source);
      return reply.code(200).send(streamInfo && shownProbe(req, camera, streamInfo));
    } catch (error: any) {
      return reply.code(error.response?.status ?? 500).send({
        statusCode: error.response?.status ?? 500,
        message: error.response?.statusText ?? error.message,
      });
    }
  }

  public async getSnapshotByName(req: FastifyRequest<AuthLoginRequest & CamerasParamsRequest & CameraSnapshotQueryRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);
      const cameraController = this.api.getCamera(camera?._id ?? '');

      if (!camera || !cameraController || (camera.disabled && !req.locals.access.can('settings:write', camera._id))) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const snapshot = await cameraController.getSnapshot(req.query.forceNew);

      if (!snapshot) {
        return reply.code(503).send({
          statusCode: 503,
          message: 'Snapshot not available',
        });
      }

      reply.header('Content-Type', 'image/jpeg');
      return reply.code(200).send(Buffer.from(snapshot));
    } catch (error: any) {
      return reply.code(error.response?.status ?? 500).send({
        statusCode: error.response?.status ?? 500,
        message: error.response?.statusText ?? error.message,
      });
    }
  }

  public getRtspUrlsByName(req: FastifyRequest<AuthLoginRequest & CamerasParamsRequest>, reply: FastifyReply): FastifyReply {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const login = req.locals.token && this.rtspAccess.login(req.locals.token);
      if (!login) {
        return reply.code(403).send({
          statusCode: 403,
          message: 'This token cannot read RTSP streams',
        });
      }

      const port = parseInt(this.configService.go2rtcConfig.rtsp.listen.split(':')[1], 10);
      const auth = `${encodeURIComponent(login.username)}:${encodeURIComponent(login.password)}@`;

      const sources = camera.sources
        .filter((source) => source.role !== 'snapshot')
        .map((source) => ({
          name: source.name,
          role: source.role,
          // the address the client reached is one it can route to go2rtc
          url: `rtsp://${auth}${req.hostname}:${port}/${createSourceName(camera.name, source.name)}`,
        }));

      return reply.code(200).send({ sources });
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async insert(req: FastifyRequest<AuthLoginRequest & CamerasInsertRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const refusal = newCameraRefusal(req.locals.access, req.body);
      if (refusal) {
        return reply.code(403).send({ statusCode: 403, message: refusal });
      }

      const camera = this.service.findByConflictingName(req.body.name) ?? this.service.findById(req.body.name);

      if (camera) {
        return reply.code(409).send({
          statusCode: 409,
          message: 'Camera already exists',
        });
      }

      const existingGo2RtcSources = Object.keys(this.configService.go2rtcConfig.streams ?? {});

      if (req.body.sources.some((source) => existingGo2RtcSources.includes(createSourceName(req.body.name, source.name)))) {
        return reply.code(409).send({
          statusCode: 409,
          message: 'Go2Rtc Source already exist',
        });
      }

      const newCamera = await this.service.createCamera(req.body);
      req.locals.cameraIds = [newCamera._id];

      return reply.code(201).send(shownCamera(req, newCamera));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async preview(req: FastifyRequest<AuthLoginRequest & CamerasPreviewRequest>, reply: FastifyReply): Promise<FastifyReply> {
    const sourceName: string = Math.random().toString(36).substring(7);
    const streamSource = req.body.url;

    const refusal = sourceRefusal(req.locals.access, [streamSource]);
    if (refusal) {
      return reply.code(403).send({ statusCode: 403, message: refusal });
    }

    try {
      await this.go2rtcApi.streamsRoute.createStream({
        name: sourceName,
        src: [streamSource],
      });

      const img = await this.go2rtcApi.snapshotRoute.jpeg({ src: sourceName });

      await this.go2rtcApi.streamsRoute.deleteStream({
        src: sourceName,
      });

      if (!img.byteLength) {
        return reply.code(500).send({
          statusCode: 500,
          message: 'Failed to take snapshot',
        });
      }

      reply.header('Content-Type', 'image/jpeg');
      return reply.code(201).send(Buffer.from(img).toString('base64'));
    } catch (error: any) {
      try {
        await this.go2rtcApi.streamsRoute.deleteStream({
          src: sourceName,
        });
      } catch {
        // ignore
      }

      return reply.code(error.response?.status ?? 500).send({
        statusCode: error.response?.status ?? 500,
        message: error.response?.statusText ?? error.message,
      });
    }
  }

  public list(req: FastifyRequest<AuthLoginRequest & PaginationRequest>, reply: FastifyReply): FastifyReply | DBCamera[] {
    try {
      const result = this.service.list().filter((camera) => req.locals.access.sees(camera._id));
      const ordered = orderBy(result, ['name'], ['asc']);

      return ordered.map((camera) => shownCamera(req, camera));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async getStreamUrl(req: FastifyRequest<CamerasStreamRequest>, reply: FastifyReply): Promise<FastifyReply> {
    return this.sendPluginUrl(req, reply, (camera, sourceId) => camera.streamUrl(sourceId), 'Custom stream URL not available, use default source URLs');
  }

  public async getTalkUrl(req: FastifyRequest<CamerasStreamRequest>, reply: FastifyReply): Promise<FastifyReply> {
    return this.sendPluginUrl(req, reply, (camera, sourceId) => camera.talkUrl(sourceId), 'Talkback URL not available');
  }

  public async patchByName(req: FastifyRequest<AuthLoginRequest & CamerasParamsRequest & CamerasPatchRequest>, reply: FastifyReply): Promise<FastifyReply | void> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const refusal = await patchRefusal(req, camera, req.body);
      if (refusal) {
        return reply.code(403).send({ statusCode: 403, message: refusal });
      }

      const named = req.body.name && (this.service.findByConflictingName(req.body.name, camera._id) ?? this.service.findById(req.body.name));
      if (named && named._id !== camera._id) {
        return reply.code(409).send({
          statusCode: 409,
          message: `Camera name "${req.body.name}" is already in use`,
        });
      }

      const newCamera = await this.service.patchCameraByName(camera.name, req.body);

      return reply.code(200).send(newCamera && shownCamera(req, newCamera));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async clearLog(req: FastifyRequest<AuthLoginRequest & CamerasParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const cameraController = this.api.getCamera(req.params.cameraname);

      if (!cameraController) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      await this.logManager.clearLog(cameraController.logPath);
      this.app.io.of('/logs').emit('log:cleared', `camera:${cameraController.id}`);

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public downloadLog(req: FastifyRequest<AuthLoginRequest & CamerasParamsRequest>, reply: FastifyReply): FastifyReply | void {
    try {
      const cameraController = this.api.getCamera(req.params.cameraname);

      if (!cameraController) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      reply.header('Content-Type', 'application/octet-stream');
      reply.header('Content-Disposition', attachmentHeader(`camera.ui.${cameraController.name.replace(/ /g, '_')}.log.txt`));

      return reply.code(200).send(createLogDownload(cameraController.logPath));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async setSensorInUse(req: FastifyRequest<AuthLoginRequest & CamerasSensorUseRequest>, reply: FastifyReply): Promise<FastifyReply | void> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const sensor = inject('sensorRegistry').getRecord(req.params.sensorId);
      const newCamera = sensor && readsSensor(req.locals.access, sensor) && (await this.service.setSensorInUse(camera.name, req.params.sensorId, req.body.inUse));

      if (!newCamera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Sensor not exists',
        });
      }

      return reply.code(200).send(newCamera && shownCamera(req, newCamera));
    } catch (error: any) {
      return reply.code(400).send({
        statusCode: 400,
        message: error.message,
      });
    }
  }

  public async enableExtensionByName(
    req: FastifyRequest<AuthLoginRequest & CamerasExtensionsParamsRequest & CamerasExtensionsRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply | void> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const newCamera = await this.service.enableAssignmentByName(camera.name, pluginName, req.query.type);

      return reply.code(200).send(newCamera && shownCamera(req, newCamera));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async disableExtensionByName(
    req: FastifyRequest<AuthLoginRequest & CamerasExtensionsParamsRequest & CamerasExtensionsRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply | void> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const newCamera = await this.service.disableAssignmentByName(camera.name, pluginName, req.query.type);

      return reply.code(200).send(newCamera && shownCamera(req, newCamera));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async addExtensionByName(
    req: FastifyRequest<AuthLoginRequest & CamerasExtensionsParamsRequest & CamerasExtensionsRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply | void> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const newCamera = await this.service.addPluginByName(camera.name, pluginName, req.query.type);

      return reply.code(200).send(newCamera && shownCamera(req, newCamera));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async activateExtensionByName(req: FastifyRequest<AuthLoginRequest & CamerasExtensionsParamsRequest>, reply: FastifyReply): Promise<FastifyReply | void> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const newCamera = await this.service.activatePluginByName(camera.name, pluginName);

      return reply.code(200).send(newCamera && shownCamera(req, newCamera));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async deactivateExtensionByName(req: FastifyRequest<AuthLoginRequest & CamerasExtensionsParamsRequest>, reply: FastifyReply): Promise<FastifyReply | void> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const newCamera = await this.service.removePluginByName(camera.name, pluginName);

      return reply.code(200).send(newCamera && shownCamera(req, newCamera));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async removeExtensionByName(
    req: FastifyRequest<AuthLoginRequest & CamerasExtensionsParamsRequest & CamerasExtensionsRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply | void> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const newCamera = await this.service.removePluginByName(camera.name, pluginName);

      return reply.code(200).send(newCamera && shownCamera(req, newCamera));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async removeByName(req: FastifyRequest<AuthLoginRequest & CamerasParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      await this.service.removeByName(camera.name);

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async removeAll(req: FastifyRequest<AuthLoginRequest & CamerasBulkDeleteRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      if (req.body?.cameranames) {
        const result = await collectBulk(req.body.cameranames, async (cameraname) => {
          const camera = this.visibleCamera(req, cameraname);
          if (!req.locals.access.can('cameras:write', camera._id)) throw new Error('Forbidden');
          await this.service.removeByName(camera.name);
        });
        return reply.code(200).send(result);
      }

      if (req.locals.access.cameras('cameras:write') !== 'all') {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }

      await this.service.removeAll();

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async patchBulk(req: FastifyRequest<AuthLoginRequest & CamerasBulkPatchRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const result = await collectBulk(req.body.cameranames, async (cameraname) => {
        const camera = this.visibleCamera(req, cameraname);
        const refusal = await patchRefusal(req, camera, req.body.cameraData);
        if (refusal) throw new Error(refusal);
        await this.service.patchCameraByName(camera.name, req.body.cameraData);
      });
      return reply.code(200).send(result);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async getSensorConfigByName(req: FastifyRequest<AuthLoginRequest & CamerasSensorStorageParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);
      const cameraDevice = this.api.getCamera(camera._id);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      if (!cameraDevice) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const sensorId = req.params.sensorId;
      const proxy = cameraDevice.sensorStorageProxy(plugin.id, sensorId);

      let schemaConfig: SchemaConfig = { schema: [], config: {} };

      try {
        schemaConfig = await proxy.getConfig();
      } catch {
        // no storage for this sensor
      }

      const sensorExtension: PluginExtensionConfig = {
        pluginName: plugin.pluginName,
        displayName: plugin.displayName,
        contract: plugin.contract,
        ...(req.locals.access.can('settings:write', camera._id) ? schemaConfig : withoutSecrets(schemaConfig)),
      };

      return reply.code(200).send(sensorExtension);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async patchSensorConfigByName(
    req: FastifyRequest<AuthLoginRequest & CamerasSensorStorageParamsRequest & StoragePatchRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);
      const cameraDevice = this.api.getCamera(camera._id);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      if (!cameraDevice) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const sensorId = req.params.sensorId;
      const proxy = cameraDevice.sensorStorageProxy(plugin.id, sensorId);
      await proxy.setConfig(req.body);

      return reply.code(200).send(req.body);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async setSensorConfigByName(
    req: FastifyRequest<AuthLoginRequest & CamerasSensorStorageParamsRequest & StorageSetRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);
      const cameraDevice = this.api.getCamera(camera._id);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      if (!cameraDevice) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const sensorId = req.params.sensorId;
      const proxy = cameraDevice.sensorStorageProxy(plugin.id, sensorId);
      await proxy.setValue<undefined>(req.body.key, undefined);

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async submitSensorConfigByName(
    req: FastifyRequest<AuthLoginRequest & CamerasSensorStorageParamsRequest & StorageSubmitRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    try {
      const camera = this.service.findByName(req.params.cameraname) ?? this.service.findById(req.params.cameraname);

      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const pluginName = resolvePluginName(req.params);
      const plugin = this.pluginsService.getPluginByName(pluginName);
      const cameraDevice = this.api.getCamera(camera._id);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      if (!cameraDevice) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const sensorId = req.params.sensorId;
      const proxy = cameraDevice.sensorStorageProxy(plugin.id, sensorId);
      const response = await proxy.submitValue(req.body.key, req.body.payload);

      return reply.code(200).send(response);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  private visibleCamera(req: FastifyRequest<AuthLoginRequest>, nameOrId: string): DBCamera {
    const camera = this.service.findByName(nameOrId) ?? this.service.findById(nameOrId);
    if (!camera || !req.locals.access.sees(camera._id)) throw new Error('Camera not exists');
    (req.locals.cameraIds ??= []).push(camera._id);
    return camera;
  }

  private async sendPluginUrl(
    req: FastifyRequest<CamerasStreamRequest>,
    reply: FastifyReply,
    resolve: (camera: CameraController, sourceId: string) => Promise<string | undefined>,
    missing: string,
  ): Promise<FastifyReply> {
    try {
      const camera = this.api.getCamera(req.params.cameraid);
      if (!camera) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const source = camera.sources.find((s) => s.name === req.params.sourcename);
      if (!source) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Source not exists',
        });
      }

      const streamUrl = await resolve(camera, source._id);
      if (!streamUrl) {
        return reply.code(404).send({
          statusCode: 404,
          message: missing,
        });
      }
      if (isCommandSource(streamUrl)) {
        return reply.code(422).send({ statusCode: 422, message: 'The plugin answered with a command source, camera.ui does not run those' });
      }

      const workers = tryInject('workerManager');
      return reply.code(200).send({ streamUrl: (await workers?.streamUrlFromHere(camera.pluginInfo?.id, streamUrl)) ?? streamUrl });
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }
}

function showsSourceCredentials(req: FastifyRequest<AuthLoginRequest>, cameraId: string): boolean {
  return req.locals.access.can('sources:write', cameraId) && !isInternalCall(req);
}

function shownCamera(req: FastifyRequest<AuthLoginRequest>, camera: DBCamera): DBCamera {
  return showsSourceCredentials(req, camera._id) ? camera : withoutSourceCredentials(camera);
}

function shownProbe(req: FastifyRequest<AuthLoginRequest>, camera: DBCamera, probe: Go2RTCProbe): Go2RTCProbe {
  if (showsSourceCredentials(req, camera._id)) return probe;
  return {
    ...probe,
    producers: probe.producers.map(({ url, source, sdp: _sdp, ...producer }) => ({
      ...producer,
      ...(url && { url: sourceOrigin(url) }),
      ...(source && { source: sourceOrigin(source) }),
    })),
  };
}

async function patchRefusal(req: FastifyRequest<AuthLoginRequest>, camera: DBCamera, patch: CamerasPatchRequest['Body']): Promise<string | undefined> {
  const { access } = req.locals;
  const rights = new Set(Object.keys(patch).map((field) => PATCH_RIGHTS[field] ?? 'settings:write'));
  const missing = [...rights].find((right) => !access.can(right, camera._id));
  if (missing) {
    req.locals.right = missing;
    return 'Forbidden';
  }

  const { room, roomId } = patch;
  const target = room !== undefined || roomId !== undefined ? await new RoomsService().destination({ room, roomId }) : undefined;
  if (target && target.id !== camera.roomId && !movesCamera(access, camera._id, target.id)) return 'Forbidden: nobody can give themselves more access';

  const known = new Set(camera.sources.flatMap((source) => source.urls));
  const { sources = [] } = patch as Partial<Pick<DBCamera, 'sources'>>;
  const added = sources.flatMap((source) => source.urls ?? []).filter((url) => !known.has(url));
  return sourceRefusal(access, added, camera._id);
}
