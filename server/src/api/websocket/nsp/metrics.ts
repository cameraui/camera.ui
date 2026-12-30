import { cpus, loadavg, platform } from 'node:os';
import { currentLoad, mem, processes } from 'systeminformation';

import { inject } from '../../../container.js';
import { StreamRates } from '../../../go2rtc/stream-rates.js';
import { createSourceName } from '../../../utils/camera.js';
import { WorkerCapability } from '../../../workers/types.js';
import { emitShown, socketAccess } from '../audience.js';
import { onClientEvent } from '../client-events.js';
import { deriveWorkerPerf } from './worker-perf.js';

import type { Namespace, Server, Socket } from 'socket.io';
import type { ProcessesProcessData } from 'systeminformation/common/types';
import type { Access } from '../../../access/access.js';
import type { CameraUiAPI } from '../../../api.js';
import type { Go2Rtc } from '../../../go2rtc/index.js';
import type { Go2RtcState, Go2RtcStreamStats } from '../../../go2rtc/state.js';
import type { PluginManager } from '../../../plugins/index.js';
import type { NATS } from '../../../rpc/server.js';
import type { WorkerManager } from '../../../workers/manager.js';
import type { AllProcesses, ProcessInfo, ProcessType, ServerProcesses, SocketNsp, StreamStatsRow, WorkerPerfStats, WorkerProcesses } from '../types.js';

interface MetricsSample {
  system: ProcessInfo;
  processes: AllProcesses;
}

export class MetricsNamespace {
  public nsp: Namespace;
  public nspName: SocketNsp = '/metrics';

  private readonly HISTORY_INTERVAL = 60000;
  private readonly REALTIME_INTERVAL = 5000;
  private readonly STALE_AFTER = 10000;
  private readonly MAX_HISTORY_POINTS = 30;

  private api: CameraUiAPI;
  private pluginManager: PluginManager;
  private go2rtc: Go2Rtc;
  private go2rtcState: Go2RtcState;
  private streamRates = new StreamRates();
  private streamStats: StreamStatsRow[] = [];
  private natsServer: NATS;
  private workerManager: WorkerManager;

  private history = {
    system: [] as ProcessInfo[],
    processes: {
      'camera.ui': [] as ProcessInfo[],
      go2rtc: [] as ProcessInfo[],
      nats: [] as ProcessInfo[],
    },
    plugins: {} as WorkerProcesses,
    frameWorkers: {} as WorkerProcesses,
  };

  private realtimeData: { system: ProcessInfo | null; processes: AllProcesses | null } = {
    system: null,
    processes: null,
  };

  private workerPerf: Record<string, WorkerPerfStats> = {};
  private collectedAt = 0;
  private collecting?: Promise<MetricsSample>;

  constructor(io: Server) {
    this.api = inject('api');
    this.pluginManager = inject('pluginManager');
    this.go2rtc = inject('go2rtc');
    this.go2rtcState = inject('go2rtcState');
    this.natsServer = inject('natsServer');
    this.workerManager = inject('workerManager');

    if (platform() === 'freebsd') {
      // eslint-disable-next-line @typescript-eslint/unbound-method
      this.getSystemLoad = this.getSystemLoadAlt;
    }

    this.nsp = io.of(this.nspName);
    this.nsp.on('connection', (socket: Socket) => {
      onClientEvent(socket, 'get-system-info', this.handleGetSystemInfo.bind(this));
      onClientEvent(socket, 'get-server-process-info', this.handleGetServerProcessInfo.bind(this));
      onClientEvent(socket, 'get-plugins-process-info', this.handleGetPluginsProcessInfo.bind(this));
      onClientEvent(socket, 'get-frameworker-process-info', (_payload: unknown, callback?: (data: WorkerProcesses) => void) => {
        callback?.(this.visibleWorkers(this.history.frameWorkers, socketAccess(socket)));
      });

      socket.emit('stream-stats-realtime', visibleStreams(this.streamStats, socketAccess(socket)));
      this.sendRealtime(socket).catch(() => {});
    });

    this.go2rtcState.on('stats', (stats) => this.updateStreamStats(stats));

    this.setupIntervals();
  }

  public async snapshot(access: Access): Promise<{ system: ProcessInfo | null; processes: AllProcesses | null }> {
    const { system, processes } = await this.current();
    return { system, processes: processes && this.visibleProcesses(processes, access) };
  }

