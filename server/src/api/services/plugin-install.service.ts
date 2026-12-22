import { inject } from '../../container.js';
import { checkProtocolCompat } from '../../utils/engines.js';
import { assertNotDeprecated, getFullManifest, invalidatePackage } from '../../utils/npm/index.js';
import { getBlock, getBlocklist } from '../../utils/plugin-registry/index.js';
import { CamerasService } from './cameras.service.js';
import { PluginsService } from './plugins.service.js';

import type { PluginManager } from '../../plugins/index.js';
import type { Plugin } from '../../plugins/plugin.js';
import type { LoggerService } from '../../services/logger/index.js';
import type { SocketService } from '../websocket/index.js';
import type { ServerNamespace } from '../websocket/nsp/server.js';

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
  private pluginManager: PluginManager;
  private socketService: SocketService;
  private service = new PluginsService();

  constructor() {
    this.logger = inject('logger');
    this.pluginManager = inject('pluginManager');
    this.socketService = inject('socketService');
  }

  public async installOne(pluginname: string, pluginversion: string): Promise<Plugin> {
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

    this.logger.log(`${plugin ? 'Updating' : 'Installing'} plugin: ${pluginname}@${pluginversion}`);

    const installPath = await this.service.manage(pluginname, command, pluginversion, plugin?.id, { info: await this.service.installInfo(pluginname, manifest) });

    if (!plugin) {
      plugin = await this.loadInstalledPlugin(installPath);
    } else {
      this.logger.log(`Plugin updated: ${plugin.pluginName}.${plugin.displayName} (${pluginversion})`);
    }

    invalidatePackage(plugin.pluginName);
    await plugin.reparsePackageJson();

    return plugin;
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

  public async loadInstalledPlugin(installPath: string): Promise<Plugin> {
    const plugin = await this.pluginManager.loadPlugin(installPath);
    await new CamerasService().relinkPlugin(plugin.pluginName, plugin.id);

    this.logger.log(`Plugin installed: ${plugin.pluginName}.${plugin.displayName} (${plugin.info.installedVersion})`);

    this.pluginManager.initializeInstalledPlugin(plugin);
    this.service.emitManageQueue();
    return plugin;
  }
}
