import { inject } from '../../container.js';
import { isOutdatedNvr, NVR_PLUGIN_NAMES } from '../../plugins/nvrNames.js';
import { checkProtocolCompat } from '../../utils/engines.js';
import { assertNotDeprecated, getFullManifest, invalidatePackage } from '../../utils/npm/index.js';
import { getBlock, getBlocklist } from '../../utils/plugin-registry/index.js';
import { isOffered, pluginUpdateState } from '../utils/update-state.js';
import { CamerasService } from './cameras.service.js';
import { PluginsService } from './plugins.service.js';
import { updatesService } from './updates.service.js';

import type { PluginManager } from '../../plugins/index.js';
import type { Plugin } from '../../plugins/plugin.js';
import type { ConfigService } from '../../services/config/index.js';
import type { LoggerService } from '../../services/logger/index.js';
import type { SocketService } from '../websocket/index.js';
import type { ServerNamespace } from '../websocket/nsp/server.js';

const NVR_RETRY_MS = 24 * 60 * 60 * 1000; // an attempt interrupts the recording

let triedNvrAt = -Infinity;

export function assertProtocolCompat(protocolLevel: unknown): void {
  const protocolCompat = checkProtocolCompat(protocolLevel);
  if (protocolCompat === 'serverTooOld') {
    throw Object.assign(new Error('This plugin version needs a newer camera.ui. Update camera.ui first.'), { statusCode: 409 });
  }
  if (protocolCompat === 'pluginTooOld') {
    throw Object.assign(new Error('This plugin version was built for an older camera.ui and cannot run anymore. Pick a newer version.'), { statusCode: 409 });
  }
}

export class PluginInstallService {
  private logger: LoggerService;
  private configService: ConfigService;
  private pluginManager: PluginManager;
  private socketService: SocketService;
  private service = new PluginsService();

  constructor() {
    this.logger = inject('logger');
    this.configService = inject('configService');
    this.pluginManager = inject('pluginManager');
    this.socketService = inject('socketService');
  }

  public async installOne(pluginname: string, pluginversion: string, reinstall?: boolean): Promise<Plugin> {
    const blocklist = await getBlocklist();
    const block = getBlock(pluginname, pluginversion, blocklist);
    if (block) {
      throw Object.assign(new Error(`Plugin is blocked: ${block.reason}`), { statusCode: 403 });
    }

    const manifest = await getFullManifest(`${pluginname}@${pluginversion}`).catch(() => undefined);
    if (manifest) assertNotDeprecated(manifest);
    assertProtocolCompat(manifest?.cameraui?.protocolLevel);
    await this.service.assertWorkerCanRun(pluginname, pluginversion);

    let plugin = this.pluginManager.plugins.get(pluginname);

    const command = plugin ? 'update' : 'install';

    this.logger.log(`${plugin && !reinstall ? 'Updating' : 'Installing'} plugin: ${pluginname}@${pluginversion}`);

    const info = await this.service.installInfo(pluginname, manifest);
    const installPath = await this.service.manage(pluginname, command, pluginversion, plugin?.id, { info, reinstall });

    if (!plugin) {
      plugin = await this.loadInstalledPlugin(installPath);
    } else {
      this.logger.log(`Plugin ${reinstall ? 'reinstalled' : 'updated'}: ${plugin.pluginName}.${plugin.displayName} (${pluginversion})`);
    }

    invalidatePackage(plugin.pluginName);
    await plugin.reparsePackageJson();

    return plugin;
  }

  public async isUpdate(pluginname: string, version: string): Promise<boolean> {
    const plugin = this.service.getPluginByName(pluginname);
    if (!plugin || plugin.info.local || plugin.info.private) return false;
    return isOffered(await pluginUpdateState(plugin.info), version);
  }

  public async installInBackground(pluginNames: string[]): Promise<void> {
    const missing = pluginNames.filter((name) => !this.service.getPluginByName(name));

    await Promise.all(
      missing.map(async (name) => {
        try {
          await this.installOne(name, 'latest');
        } catch (error: any) {
          this.logger.error(`Failed to install plugin ${name}:`, error);
          this.service.noteFailedInstall(name, error.message, await this.service.installInfo(name));
        }
      }),
    );

    await (this.socketService.namespaces.get('/server') as ServerNamespace).checkPlugins();
  }

  public async updateOutdatedNvr(): Promise<void> {
    const plugin = NVR_PLUGIN_NAMES.map((name) => this.service.getPluginByName(name)).find((entry) => entry !== undefined);
    const installed = plugin?.info.installedVersion;
    if (!plugin || plugin.info.local || !isOutdatedNvr(installed) || updatesService().isRunActive()) return;
    if (Date.now() - triedNvrAt < NVR_RETRY_MS) return;

    try {
      const { latestVersion } = await pluginUpdateState(plugin.info);
      if (!latestVersion || isOutdatedNvr(latestVersion)) return;

      triedNvrAt = Date.now();
      await this.installOne(plugin.pluginName, latestVersion);
    } catch (error: any) {
      this.logger.warn(`${plugin.displayName} ${installed} is too old for this version of camera.ui and could not be updated: ${error.message}`);
    }
  }

  public async loadInstalledPlugin(installPath: string): Promise<Plugin> {
    const plugin = await this.pluginManager.loadPlugin(installPath);
    await new CamerasService().relinkPlugin(plugin.pluginName, plugin.id);

    this.logger.log(`Plugin installed: ${plugin.pluginName}.${plugin.displayName} (${plugin.info.installedVersion})`);

    this.pluginManager.initializeInstalledPlugin(plugin);
    this.service.emitManageQueue();
    return plugin;
  }
}