  private setupIntervals(): void {
    setInterval(async () => {
      try {
        const { processes, system } = await this.current();

        this.updateHistory(processes, system);
        this.emitHistoryUpdates(processes, system);
      } catch {
        // skip this sample, the next tick retries
      }
    }, this.HISTORY_INTERVAL);

    setInterval(async () => {
      if (!this.hasConnectedClients()) {
        return;
      }

      try {
        const { processes, system } = await this.collect();

        if (this.shouldUpdateHistory()) {
          this.updateHistory(processes, system);
        }

        this.emitRealtimeUpdates(processes, system);
      } catch {
        // skip this sample, the next tick retries
      }
    }, this.REALTIME_INTERVAL);

    this.collectInitialData().catch(() => {});
  }

  private async sendRealtime(socket: Socket): Promise<void> {
    const { processes, system } = await this.current();
    socket.emit('system-infos-realtime', system);
    socket.emit('process-infos-realtime', this.visibleProcesses(processes, socketAccess(socket)));
  }

  private async current(): Promise<MetricsSample> {
    const { processes, system } = this.realtimeData;
    if (processes && system && Date.now() - this.collectedAt <= this.STALE_AFTER) {
      return { processes, system };
    }
    return this.collect();
  }

  private collect(): Promise<MetricsSample> {
    this.collecting ??= this.runCollect().finally(() => {
      this.collecting = undefined;
    });
    return this.collecting;
  }

  private async runCollect(): Promise<MetricsSample> {
    await this.refreshWorkerPerf();
    const [processes, system] = await Promise.all([this.collectProcessData(), this.getSystemLoad()]);

    this.realtimeData = { system, processes };
    this.collectedAt = Date.now();
    return { processes, system };
  }

  private async refreshWorkerPerf(): Promise<void> {
    const controllers = this.api.getCameras();
    const next: Record<string, WorkerPerfStats> = {};

    await Promise.all(
      controllers.map(async (controller) => {
        const snapshot = await controller.frameWorker.getPerfSnapshot();
        if (snapshot && snapshot.uptimeMs > 0) {
          const cameraHost = controller.frameWorker.isRemoteWorker ? this.workerManager.getAssignment(controller.id) : undefined;
          next[controller.frameWorker.name] = deriveWorkerPerf(
            snapshot,
            (pluginId) => this.pluginName(pluginId),
            (pluginId) => this.pluginHost(pluginId) !== cameraHost,
          );
        }
      }),
    );

    this.workerPerf = next;
  }

  private pluginHost(pluginId: string): string | undefined {
    for (const plugin of this.pluginManager.plugins.values()) {
      if (plugin.id === pluginId) return plugin.worker.isRemoteWorker ? this.workerManager.getPluginAssignment(plugin.pluginName) : undefined;
    }
    return undefined;
  }

  private pluginName(pluginId?: string): string | undefined {
    if (!pluginId) return undefined;
    for (const plugin of this.pluginManager.plugins.values()) {
      if (plugin.id === pluginId) return plugin.displayName ?? plugin.pluginName;
    }
    return pluginId;
  }

  private async collectInitialData(): Promise<void> {
    const { processes, system } = await this.collect();
    this.updateHistory(processes, system);
  }

