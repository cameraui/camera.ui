import { orderBy } from '@camera.ui/common/utils';
import { canCreateCameras, canProvideSensorsToAnyCameras, hasInterface, PluginInterface, PluginRole } from '@camera.ui/sdk';
import { pathExists, remove } from 'fs-extra/esm';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { nvrNamesRights, pluginSettingsRight } from '../../access/plugins.js';
import { withoutSecrets } from '../../access/secrets.js';
import { inject } from '../../container.js';
import { PluginManager } from '../../plugins/index.js';
import { NVR_PLUGIN_NAMES } from '../../plugins/nvrNames.js';
import { PLUGIN_IDENTIFIER_PATTERN } from '../../plugins/types.js';
import { ConfigService } from '../../services/config/index.js';
import { createLogDownload } from '../../services/logger/logReader.js';
import { attachmentHeader } from '../../utils/attachment.js';
import { cameraPlugins } from '../../utils/camera-plugins.js';
import { checkEngineCompatibility, checkProtocolCompat } from '../../utils/engines.js';
import { squarePng } from '../../utils/image.js';
import { getFullManifest, getPackument, getVersionsAndDistTags, invalidatePackage, readPackageFile, searchPackages } from '../../utils/npm/index.js';
import { liveDistTags, readTarballPackageJson } from '../../utils/npm/registry.js';
import { objectPluginForThisHost } from '../../utils/object-plugin.js';
import { hostPlatform, isPlatformCompatible, platformRequirement } from '../../utils/platform.js';
import { computeTrust, getBlock, getBlocklist, getCatalog, getVerified, getWeeklyDownloads, invalidateRegistry } from '../../utils/plugin-registry/index.js';
import { TtlCache } from '../../utils/ttl-cache.js';
import { CamerasService } from '../services/cameras.service.js';
import { assertProtocolCompat, PluginInstallService } from '../services/plugin-install.service.js';
import { PluginsService } from '../services/plugins.service.js';
import { collectBulk, collectBulkParallel } from '../utils/bulk.js';
import { resolvePluginName } from '../utils/plugin.js';
import { pluginUpdateState } from '../utils/update-state.js';
import { emitLogCleared } from '../websocket/nsp/logs.js';

import type { JsonSchema } from '@camera.ui/sdk';
import type { MultipartFile } from '@fastify/multipart';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Server } from 'socket.io';
import type { Plugin } from '../../plugins/plugin.js';
import type { ProxyServer } from '../../rpc/index.js';
import type { LoggerService } from '../../services/logger/index.js';
import type { LogManager } from '../../services/logger/logManager.js';
import type { NpmSearchObject } from '../../utils/npm/index.js';
import type { PlatformRequirement } from '../../utils/platform.js';
import type { CatalogEntry, VerifiedEntry } from '../../utils/plugin-registry/index.js';
import type {
  AuthLoginRequest,
  CameraUiPlugin,
  INpmPluginState,
  PaginationRequest,
  PluginExtension,
  PluginExtensionConfig,
  PluginsBulkInstallRequest,
  PluginsBulkNamesRequest,
  PluginsBulkUninstallRequest,
  PluginsInsertRequest,
  PluginsParamsNameRequest,
  PluginsParamsRemoveRequest,
  PluginsProgress,
  PluginsQueryRequest,
  PluginsSetup,
  StoragePatchRequest,
  StorageSetRequest,
  StorageSubmitRequest,
} from '../types/index.js';
import type { SocketService } from '../websocket/index.js';
import type { ServerNamespace } from '../websocket/nsp/server.js';

interface LocalInstallRequest {
  Body?: { upload?: MultipartFile & { filepath?: string } };
}

const searchResultBlacklist = new Set(['camera.ui', 'homebridge-camera-ui']);
const MAX_REGISTRY_FILE_BYTES = 5 * 1024 * 1024;
const pluginLogoCache = new TtlCache<string, string>({ max: 100, ttl: 1000 * 60 * 60 * 24 });

