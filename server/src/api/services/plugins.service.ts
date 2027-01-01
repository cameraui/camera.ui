import { move, pathExists, readJson, readJsonSync, remove } from 'fs-extra/esm';

import { sleep, uuidv4 } from '@camera.ui/common/utils';
import { userInfo } from 'node:os';
import { join } from 'node:path';

import { inject, tryInject } from '../../container.js';
import { PluginManager } from '../../plugins/index.js';
import { pythonEnvEntries, writeInstallMarker } from '../../plugins/install-state.js';
import { extractLocalPackage, extractPackage, getFullManifest, installDependencies } from '../../utils/npm/index.js';
import { describeHost, describePlatformRequirement, isPlatformCompatible, platformRequirement } from '../../utils/platform.js';
import { getCatalog } from '../../utils/plugin-registry/index.js';
import { elidePath, getTerminalCols, InstallLogger } from '../utils/install-logger.js';
import { emitTo, INSTALL_LOG_RIGHTS } from '../websocket/audience.js';
import { CamerasService } from './cameras.service.js';
import { updatesService } from './updates.service.js';

import type { InstallArtifact } from '../../plugins/install-state.js';
import type { Plugin } from '../../plugins/plugin.js';
import type { PluginWorker } from '../../plugins/worker.js';
import type { ConfigService } from '../../services/config/index.js';
import type { LoggerService } from '../../services/logger/index.js';
import type { PackageManifest } from '../../utils/npm/registry.js';
import type { CatalogEntry } from '../../utils/plugin-registry/index.js';
import type { Database } from '../database/index.js';
import type { DBPlugin } from '../database/types.js';
import type { BackupInfo, PluginInstallInfo, PluginsProgress } from '../types/index.js';

const MANAGE_CONCURRENCY = 2;
const DEPENDENCY_SECTIONS = ['dependencies', 'optionalDependencies', 'peerDependencies'] as const;
const manageQueue: PluginsProgress[] = [];
const failedInstalls = new Map<string, PluginsProgress>();
const manageWaiters: (() => void)[] = [];
let manageRunning = 0;

interface ManageOptions {
  internal?: boolean;
  restart?: boolean;
  onLeftStopped?: () => void;
  tarball?: string;
  reinstall?: boolean;
  info?: PluginInstallInfo;
}

async function sameDependencies(previousDir: string, nextDir: string): Promise<boolean> {
  const [previous, next] = await Promise.all([readJson(join(previousDir, 'package.json')).catch(() => null), readJson(join(nextDir, 'package.json')).catch(() => null)]);
  if (!previous || !next) return false;
  return DEPENDENCY_SECTIONS.every((section) => JSON.stringify(previous[section] ?? {}) === JSON.stringify(next[section] ?? {}));
}

function acquireManageSlot(): Promise<void> {
  if (manageRunning < MANAGE_CONCURRENCY) {
    manageRunning++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    manageWaiters.push(() => {
      manageRunning++;
      resolve();
    });
  });
}

function releaseManageSlot(): void {
  manageRunning--;
  manageWaiters.shift()?.();
}

export class PluginsService {
  private dbs: Database;
  private logger: LoggerService;
  private pluginManager: PluginManager;
  private configService: ConfigService;

  constructor() {
    this.dbs = inject('dbs');
    this.logger = inject('logger');
    this.pluginManager = inject('pluginManager');
    this.configService = inject('configService');
  }

  public listPlugins(): Plugin[] {
    return Array.from(this.pluginManager.plugins).map(([, plugin]) => plugin);
  }

  public listPluginProcesses(): PluginWorker[] {
    return Array.from(this.pluginManager.plugins).map(([, plugin]) => plugin.worker);
  }

  public listPluginsIdentifier(): string[] {
    return Array.from(this.pluginManager.pluginIdentifiers);
  }

  public getPluginByName(pluginName: string): Plugin | undefined {
    const installedPlugins = this.listPlugins();
    const plugin = installedPlugins.find((plugin) => plugin.pluginName === pluginName);
    return plugin;
  }

  public getPluginById(id: string): Plugin | undefined {
    const installedPlugins = this.listPlugins();
    const plugin = installedPlugins.find((plugin) => plugin.id === id);
    return plugin;
  }

  public getPluginProcessByName(pluginName: string): PluginWorker | undefined {
    const installedPluginsProcesses = this.listPluginProcesses();
    const plugin = installedPluginsProcesses.find((pluginProcess) => pluginProcess.plugin.pluginName === pluginName);
    return plugin;
  }