  private async collectProcessData(): Promise<AllProcesses> {
    const allProcesses = await processes();
    const currentTime = Date.now();
    const processList = allProcesses.list;

    const createProcessInfo = (process: ProcessesProcessData, name: string, type: ProcessType): ProcessInfo => ({
      name,
      type,
      pid: process.pid,
      cpuLoad: (process.cpu || 0.1).toFixed(2),
      memLoad: (process.mem || 0.1).toFixed(2),
      timestamp: currentTime,
    });

    const serverProcess = processList.find((p) => p.pid === process.pid);
    const go2rtcProcess = processList.find((p) => p.pid === this.go2rtc.getPID());
    const natsProcess = processList.find((p) => p.pid === this.natsServer.getPID());

    const plugins = Array.from(this.pluginManager.plugins);
    const pluginProcesses = Object.fromEntries(
      plugins
        .map(([name, plugin]) => {
          if (plugin.worker.isRemoteWorker) {
            const remote = this.remoteProcessInfo(WorkerCapability.PluginHost, name, name, 'plugin', currentTime);
            return remote ? [name, remote] : undefined;
          }

          const proc = processList.find((p) => p.pid === plugin.worker.getPID());
          return proc ? [name, createProcessInfo(proc, name, 'plugin')] : undefined;
        })
        .filter((entry): entry is [string, ProcessInfo] => entry !== undefined),
    );

    const cameraControllers = this.api.getCameras();
    const frameWorkerProcesses = Object.fromEntries(
      cameraControllers
        .map((controller) => {
          const frameWorker = controller.frameWorker;
          const name = frameWorker.name;
          let info: ProcessInfo | undefined;

          if (frameWorker.isRemoteWorker) {
            info = this.remoteProcessInfo(WorkerCapability.FrameDecoding, controller.id, name, 'frameworker', currentTime);
          } else {
            const proc = processList.find((p) => p.pid === frameWorker.getPID());
            info = proc ? createProcessInfo(proc, name, 'frameworker') : undefined;
          }

          if (!info) return null;
          if (this.workerPerf[name]) info.perf = this.workerPerf[name];
          return [name, info];
        })
        .filter((entry): entry is [string, ProcessInfo] => entry !== null),
    );

    return {
      'camera.ui': serverProcess ? createProcessInfo(serverProcess, 'camera.ui', 'core') : this.defaultProcessInfo('camera.ui', 'core'),
      go2rtc: go2rtcProcess ? createProcessInfo(go2rtcProcess, 'go2rtc', 'core') : this.defaultProcessInfo('go2rtc', 'core'),
      nats: natsProcess ? createProcessInfo(natsProcess, 'nats', 'core') : this.defaultProcessInfo('nats', 'core'),
      plugins: pluginProcesses,
      workers: frameWorkerProcesses,
    };
  }

  private remoteProcessInfo(capability: WorkerCapability, id: string, name: string, type: ProcessType, timestamp: number): ProcessInfo | undefined {
    const remote = this.workerManager.getRemoteProcess(capability, id);
    if (!remote) return undefined;

    return {
      name,
      type,
      worker: remote.worker,
      pid: remote.sample?.pid ?? -1,
      cpuLoad: remote.sample?.cpuLoad ?? '0.00',
      memLoad: remote.sample?.memLoad ?? '0.00',
      timestamp,
    };
  }

  private async getSystemLoad(): Promise<ProcessInfo> {
    const load = (await currentLoad()).currentLoad;
    const memory = await mem();
    const memoryFreePercent = ((memory.total - memory.available) / memory.total) * 100;

    return {
      name: 'system',
      type: 'system',
      cpuLoad: load.toFixed(2),
      memLoad: memoryFreePercent.toFixed(2),
      timestamp: Date.now(),
    };
  }

  private async getSystemLoadAlt(): Promise<ProcessInfo> {
    const load = (loadavg()[0] * 100) / cpus().length;
    const memory = await mem();
    const memoryFreePercent = ((memory.total - memory.available) / memory.total) * 100;

    return {
      name: 'system',
      type: 'system',
      cpuLoad: load.toFixed(2),
      memLoad: memoryFreePercent.toFixed(2),
      timestamp: Date.now(),
    };
  }

  private updateHistory(processData: AllProcesses, systemData: ProcessInfo): void {
    this.history.system.push(systemData);
    this.history.system = this.history.system.slice(-this.MAX_HISTORY_POINTS);

    if (processData['camera.ui']) {
      this.history.processes['camera.ui'].push(processData['camera.ui']);
      this.history.processes['camera.ui'] = this.history.processes['camera.ui'].slice(-this.MAX_HISTORY_POINTS);
    }
    if (processData.go2rtc) {
      this.history.processes.go2rtc.push(processData.go2rtc);
      this.history.processes.go2rtc = this.history.processes.go2rtc.slice(-this.MAX_HISTORY_POINTS);
    }
    if (processData.nats) {
      this.history.processes.nats.push(processData.nats);
      this.history.processes.nats = this.history.processes.nats.slice(-this.MAX_HISTORY_POINTS);
    }

    Object.entries(processData.plugins || {}).forEach(([name, info]) => {
      if (!this.history.plugins[name]) {
        this.history.plugins[name] = [];
      }
      this.history.plugins[name].push(info);
      this.history.plugins[name] = this.history.plugins[name].slice(-this.MAX_HISTORY_POINTS);
    });

    Object.entries(processData.workers || {}).forEach(([name, info]) => {
      if (!this.history.frameWorkers[name]) {
        this.history.frameWorkers[name] = [];
      }
      const points = this.history.frameWorkers[name];
      const newest = points.at(-1);
      if (newest?.perf) {
        const { perf: _perf, ...lean } = newest;
        points[points.length - 1] = lean;
      }
      points.push(info);
      this.history.frameWorkers[name] = points.slice(-this.MAX_HISTORY_POINTS);
    });

    this.cleanupOrphanedEntries(processData);
  }

