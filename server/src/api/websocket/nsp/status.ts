import { inject } from '../../../container.js';
import { RUNTIME_STATUS } from '../../../services/config/types.js';
import { CORE_STATUS_RIGHTS, hasOneOf, PLUGIN_STATUS_RIGHTS, socketAccess } from '../audience.js';
import { onClientEvent } from '../client-events.js';

import type { Namespace, Server, Socket } from 'socket.io';
import type { CameraUiAPI } from '../../../api.js';
import type { Go2Rtc } from '../../../go2rtc/index.js';
import type { PluginManager } from '../../../plugins/index.js';
import type { NATS } from '../../../rpc/server.js';
import type { ConfigService } from '../../../services/config/index.js';
import type { ServerRuntime, SocketNsp, WorkerRuntime } from '../types.js';

export class StatusNamespace {
  public nsp: Namespace;
  public nspName: SocketNsp = '/status';

  private api: CameraUiAPI;
  private configService: ConfigService;
  private pluginManager: PluginManager;
  private go2rtc: Go2Rtc;
  private natsServer: NATS;

  constructor(io: Server) {
    this.api = inject('api');
    this.configService = inject('configService');
    this.pluginManager = inject('pluginManager');
    this.go2rtc = inject('go2rtc');
    this.natsServer = inject('natsServer');

    this.nsp = io.of(this.nspName);
    this.nsp.on('connection', (socket: Socket) => {
      onClientEvent(socket, 'get-process-status', (_payload: unknown, callback?: (data: ServerRuntime) => void) => this.watchStats(socket, callback));
      onClientEvent(socket, 'get-plugin-process-status', (_payload: unknown, callback?: (data: WorkerRuntime) => void) => this.watchPluginStats(socket, callback));
      onClientEvent(socket, 'get-frameworker-process-status', (_payload: unknown, callback?: (data: WorkerRuntime) => void) =>
        this.watchFrameWorkerStats(socket, callback),
      );
    });
  }

  private watchStats(socket: Socket, callback?: (data: ServerRuntime) => void): void {
    if (!hasOneOf(socketAccess(socket), CORE_STATUS_RIGHTS)) return;

    const runtimeStatus: ServerRuntime = {
      'camera.ui': { name: 'camera.ui', status: RUNTIME_STATUS.STARTED },
      go2rtc: { name: 'go2rtc', status: this.go2rtc.status },
      nats: { name: 'nats', status: this.natsServer.status },
    };

    socket.emit('process-status', runtimeStatus);

    callback?.(runtimeStatus);
  }

  private watchPluginStats(socket: Socket, callback?: (data: WorkerRuntime) => void): void {
    if (!hasOneOf(socketAccess(socket), PLUGIN_STATUS_RIGHTS)) return;

    const pluginWorkers: WorkerRuntime = {};

    Array.from(this.pluginManager.plugins).map(([pluginName, plugin]) => {
      pluginWorkers[pluginName] = { name: pluginName, status: plugin.worker.status, placement: plugin.worker.placementInfo };
    });

    socket.emit('plugin-process-status', pluginWorkers);

    callback?.(pluginWorkers);
  }

  private watchFrameWorkerStats(socket: Socket, callback?: (data: WorkerRuntime) => void): void {
    const access = socketAccess(socket);
    const frameWorkers: WorkerRuntime = {};

    const cameraControllers = this.api.getCameras().filter((controller) => access.sees(controller.id));
    cameraControllers.forEach((cameraController) => {
      const frameWorker = cameraController.frameWorker;
      frameWorkers[frameWorker.name] = { name: frameWorker.name, status: frameWorker.status, placement: frameWorker.placementInfo };
    });

    socket.emit('frameworker-process-status', frameWorkers);

    callback?.(frameWorkers);
  }
}