  public getPluginProcessById(id: string): PluginWorker | undefined {
    const installedPluginsProcesses = this.listPluginProcesses();
    const plugin = installedPluginsProcesses.find((pluginProcess) => pluginProcess.plugin.id === id);
    return plugin;
  }

  public listPluginDb(): DBPlugin[] {
    return [...this.dbs.pluginsDB.getRange()].map(({ value }) => value);
  }

  public getPluginDbByName(pluginName: string): DBPlugin | undefined {
    for (const { value } of this.dbs.pluginsDB.getRange()) {
      if (value.pluginName === pluginName) return value;
    }
    return undefined;
  }

  public getPluginDbById(id: string): DBPlugin | undefined {
    return this.dbs.pluginsDB.get(id);
  }

  public async insertPluginDb(pluginName: string, oldId?: string): Promise<DBPlugin> {
    const existing = this.getPluginDbByName(pluginName);
    if (existing) return existing;

    const pluginData: DBPlugin = {
      _id: oldId ?? this.formerPluginId(pluginName) ?? uuidv4(),
      pluginName,
    };

    await this.dbs.pluginsDB.put(pluginData._id, pluginData);
    return pluginData;
  }

  public async setWorkerAgentId(pluginName: string, agentId: string | undefined, workerOnly?: boolean): Promise<void> {
    const plugin = this.getPluginDbByName(pluginName);
    if (!plugin) {
      throw new Error(`Plugin ${pluginName} not found`);
    }

    await this.dbs.commit(this.dbs.pluginsDB, plugin._id, (current) =>
      current ? { ...current, workerAgentId: agentId, workerOnly: agentId && (workerOnly ?? current.workerOnly) ? true : undefined } : undefined,
    );
  }

  public listByAgentId(agentId: string): DBPlugin[] {
    return this.listPluginDb().filter((plugin) => plugin.workerAgentId === agentId);
  }

  public async removePluginDbByName(pluginName: string): Promise<void> {
    const plugin = this.getPluginDbByName(pluginName);
    if (!plugin) return;

    const camerasService = new CamerasService();
    await camerasService.removeByPluginName(pluginName);

    await this.dbs.pluginsDB.remove(plugin._id);
  }

  public async removePluginDbById(id: string): Promise<void> {
    if (!this.getPluginDbById(id)) return;

    const camerasService = new CamerasService();
    await camerasService.removeByPluginId(id);

    await this.dbs.pluginsDB.remove(id);
  }

  public async removeAllPluginsDb(): Promise<void> {
    const plugins = this.listPluginDb();
    const camerasService = new CamerasService();

    for (const plugin of plugins) {
      await camerasService.removeByPluginName(plugin.pluginName);
    }

    await this.dbs.pluginsDB.clearAsync();
  }

  public listPendingRestorePlugins(): Set<string> {
    try {
      const info: BackupInfo = readJsonSync(this.configService.BACKUP_INFO_FILE);
      return new Set(info.plugins.map((plugin) => plugin.name));
    } catch {
      return new Set();
    }
  }

  public async removeOrphanPluginsDb(): Promise<void> {
    const identifiers = new Set(this.listPluginsIdentifier());
    const pending = this.listPendingRestorePlugins();
    const orphanedNames: string[] = [];

    for (const { value } of this.dbs.pluginsDB.getRange()) {
      if (!this.getPluginByName(value.pluginName) && !identifiers.has(value.pluginName) && !pending.has(value.pluginName)) {
        orphanedNames.push(value.pluginName);
      }
    }

    await Promise.all(orphanedNames.map((name) => this.removePluginDbByName(name)));
  }