function normalizeRepoUrl(url: string): string {
  let normalized = url.trim().replace(/^git\+/, '');

  const scpMatch = /^git@([^:]+):(.+)$/.exec(normalized);
  if (scpMatch) {
    normalized = `https://${scpMatch[1]}/${scpMatch[2]}`;
  }

  normalized = normalized
    .replace(/^ssh:\/\/git@/, 'https://')
    .replace(/^git:\/\//, 'https://')
    .replace(/\.git$/, '');

  return normalized;
}

function isInstalledVersion(plugin: Plugin | undefined, version?: string): plugin is Plugin {
  return plugin !== undefined && (!version || version === plugin.info.installedVersion);
}

async function readDoc(path: string): Promise<string | null> {
  return (await pathExists(path)) ? readFile(path, 'utf8') : null;
}

function matchesSearch(pkg: NpmSearchObject, query: string): boolean {
  const haystack = [pkg.name, PluginManager.transformDisplaName(pkg.name), pkg.description, pkg.publisher?.username, ...(pkg.keywords ?? [])].join(' ').toLowerCase();
  // npm qualifiers such as keywords:unifi still narrow by their value
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.replace(/^\w+:/, ''));
  return terms.every((term) => haystack.includes(term));
}

export class PluginsController {
  private logger: LoggerService;
  private logManager: LogManager;
  private configService: ConfigService;
  private io: Server;
  private pluginManager: PluginManager;
  private proxyServer: ProxyServer;
  private service: PluginsService;
  private installer: PluginInstallService;
  private camerasService: CamerasService;
  private socketService: SocketService;

  constructor(private app: FastifyInstance) {
    this.io = app.io;
    this.service = new PluginsService();
    this.installer = new PluginInstallService();
    this.camerasService = new CamerasService();

    this.logger = inject('logger');
    this.logManager = inject('logManager');
    this.configService = inject('configService');
    this.pluginManager = inject('pluginManager');
    this.proxyServer = inject('proxy');
    this.socketService = inject('socketService');
  }