  private cleanupOrphanedEntries(currentData: AllProcesses): void {
    Object.keys(this.history.plugins).forEach((name) => {
      if (!currentData.plugins?.[name]) {
        delete this.history.plugins[name];
      }
    });

    Object.keys(this.history.frameWorkers).forEach((name) => {
      if (!currentData.workers?.[name]) {
        delete this.history.frameWorkers[name];
      }
    });
  }

  private emitHistoryUpdates(processData: AllProcesses, systemData: ProcessInfo): void {
    if (!this.hasConnectedClients()) {
      return;
    }

    emitShown(this.nsp, 'process-infos', processData, (processes, access) => this.visibleProcesses(processes, access));
    this.nsp.emit('system-infos', systemData);
  }

  private emitRealtimeUpdates(processData: AllProcesses, systemData: ProcessInfo): void {
    if (!this.hasConnectedClients()) {
      return;
    }

    emitShown(this.nsp, 'process-infos-realtime', processData, (processes, access) => this.visibleProcesses(processes, access));
    this.nsp.emit('system-infos-realtime', systemData);
  }

  private async handleGetSystemInfo(_payload: any, callback?: (data: ProcessInfo[]) => void): Promise<ProcessInfo[]> {
    callback?.(this.history.system);
    return this.history.system;
  }

  private async handleGetServerProcessInfo(_payload: any, callback?: (data: ServerProcesses) => void): Promise<ServerProcesses> {
    const data: ServerProcesses = {
      'camera.ui': this.history.processes['camera.ui'],
      go2rtc: this.history.processes.go2rtc,
      nats: this.history.processes.nats,
    };
    callback?.(data);
    return data;
  }

  private async handleGetPluginsProcessInfo(_payload: any, callback?: (data: WorkerProcesses) => void): Promise<WorkerProcesses> {
    callback?.(this.history.plugins);
    return this.history.plugins;
  }

  private visibleProcesses(processes: AllProcesses, access: Access): AllProcesses {
    return { ...processes, workers: this.visibleWorkers(processes.workers, access) };
  }

  private visibleWorkers<T>(workers: Record<string, T>, access: Access): Record<string, T> {
    if (access.full) return workers;
    const names = new Set(
      this.api
        .getCameras()
        .filter((controller) => access.sees(controller.id))
        .map((controller) => controller.frameWorker.name),
    );
    return Object.fromEntries(Object.entries(workers).filter(([name]) => names.has(name)));
  }

  private updateStreamStats(stats: Record<string, Go2RtcStreamStats>): void {
    const rates = this.streamRates.update(stats, (name) => this.go2rtcState.get(name));
    const rows: StreamStatsRow[] = [];

    for (const camera of this.api.getCameras()) {
      for (const source of camera.sources) {
        if (source.role === 'snapshot') continue;

        const streamName = createSourceName(camera.name, source.name);
        const rate = rates.get(streamName);
        rows.push({
          cameraId: camera.id,
          cameraName: camera.name,
          sourceName: source.name,
          connections: this.go2rtcState.get(streamName)?.consumers.length ?? 0,
          bitrateIn: rate?.bitrateIn ?? 0,
          bitrateOut: rate?.bitrateOut ?? 0,
          drops: rate?.drops ?? 0,
        });
      }
    }

    this.streamStats = rows;

    if (this.hasConnectedClients()) {
      emitShown(this.nsp, 'stream-stats-realtime', rows, visibleStreams);
    }
  }

  private hasConnectedClients(): boolean {
    return this.nsp.sockets.size > 0;
  }

  private defaultProcessInfo(name: string, type: ProcessType): ProcessInfo {
    return {
      name,
      type,
      pid: -1,
      cpuLoad: '0.00',
      memLoad: '0.00',
      timestamp: 0,
    };
  }

  private shouldUpdateHistory(): boolean {
    return (
      (Object.keys(this.history.plugins).length === 0 && this.pluginManager.plugins.size > 0) ||
      (Object.keys(this.history.frameWorkers).length === 0 && this.api.getCameras().length > 0)
    );
  }
}

function visibleStreams(rows: StreamStatsRow[], access: Access): StreamStatsRow[] {
  return rows.filter((row) => access.sees(row.cameraId));
}