  public async manage(pluginName: string, action: 'install' | 'update' | 'uninstall', version?: string, pluginId?: string, opts: ManageOptions = {}): Promise<string> {
    if (!opts.internal) {
      updatesService().assertManualAllowed('plugin');
    }

    const targetDir = join(this.configService.PLUGINS_INSTALL_PATH, pluginName);
    const log = this.createLogger(pluginName);

    const verb = opts.reinstall ? 'reinstall' : action;
    const title = `${verb.charAt(0).toUpperCase()}${verb.slice(1)} · ${pluginName}${action !== 'uninstall' && version ? `@${version}` : ''}`;
    log.header(title, { user: userInfo().username, target: elidePath(targetDir), ...(opts.tarball && { source: 'local build' }) });

    const existingAction = manageQueue.find((entry) => entry.pluginName === pluginName);
    if (existingAction) {
      log.error(`Cannot ${action} plugin ${pluginName} while ${existingAction.action} is ${existingAction.status}.`);
      throw new Error(`Cannot ${action} plugin ${pluginName} while ${existingAction.action} is ${existingAction.status}.`);
    }

    const info = { ...opts.info, displayName: opts.info?.displayName ?? PluginManager.transformDisplaName(pluginName) };
    const entry: PluginsProgress = { pluginName, action, version: version ?? 'latest', status: 'queued', info };
    failedInstalls.delete(pluginName);
    manageQueue.push(entry);
    this.emitManageQueue();

    const activity = { version, source: opts.internal ? 'run' : 'manual', install: action === 'install' || opts.reinstall, displayName: info.displayName } as const;
    if (action !== 'uninstall') {
      updatesService().notifyPluginManage(pluginName, 'start', activity);
    }

    try {
      const mustWait = manageRunning >= MANAGE_CONCURRENCY;
      if (mustWait) log.step('Waiting for other plugin operations');
      await acquireManageSlot();
      if (mustWait) log.done();

      entry.status = 'running';
      this.emitManageQueue();

      try {
        const result = await this.runManage(log, entry, targetDir, pluginId, opts);
        if (action !== 'uninstall') {
          updatesService().notifyPluginManage(pluginName, 'success', activity);
        }
        return result;
      } catch (error: any) {
        if (action !== 'uninstall') {
          updatesService().notifyPluginManage(pluginName, 'error', { ...activity, error: error?.message ?? String(error) });
        }
        throw error;
      } finally {
        releaseManageSlot();
      }
    } finally {
      const index = manageQueue.indexOf(entry);
      if (index !== -1) manageQueue.splice(index, 1);
      this.emitManageQueue();
    }
  }

  public async startPlugin(pluginName: string): Promise<void> {
    await this.pluginManager.startPluginChild(pluginName);
  }

  public async assertWorkerCanRun(pluginName: string, version: string): Promise<void> {
    const agentId = this.getPluginDbByName(pluginName)?.workerAgentId;
    const workerManager = tryInject('workerManager');
    if (!agentId || !workerManager) {
      return;
    }
    const manifest = await getFullManifest(`${pluginName}@${version}`).catch(() => undefined);
    const issue = workerManager.pluginApiIssue(agentId, manifest?.cameraui?.protocolLevel);
    if (issue) {
      throw Object.assign(new Error(issue), { statusCode: 409 });
    }
  }

  public installingPlugins(): PluginsProgress[] {
    return [...manageQueue, ...failedInstalls.values()];
  }

  public async installInfo(pluginName: string, manifest?: PackageManifest): Promise<PluginInstallInfo> {
    const [catalog, resolved] = await Promise.all([
      getCatalog().catch((): Record<string, CatalogEntry> => ({})),
      manifest ?? getFullManifest(`${pluginName}@latest`).catch(() => undefined),
    ]);
    const main = typeof resolved?.main === 'string' ? resolved.main : '';
    return {
      displayName: resolved?.displayName ?? PluginManager.transformDisplaName(pluginName),
      description: typeof resolved?.description === 'string' ? resolved.description : undefined,
      version: resolved?.version,
      logo: catalog[pluginName]?.logo,
      isPython: main.endsWith('.py'),
      isGo: main.endsWith('.go'),
    };
  }

  public noteFailedInstall(pluginName: string, error: string, info?: PluginInstallInfo): void {
    failedInstalls.set(pluginName, { pluginName, action: 'install', version: 'latest', status: 'failed', info, error });
    this.emitManageQueue();
  }

  public clearFailedInstalls(pluginNames: string[]): void {
    for (const name of pluginNames) failedInstalls.delete(name);
    this.emitManageQueue();
  }

  public emitManageQueue(): void {
    inject('socketService').io.of('/plugins').emit('manage-queue', this.installingPlugins());
  }

  private formerPluginId(pluginName: string): string | undefined {
    const id = new CamerasService().formerPluginId(pluginName);
    return id && !this.getPluginDbById(id) ? id : undefined;
  }