  public async enableByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      this.enableOne(resolvePluginName(req.params));
      return reply.code(204).send();
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({
        statusCode,
        message: error.message,
      });
    }
  }

  public async enableBulk(req: FastifyRequest<AuthLoginRequest & PluginsBulkNamesRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const result = await collectBulk(req.body.pluginNames, async (pluginName) => {
        try {
          this.enableOne(pluginName);
        } catch (error: any) {
          if (error.statusCode !== 400) throw error;
        }
      });
      return reply.code(200).send(result);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async disableByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      this.disableOne(resolvePluginName(req.params));
      return reply.code(204).send();
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({
        statusCode,
        message: error.message,
      });
    }
  }

  public async disableBulk(req: FastifyRequest<AuthLoginRequest & PluginsBulkNamesRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const result = await collectBulk(req.body.pluginNames, async (pluginName) => {
        try {
          this.disableOne(pluginName);
        } catch (error: any) {
          // already disabled is a no-op in bulk, not a failure
          if (error.statusCode !== 400) throw error;
        }
      });
      return reply.code(200).send(result);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public getByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): FastifyReply {
    try {
      const pluginName = resolvePluginName(req.params);
      const plugin = this.service.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const isNvr = NVR_PLUGIN_NAMES.includes(plugin.pluginName);
      return reply.code(200).send({ ...plugin.info, ...(isNvr && { namesRights: nvrNamesRights(plugin) }) });
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async getPluginUpdateByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const plugin = this.service.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const updateState = await this.getPluginFromNpm(plugin.info);

      return reply.code(200).send(updateState);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async getVersionsByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const availableVersions = await getVersionsAndDistTags(pluginName);
      return reply.code(200).send(availableVersions);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async getEngineCompatByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest & PluginsQueryRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const pluginVersion = req.query.pluginversion ?? 'latest';

      let engines: Record<string, string> | undefined;
      let requirement: PlatformRequirement = {};
      let protocolLevel: number | undefined;

      try {
        const manifest = await getFullManifest(`${pluginName}@${pluginVersion}`);
        engines = manifest.engines;
        requirement = platformRequirement(manifest);
        protocolLevel = manifest.cameraui?.protocolLevel;
      } catch (error: any) {
        this.logger.warn(`Failed to resolve engines for ${pluginName}@${pluginVersion}: ${error.message}`);
        return reply.code(200).send({ compatible: true, issues: [], platformCompatible: true });
      }

      const issues = checkEngineCompatibility(engines, ConfigService.VERSION, process.version);

      return reply.code(200).send({
        compatible: issues.length === 0,
        issues,
        ...requirement,
        platformCompatible: isPlatformCompatible(requirement),
        protocolCompat: checkProtocolCompat(protocolLevel),
      });
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async getPluginLogoByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const plugin = this.service.getPluginByName(pluginName);
      if (!plugin && !req.locals.access.can('plugins:read')) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }

      pluginLogoCache.purgeStale();

      const cacheKey = plugin ? pluginName : `${pluginName}@latest`;

      let base64Logo = pluginLogoCache.get(cacheKey) ?? null;
      base64Logo ??= plugin ? await this.readLogoFromPath(join(plugin.installPath, 'logo.png')) : await this.readLogoFromTarball(pluginName);

      if (!base64Logo) {
        if (!plugin) pluginLogoCache.set(cacheKey, '');
        return reply.code(200).send(Buffer.from('').toString('base64'));
      }

      pluginLogoCache.set(cacheKey, base64Logo);

      reply.header('Content-Type', 'image/png');
      return reply.code(200).send(`data:image/png;base64,${base64Logo}`);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async getConfigByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const pluginWorker = this.service.getPluginProcessByName(pluginName);

      if (!pluginWorker) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const schemaConfig = await pluginWorker.storageProxy.getConfig();

      const cameraExtension: PluginExtensionConfig = {
        pluginName: pluginWorker.plugin.pluginName,
        displayName: pluginWorker.plugin.displayName,
        contract: pluginWorker.plugin.contract,
        ...(req.locals.access.can(pluginSettingsRight(pluginName, 'write')) ? schemaConfig : withoutSecrets(schemaConfig)),
      };

      return reply.code(200).send(cameraExtension);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async patchConfigByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest & StoragePatchRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const pluginWorker = this.service.getPluginProcessByName(pluginName);

      if (!pluginWorker) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      await pluginWorker.storageProxy.setConfig(req.body);

      return reply.code(200).send(req.body);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async setConfigByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest & StorageSetRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const pluginWorker = this.service.getPluginProcessByName(pluginName);

      if (!pluginWorker) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      await pluginWorker.storageProxy.setValue<undefined>(req.body.key, undefined);

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async submitConfigByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest & StorageSubmitRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const pluginWorker = this.service.getPluginProcessByName(pluginName);

      if (!pluginWorker) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const response = await pluginWorker.storageProxy.submitValue(req.body.key, req.body.payload);

      return reply.code(200).send(response);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async getPluginInterface(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const pluginWorker = this.service.getPluginProcessByName(pluginName);

      if (!pluginWorker?.pluginProxy) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists or not running',
        });
      }

      const contract = pluginWorker.plugin.contract;
      const allSettings: JsonSchema[] = [];

      try {
        if (hasInterface(contract, PluginInterface.MotionDetection)) {
          const motionDetectionSettings = await pluginWorker.pluginProxy.motionDetectionSettings?.();
          if (motionDetectionSettings) allSettings.push(...motionDetectionSettings);
        }
        if (hasInterface(contract, PluginInterface.ObjectDetection)) {
          const objectDetectionSettings = await pluginWorker.pluginProxy.objectDetectionSettings?.();
          if (objectDetectionSettings) allSettings.push(...objectDetectionSettings);
        }
        if (hasInterface(contract, PluginInterface.AudioDetection)) {
          const audioDetectionSettings = await pluginWorker.pluginProxy.audioDetectionSettings?.();
          if (audioDetectionSettings) allSettings.push(...audioDetectionSettings);
        }
        if (hasInterface(contract, PluginInterface.FaceDetection)) {
          const faceDetectionSettings = await pluginWorker.pluginProxy.faceDetectionSettings?.();
          if (faceDetectionSettings) allSettings.push(...faceDetectionSettings);
        }
        if (hasInterface(contract, PluginInterface.LicensePlateDetection)) {
          const licensePlateDetectionSettings = await pluginWorker.pluginProxy.licensePlateDetectionSettings?.();
          if (licensePlateDetectionSettings) allSettings.push(...licensePlateDetectionSettings);
        }
        if (hasInterface(contract, PluginInterface.ClassifierDetection)) {
          const classifierDetectionSettings = await pluginWorker.pluginProxy.classifierDetectionSettings?.();
          if (classifierDetectionSettings) allSettings.push(...classifierDetectionSettings);
        }
      } catch {
        // ignore
      }

      return reply.code(200).send(allSettings.length > 0 ? allSettings : undefined);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public getContractByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): FastifyReply {
    try {
      const pluginName = resolvePluginName(req.params);
      const plugin = this.service.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const contract = plugin.contract;
      const onlyOwnCameras = canCreateCameras(contract) && !canProvideSensorsToAnyCameras(contract);
      const camerasList = onlyOwnCameras ? this.camerasService.listByPluginId(plugin.id) : this.camerasService.list();

      const cameras =
        camerasList
          .filter((camera) => req.locals.access.sees(camera._id))
          .map((camera) => {
            return {
              id: camera._id,
              name: camera.name,
              plugins: camera.plugins,
              assignments: camera.assignments,
              pluginInfo: camera.pluginInfo,
            };
          }) || [];

      return reply.code(200).send({ contract, cameras });
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async getReadmeByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest & PluginsQueryRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const plugin = this.service.getPluginByName(pluginName);
      const installed = isInstalledVersion(plugin, req.query.pluginversion);
      if (!installed && !req.locals.access.can('plugins:read')) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }

      const file = installed ? await readDoc(join(plugin.installPath, 'README.md')) : await this.readRegistryDoc(pluginName, 'README.md', req.query.pluginversion);

      if (file === null) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Readme not found',
        });
      }

      reply.header('Content-Type', 'text/plain');
      return reply.code(200).send(file);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async getChangelogByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest & PluginsQueryRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const plugin = this.service.getPluginByName(pluginName);
      const installed = isInstalledVersion(plugin, req.query.pluginversion);
      if (!installed && !req.locals.access.can('plugins:read')) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }

      const file = installed ? await readDoc(join(plugin.installPath, 'CHANGELOG.md')) : await this.readRegistryDoc(pluginName, 'CHANGELOG.md', req.query.pluginversion);

      if (file === null) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Changelog not found',
        });
      }

      reply.header('Content-Type', 'text/plain');
      return reply.code(200).send(file);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public list(_req: FastifyRequest<AuthLoginRequest & PaginationRequest>, reply: FastifyReply): FastifyReply | CameraUiPlugin[] {
    try {
      const installedPlugins = this.service.listPlugins();
      const plugins = installedPlugins.map((plugin) => ({
        ...plugin.info,
        workerAgentId: this.service.getPluginDbByName(plugin.pluginName)?.workerAgentId,
        workerOnly: this.service.getPluginDbByName(plugin.pluginName)?.workerOnly,
      }));

      return orderBy(plugins, ['displayName'], ['asc']);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public listExtensions(_req: FastifyRequest<AuthLoginRequest & PaginationRequest>, reply: FastifyReply): FastifyReply | PluginExtension[] {
    try {
      const installedPlugins = this.service.listPlugins();
      const allExtensions: PluginExtension[] = installedPlugins.map((plugin) => ({
        pluginName: plugin.pluginName,
        displayName: plugin.displayName,
        contract: plugin.contract,
      }));

      return orderBy(allExtensions, ['displayName'], ['asc']);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async restartByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const plugin = this.service.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const pluginProcess = this.service.getPluginProcessByName(pluginName);

      if (!pluginProcess) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin process not initialized',
        });
      }

      const remote = pluginProcess.isRemoteWorker;
      await pluginProcess.restart();

      return reply.code(remote ? 202 : 204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async clearLog(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const plugin = this.service.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      await this.logManager.clearLog(plugin.logPath);
      emitLogCleared(this.app.io, `plugin:${plugin.id}`);

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public downloadLog(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): FastifyReply | void {
    try {
      const pluginName = resolvePluginName(req.params);
      const plugin = this.service.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      reply.header('Content-Type', 'application/octet-stream');
      reply.header('Content-Disposition', attachmentHeader(`camera.ui.${plugin.pluginName}.log.txt`));

      return reply.code(200).send(createLogDownload(plugin.logPath));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async search(req: FastifyRequest<AuthLoginRequest & PluginsQueryRequest & PaginationRequest>, reply: FastifyReply): Promise<FastifyReply | CameraUiPlugin[]> {
    try {
      const query = req.query.pluginname ?? '';

      if (req.query.refresh) {
        invalidateRegistry();
        invalidatePackage();
      }

      // npm ignores free text next to a keywords filter and caps the text at 64 characters, so the match runs here
      const searchResults = (await searchPackages('keywords:camera-ui-plugin not:deprecated')).filter((pkg) => matchesSearch(pkg, query));

      const [catalog, verified, blocklist] = await Promise.all([getCatalog(), getVerified(), getBlocklist()]);
      const installedPlugins = this.service.listPlugins();

      const result: CameraUiPlugin[] = [];

      for (const pkg of searchResults) {
        if (!(pkg.name.startsWith('camera-ui-') || this.isScopedPlugin(pkg.name))) {
          continue;
        }
        if (searchResultBlacklist.has(pkg.name)) {
          continue;
        }

        const isInstalled = installedPlugins.find((installedPlugin) => installedPlugin.pluginName === pkg.name);

        if (isInstalled) {
          const plugin = isInstalled.info;
          plugin.lastUpdated = pkg.date;

          const block = getBlock(pkg.name, plugin.installedVersion, blocklist);
          if (block) {
            plugin.blocked = block;
            await this.autoDisableBlockedPlugin(isInstalled, block);
          }

          this.enrichPlugin(plugin, pkg, catalog, verified);
          result.push(plugin);
          continue;
        }

        if (getBlock(pkg.name, pkg.version, blocklist)) {
          continue;
        }

        const plugin: CameraUiPlugin = {
          id: '0',
          pluginName: pkg.name,
          displayName: PluginManager.transformDisplaName(pkg.name),
          private: false,
          isPython: false,
          isGo: false,
          isNode: true,
          publicPackage: true,
          installedVersion: undefined,
          latestVersion: pkg.version,
          lastUpdated: pkg.date,
          description: pkg.description ? pkg.description.replace(/(?:https?|ftp):\/\/[\n\S]+/g, '').trim() : pkg.name,
          links: pkg.links,
          author: pkg.publisher?.username,
          contract: {
            role: PluginRole.SensorProvider,
            provides: [],
            consumes: [],
            interfaces: [],
            name: '',
          },
          // search results carry no platform data, the install checks it
          compatible: true,
        };

        this.enrichPlugin(plugin, pkg, catalog, verified);
        result.push(plugin);
      }

      const downloads = await getWeeklyDownloads(result.map((plugin) => plugin.pluginName));
      for (const plugin of result) {
        const weekly = downloads[plugin.pluginName];
        if (typeof weekly === 'number') {
          plugin.downloads = { weekly };
        }
      }

      if (!result.length && PLUGIN_IDENTIFIER_PATTERN.test(query.toLowerCase()) && !searchResultBlacklist.has(query.toLowerCase())) {
        const singlePluginQuey = await this.searchNpmRegistrySingle(query.toLowerCase());
        return singlePluginQuey ? [singlePluginQuey] : [];
      }

      return orderBy(result, ['displayName'], ['asc']);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async startByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const plugin = this.service.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const pluginProcess = this.service.getPluginProcessByName(pluginName);

      if (!pluginProcess) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin process not initialized',
        });
      }

      await pluginProcess.start();

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async stopByName(req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const pluginName = resolvePluginName(req.params);
      const plugin = this.service.getPluginByName(pluginName);

      if (!plugin) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin not exists',
        });
      }

      const pluginProcess = this.service.getPluginProcessByName(pluginName);

      if (!pluginProcess) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Plugin process not initialized',
        });
      }

      await pluginProcess.teardown();

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async installOrUpdate(req: FastifyRequest<AuthLoginRequest & PluginsInsertRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { pluginname, pluginversion, reinstall } = req.body;
      await this.assertInstalls(req, pluginname, pluginversion);
      const plugin = await this.installer.installOne(pluginname, pluginversion, reinstall);

      const serverNsp = this.socketService.namespaces.get('/server');
      await (serverNsp as ServerNamespace).checkPlugins();

      return reply.code(201).send(plugin.info);
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({
        statusCode,
        message: error.message,
      });
    }
  }

  public async installLocal(req: FastifyRequest<AuthLoginRequest & LocalInstallRequest>, reply: FastifyReply): Promise<FastifyReply> {
    const file = req.body?.upload;
    if (!req.isMultipart() || !file?.filepath) {
      return reply.code(400).send({ statusCode: 400, message: 'Upload the packed plugin in the form field "upload".' });
    }

    try {
      const plugin = await this.installFromFile(file.filepath);

      const serverNsp = this.socketService.namespaces.get('/server');
      await (serverNsp as ServerNamespace).checkPlugins();

      return reply.code(201).send(plugin.info);
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({ statusCode, message: error.message });
    } finally {
      await remove(dirname(file.filepath)).catch(() => {});
    }
  }

  public localTarget(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    return reply.code(200).send(hostPlatform());
  }

  public async installBulk(req: FastifyRequest<AuthLoginRequest & PluginsBulkInstallRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const wanted = new Map(req.body.plugins.map((entry) => [entry.pluginname, entry]));
      const result = await collectBulkParallel([...wanted.keys()], async (pluginname) => {
        const { pluginversion, reinstall } = wanted.get(pluginname)!;
        await this.assertInstalls(req, pluginname, pluginversion);
        await this.installer.installOne(pluginname, pluginversion, reinstall);
      });

      const serverNsp = this.socketService.namespaces.get('/server');
      await (serverNsp as ServerNamespace).checkPlugins();

      return reply.code(200).send(result);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async setup(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply | PluginsSetup> {
    try {
      const { DEFAULT_PLUGINS } = this.configService;
      const untouched = this.service.listPlugins().every((plugin) => DEFAULT_PLUGINS.includes(plugin.pluginName)) && !this.camerasService.list().length;
      const [objectPlugin, cameras] = await Promise.all([objectPluginForThisHost(ConfigService.RUNNING_VERSION), cameraPlugins()]);
      return { available: untouched, objectPlugin, cameraPlugins: cameras };
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public installSetup(req: FastifyRequest<AuthLoginRequest & PluginsBulkNamesRequest>, reply: FastifyReply): FastifyReply {
    this.installer.installInBackground(req.body.pluginNames);
    return reply.code(202).send();
  }

  public clearFailedInstalls(req: FastifyRequest<AuthLoginRequest & PluginsBulkNamesRequest>, reply: FastifyReply): FastifyReply {
    this.service.clearFailedInstalls(req.body.pluginNames);
    return reply.code(204).send();
  }

  public async installProgress(_req: FastifyRequest<AuthLoginRequest & PaginationRequest>, reply: FastifyReply): Promise<FastifyReply | PluginsProgress[]> {
    try {
      const pluginsInProgress = this.service.installingPlugins().filter((entry) => entry.status !== 'failed');
      return orderBy(pluginsInProgress, ['pluginName'], ['asc']);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async uninstallByName(
    req: FastifyRequest<AuthLoginRequest & PluginsParamsNameRequest & PluginsParamsRemoveRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    try {
      await this.uninstallOne(resolvePluginName(req.params), req.query.removeStorage);

      const serverNsp = this.socketService.namespaces.get('/server');
      await (serverNsp as ServerNamespace).checkPlugins();

      return reply.code(204).send();
    } catch (error: any) {
      const statusCode = error.statusCode ?? 500;
      return reply.code(statusCode).send({
        statusCode,
        message: error.message,
      });
    }
  }

  public async uninstallAll(req: FastifyRequest<AuthLoginRequest & PluginsBulkUninstallRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      if (req.body?.pluginNames) {
        const result = await collectBulkParallel(req.body.pluginNames, async (pluginName) => {
          await this.uninstallOne(pluginName, req.query.removeStorage);
        });

        const serverNsp = this.socketService.namespaces.get('/server');
        await (serverNsp as ServerNamespace).checkPlugins();

        return reply.code(200).send(result);
      }

      this.logger.log('Uninstalling all plugins');

      const plugins = this.service.listPlugins();
      const pluginNames = plugins.map((plugin) => plugin.pluginName);

      await Promise.all(plugins.map((plugin) => this.service.manage(plugin.pluginName, 'uninstall', undefined, plugin.id)));

      for (const plugin of plugins) {
        await this.pluginManager.removePlugin(plugin, req.query.removeStorage);
      }
      this.service.emitManageQueue();

      pluginNames.forEach((name) => invalidatePackage(name));

      this.logger.log('All plugins uninstalled');

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  private enableOne(pluginName: string): void {
    const plugin = this.service.getPluginByName(pluginName);

    if (!plugin) {
      throw Object.assign(new Error('Plugin not exists'), { statusCode: 404 });
    }

    if (!plugin.disabled) {
      throw Object.assign(new Error('Plugin already enabled'), { statusCode: 400 });
    }

    plugin.disabled = false;

    if (this.configService.config.plugins.disabledPlugins.includes(pluginName)) {
      const index = this.configService.config.plugins.disabledPlugins.indexOf(pluginName);
      this.configService.config.plugins.disabledPlugins.splice(index, 1);
      this.configService.writeConfig();
    }

    // not awaited, the plugin-status socket event reports the outcome
    this.pluginManager.startPluginChild(pluginName).catch((error: unknown) => {
      this.logger.error(`Failed to start plugin ${pluginName} after enable:`, error);
    });
  }

  private disableOne(pluginName: string): void {
    const plugin = this.service.getPluginByName(pluginName);

    if (!plugin) {
      throw Object.assign(new Error('Plugin not exists'), { statusCode: 404 });
    }

    if (plugin.disabled) {
      throw Object.assign(new Error('Plugin already disabled'), { statusCode: 400 });
    }

    plugin.disabled = true;

    this.configService.config.plugins.disabledPlugins.push(pluginName);
    this.configService.writeConfig();

    // not awaited, a graceful teardown can run into its shutdown grace period
    this.pluginManager.stopPluginChild(pluginName).catch((error: unknown) => {
      this.logger.error(`Failed to stop plugin ${pluginName} after disable:`, error);
    });
  }

  private async installFromFile(tarball: string): Promise<Plugin> {
    const pjson = await readTarballPackageJson(tarball).catch((error: Error) => {
      throw Object.assign(error, { statusCode: 400 });
    });
    const { name, version } = pjson;

    if (!PluginManager.isQualifiedPluginIdentifier(name) || typeof version !== 'string') {
      throw Object.assign(new Error("The package.json needs a version and a name that begins with 'camera-ui-' or '@scope/camera-ui-'."), { statusCode: 400 });
    }
    if (!pjson.keywords?.includes('camera-ui-plugin')) {
      throw Object.assign(new Error("The package.json needs the keyword 'camera-ui-plugin'."), { statusCode: 400 });
    }
    assertProtocolCompat(pjson.cameraui?.protocolLevel);
    if (this.service.getPluginDbByName(name)?.workerAgentId) {
      throw Object.assign(new Error(`${name} runs on a worker. Move it back to this server first.`), { statusCode: 409 });
    }

    let plugin = this.pluginManager.plugins.get(name);

    this.logger.log(`Installing plugin from a file: ${name}@${version}`);

    const installPath = await this.service.manage(name, plugin ? 'update' : 'install', version, plugin?.id, { tarball });

    if (!plugin) {
      plugin = await this.installer.loadInstalledPlugin(installPath);
    } else {
      // a plugin that crashed or was stopped starts with the new build
      await this.service.startPlugin(name);
    }

    await plugin.reparsePackageJson();

    return plugin;
  }

  private async uninstallOne(pluginName: string, removeStorage?: boolean): Promise<void> {
    const plugin = this.service.getPluginByName(pluginName);

    if (!plugin) {
      throw Object.assign(new Error('Plugin not exists'), { statusCode: 404 });
    }

    this.logger.log(`Uninstalling plugin: ${plugin.pluginName}.${plugin.displayName} (${plugin.info.installedVersion})`);

    await this.service.manage(plugin.pluginName, 'uninstall', undefined, plugin.id);
    await this.pluginManager.removePlugin(plugin, removeStorage);
    this.service.emitManageQueue();

    invalidatePackage(plugin.pluginName);

    this.logger.log(`Plugin uninstalled: ${plugin.pluginName}.${plugin.displayName} (${plugin.info.installedVersion})`);
  }

  private async readLogoFromPath(logoPath: string): Promise<string | null> {
    if (!(await pathExists(logoPath))) {
      return null;
    }

    const logo = await squarePng(logoPath, 100);
    return logo ? logo.toString('base64') : null;
  }

  private async readLogoFromTarball(pluginName: string): Promise<string | null> {
    try {
      const file = await readPackageFile(`${pluginName}@latest`, 'logo.png', MAX_REGISTRY_FILE_BYTES);
      const logo = file && (await squarePng(file, 100));
      return logo ? logo.toString('base64') : null;
    } catch {
      return null;
    }
  }

  private enrichPlugin(plugin: CameraUiPlugin, pkg: NpmSearchObject, catalog: Record<string, CatalogEntry>, verified: Record<string, VerifiedEntry>): void {
    plugin.trust = computeTrust(plugin.pluginName, verified, plugin.latestVersion);

    const catalogEntry = catalog[plugin.pluginName];
    if (catalogEntry) {
      if (catalogEntry.displayName) {
        plugin.displayName = catalogEntry.displayName;
      }
      plugin.category = catalogEntry.category;
      plugin.featured = catalogEntry.featured;
      plugin.tagline = catalogEntry.tagline;
      plugin.logo = catalogEntry.logo;
      plugin.screenshots = catalogEntry.screenshots;
      plugin.protocolLevel = catalogEntry.protocolLevel;
      plugin.protocolCompat = checkProtocolCompat(catalogEntry.protocolLevel);
    }

    if (plugin.links?.repository) {
      plugin.links.repository = normalizeRepoUrl(plugin.links.repository);
    }

    const keywords = pkg.keywords?.filter((keyword) => keyword !== 'camera-ui-plugin');
    if (keywords?.length) {
      plugin.keywords = keywords;
    }
  }

  private async autoDisableBlockedPlugin(plugin: Plugin, block: { reason: string; ref?: string }): Promise<void> {
    if (plugin.disabled) {
      return;
    }

    try {
      plugin.disabled = true;

      if (!this.configService.config.plugins.disabledPlugins.includes(plugin.pluginName)) {
        this.configService.config.plugins.disabledPlugins.push(plugin.pluginName);
        this.configService.writeConfig();
      }

      await this.pluginManager.stopPluginChild(plugin.pluginName);

      this.logger.warn(`Auto-disabled blocked plugin ${plugin.pluginName}: ${block.reason}`);
    } catch (error: any) {
      this.logger.error(`Failed to auto-disable blocked plugin ${plugin.pluginName}: ${error.message}`);
    }
  }

  private async readRegistryDoc(pluginName: string, fileName: string, version = 'latest'): Promise<string | null> {
    try {
      const file = await readPackageFile(`${pluginName}@${version}`, fileName, MAX_REGISTRY_FILE_BYTES);
      return file ? file.toString('utf8') : null;
    } catch {
      return null;
    }
  }

  private async assertInstalls({ locals }: FastifyRequest<AuthLoginRequest>, pluginname: string, version: string): Promise<void> {
    if (locals.access.can('plugins_install:write') || (await this.installer.isUpdate(pluginname, version))) return;
    locals.right = 'plugins_install:write';
    throw Object.assign(new Error('Forbidden: only the newest version of an installed plugin'), { statusCode: 403 });
  }

  private async getPluginFromNpm(plugin: CameraUiPlugin): Promise<INpmPluginState> {
    const pluginState: INpmPluginState = {
      updateAvailable: false,
      betaUpdateAvailable: false,
    };

    if (plugin.private || plugin.local) {
      return pluginState;
    }

    try {
      return await pluginUpdateState(plugin);
    } catch {
      return pluginState;
    }
  }

  private async searchNpmRegistrySingle(query: string): Promise<CameraUiPlugin | undefined> {
    try {
      const pkg = await getPackument(query, { full: true });

      if (!pkg.keywords?.includes('camera-ui-plugin')) {
        return;
      }

      const [catalog, verified, blocklist] = await Promise.all([getCatalog(), getVerified(), getBlocklist()]);

      let plugin: CameraUiPlugin;
      const installedPlugins = this.service.listPlugins();
      const isInstalled = installedPlugins.find((installedPlugin) => installedPlugin.pluginName === pkg.name);

      const latestVersion = liveDistTags(pkg).latest;
      const searchPkg: NpmSearchObject = { name: pkg.name, version: latestVersion ?? '', keywords: pkg.keywords };

      if (isInstalled) {
        plugin = isInstalled.info;
        plugin.lastUpdated = pkg.time?.modified;

        const block = getBlock(pkg.name, plugin.installedVersion, blocklist);
        if (block) {
          plugin.blocked = block;
          await this.autoDisableBlockedPlugin(isInstalled, block);
        }

        this.enrichPlugin(plugin, searchPkg, catalog, verified);
        return plugin;
      }

      if (getBlock(pkg.name, latestVersion, blocklist)) {
        return;
      }

      const manifest = latestVersion ? pkg.versions?.[latestVersion] : undefined;
      const requirement = platformRequirement(manifest ?? {});
      const packageDisplayName = (pkg as { displayName?: string }).displayName ?? (manifest as { displayName?: string } | undefined)?.displayName;

      plugin = {
        id: '0',
        pluginName: pkg.name,
        private: false,
        displayName: packageDisplayName ?? PluginManager.transformDisplaName(pkg.name),
        description: pkg.description ? pkg.description.replace(/(?:https?|ftp):\/\/[\n\S]+/g, '').trim() : pkg.name,
        isPython: false,
        isGo: false,
        isNode: true,
        publicPackage: true,
        latestVersion,
        lastUpdated: pkg.time?.modified,
        links: {
          npm: `https://www.npmjs.com/package/${pkg.name}`,
          homepage: pkg.homepage,
          repository: pkg.repository?.url,
          bugs: pkg.bugs?.url,
        },
        author: pkg.maintainers?.[0]?.name,
        license: pkg.license,
        contract: {
          role: PluginRole.SensorProvider,
          provides: [],
          consumes: [],
          interfaces: [],
          name: '',
        },
        ...requirement,
        compatible: isPlatformCompatible(requirement),
      };

      this.enrichPlugin(plugin, searchPkg, catalog, verified);

      const downloads = await getWeeklyDownloads([pkg.name]);
      if (typeof downloads[pkg.name] === 'number') {
        plugin.downloads = { weekly: downloads[pkg.name] };
      }

      return plugin;
    } catch (error: any) {
      if (error.response?.status !== 404) {
        this.logger.error('Failed to search the npm registry:', error.message);
      }
    }
  }

  private isScopedPlugin(pluginName: string): boolean {
    return pluginName.startsWith('@') && pluginName.split('/').length > 0 && pluginName.split('/')[1]?.startsWith('camera-ui-');
  }
}