  private async runManage(log: InstallLogger, entry: PluginsProgress, targetDir: string, pluginId?: string, opts: ManageOptions = {}): Promise<string> {
    const { pluginName, action, version } = entry;

    const worker = this.getPluginProcessByName(pluginName);
    const wasRunning = worker?.isRunning() === true || worker?.isRemoteWorker === true;
    // a broken plugin does not run, or crashes and restarts
    const repairs = opts.reinstall === true && worker?.plugin.disabled === false;
    // a worker keeps running the old version until the new one is installed beside it
    const onWorker = action === 'update' && opts.restart !== false && worker?.isRemoteWorker === true && worker.isRunning();
    let installedNew = false;

    try {
      // a process stuck in STARTING holds file locks that break the backup rename on windows
      if (worker && !onWorker && (wasRunning || repairs || worker.getPID() > 0)) {
        log.step('Stopping running plugin');
        await worker.teardown();
        log.done();
      }

      switch (action) {
        case 'install':
          await this.installPlugin(log, pluginName, version, targetDir, { tarball: opts.tarball });
          installedNew = true;
          break;
        case 'update':
          installedNew = await this.updatePlugin(log, pluginName, version, targetDir, opts);
          break;
        case 'uninstall':
          await this.uninstallPlugin(log, pluginName, targetDir);

          if (pluginId) {
            const camerasService = new CamerasService();
            await camerasService.removeByPluginId(pluginId);
          }
          break;
      }
    } finally {
      if (action !== 'uninstall' && (await pathExists(targetDir))) {
        await this.getPluginByName(pluginName)
          ?.reparsePackageJson()
          .catch(() => {});

        if (onWorker) {
          if (installedNew && worker) {
            await this.switchOnWorker(log, worker, pluginName, opts.reinstall);
          }
        } else if ((wasRunning || repairs) && opts.restart !== false) {
          log.step('Starting plugin');
          await this.pluginManager.startPluginChild(pluginName);
          log.done();
        } else if (wasRunning) {
          opts.onLeftStopped?.();
        }
      }
    }

    if (installedNew) {
      log.success(`${pluginName}@${version} ${action === 'update' && !opts.reinstall ? 'updated' : 'installed'}`);
    }

    return targetDir;
  }

  private async switchOnWorker(log: InstallLogger, worker: PluginWorker, pluginName: string, reinstall?: boolean): Promise<void> {
    const plugin = this.getPluginByName(pluginName);
    const version = plugin?.info.installedVersion;
    const manager = tryInject('workerManager');
    if (!plugin || !version || !manager) {
      await worker.restart();
      return;
    }

    if (!reinstall) {
      const artifact = plugin.artifact?.version === version ? plugin.artifact : undefined;
      log.step('Installing on its worker beside the running version');
      await manager.preparePlugin(pluginName, { version, integrity: artifact?.integrity, tarball: artifact?.tarball });
      log.done();
    }

    log.step(reinstall ? 'Installing on its worker' : 'Switching to the new version on its worker');
    await worker.restart();
    const reason = await manager.waitPluginVersion(pluginName, version);
    if (reason) {
      log.error(`Its worker could not start ${pluginName}@${version}: ${reason}`);
      throw new Error(`Its worker could not start ${pluginName}@${version}: ${reason}`);
    }
    log.done();
  }

  private async installPlugin(
    log: InstallLogger,
    pluginName: string,
    version: string,
    targetDir: string,
    { update, tarball, reinstall }: { update?: boolean; tarball?: string; reinstall?: boolean },
  ): Promise<void> {
    const backupTempDir = join(this.configService.TMP_PATH, 'plugin-backups', pluginName);
    let backedUp = false;

    try {
      if (await pathExists(targetDir)) {
        log.step('Backing up existing installation');
        try {
          await move(targetDir, backupTempDir);
        } catch (error: any) {
          if (error.code !== 'EPERM' && error.code !== 'EBUSY') {
            throw error;
          }
          // windows releases file handles of a just-killed process with a delay
          await sleep(2000);
          await move(targetDir, backupTempDir).catch((retryError: any) => {
            retryError.message = `${retryError.message} (plugin files are locked, is a plugin process still running?)`;
            throw retryError;
          });
        }
        backedUp = true;
        log.done();
      }

      let artifact: InstallArtifact;
      if (tarball) {
        log.step('Extracting local build');
        await extractLocalPackage(tarball, targetDir);
        artifact = { version, local: true };
      } else {
        log.step('Downloading and extracting package');
        const manifest = await extractPackage(`${pluginName}@${version}`, targetDir);
        artifact = { version: manifest.version, integrity: manifest.dist.integrity, tarball: manifest.dist.tarball };
      }
      if (reinstall) artifact.reinstalledAt = Date.now();
      log.done();

      const pjson = await readJson(join(targetDir, 'package.json')).catch(() => null);
      const keepDependencies = !!tarball && backedUp && (await sameDependencies(backupTempDir, targetDir));
      if (pjson && !isPlatformCompatible(platformRequirement(pjson))) {
        const requirement = describePlatformRequirement(platformRequirement(pjson));
        log.step(`Skipping dependencies: plugin requires ${requirement}, this host is ${describeHost()} (worker-only plugin)`);
        log.done();
      } else if (!keepDependencies) {
        log.block('Installing dependencies');
        await installDependencies(targetDir, this.configService.config.plugins.allowBuildScripts ?? false, (chunk) => log.feed(chunk), {
          add: (proc) => this.configService.addProcess(proc),
          remove: (pid) => this.configService.removeProcessByPID(pid),
        });
        log.flush();
      }

      await this.extrackBundeledPlugin(log, targetDir);

      if (update && backedUp && !reinstall) {
        await this.keepPythonEnv(log, backupTempDir, targetDir);
      }
      if (keepDependencies) {
        await this.keepNodeModules(log, backupTempDir, targetDir);
      }
      // workers install the same build
      await writeInstallMarker(targetDir, artifact);

      log.step('Cleaning up');
      await remove(backupTempDir);
      log.done();
    } catch (error: any) {
      log.error(`${update && !reinstall ? 'Update' : 'Installation'} of ${pluginName}@${version} failed: ${error.message}`);

      if (backedUp) {
        try {
          log.step('Restoring previous version');
          await remove(targetDir);
          await move(backupTempDir, targetDir);
          log.done('restored');
        } catch (restoreError: any) {
          log.error(`Failed to restore previous version: ${restoreError.message}`);
        }
      }

      throw error;
    }
  }

  private async updatePlugin(log: InstallLogger, pluginName: string, version: string, targetDir: string, { tarball, reinstall }: ManageOptions): Promise<boolean> {
    try {
      log.step('Preparing update');

      const packageJsonPath = join(targetDir, 'package.json');
      const packageJson = await readJson(packageJsonPath);
      const currentVersion = packageJson.version;

      // a local build is redeployed under the same version while developing
      if (currentVersion === version && !tarball && !reinstall) {
        log.done('up to date');
        log.success(`${pluginName}@${version} is already up to date`);
        return false;
      }

      log.done();
    } catch (error: any) {
      log.error(`Could not read current version of ${pluginName}: ${error.message}`);
      throw error;
    }

    // outside the try, installPlugin reports its own errors and restores
    await this.installPlugin(log, pluginName, version, targetDir, { update: true, tarball, reinstall });
    return true;
  }

  private async keepPythonEnv(log: InstallLogger, backupTempDir: string, targetDir: string): Promise<void> {
    const kept = await pythonEnvEntries(backupTempDir);
    if (!kept.length) {
      return;
    }

    log.step('Keeping Python environment');

    for (const name of kept) {
      await move(join(backupTempDir, name), join(targetDir, name), { overwrite: true });
    }

    log.done();
  }

  private async keepNodeModules(log: InstallLogger, backupTempDir: string, targetDir: string): Promise<void> {
    log.step('Keeping dependencies, they did not change');
    if (await pathExists(join(backupTempDir, 'node_modules'))) {
      await move(join(backupTempDir, 'node_modules'), join(targetDir, 'node_modules'));
    }
    log.done();
  }

  private async uninstallPlugin(log: InstallLogger, pluginName: string, targetDir: string): Promise<void> {
    try {
      log.step('Removing plugin');
      await remove(targetDir);
      log.done();

      log.success(`${pluginName} uninstalled`);
    } catch (error: any) {
      log.error(`Uninstallation of ${pluginName} failed: ${error.message}`);
      throw error;
    }
  }

  private async extrackBundeledPlugin(log: InstallLogger, packageDir: string): Promise<void> {
    log.step('Checking for bundled plugin');

    const bundlePath = await PluginManager.checkBundeledPlugin(packageDir);
    if (!bundlePath) {
      log.done('none');
      return;
    }

    log.done('found');

    log.step('Extracting bundled plugin');
    await PluginManager.extrackBundeledPlugin(packageDir, bundlePath);
    log.done();
  }

  private createLogger(pluginName: string): InstallLogger {
    return new InstallLogger(
      (message) => emitTo(inject('socketService').io.of('/logs'), INSTALL_LOG_RIGHTS, `stdout/${pluginName}`, message),
      () => getTerminalCols(pluginName),
    );
  }
}
