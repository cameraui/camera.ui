import { shownWorker } from '../../../access/workers.js';
import { inject } from '../../../container.js';
import { emitShown, socketAccess } from '../audience.js';
import { onClientEvent } from '../client-events.js';

import type { Namespace, Server, Socket } from 'socket.io';
import type { WorkerManager } from '../../../workers/manager.js';
import type { WorkerInfo } from '../../../workers/types.js';
import type { SocketNsp } from '../types.js';

export class WorkersNamespace {
  public nsp: Namespace;
  public nspName: SocketNsp = '/workers';

  private workerManager: WorkerManager;

  private readonly MAX_HISTORY_POINTS = 60;

  private history: Record<string, WorkerInfo[]> = {};

  constructor(io: Server) {
    this.workerManager = inject('workerManager');

    this.nsp = io.of(this.nspName);
    this.nsp.on('connection', (socket: Socket) => {
      onClientEvent(socket, 'get-workers', (_payload: unknown, callback?: (data: WorkerInfo[]) => void) => {
        callback?.(this.workerManager.getWorkers().map((worker) => shownWorker(worker, socketAccess(socket))));
      });
      onClientEvent(socket, 'get-worker-history', (_payload: unknown, callback?: (data: Record<string, WorkerInfo[]>) => void) => {
        const access = socketAccess(socket);
        const history = Object.entries(this.history).map(([agentId, points]) => [agentId, points.map((point) => shownWorker(point, access))]);
        callback?.(Object.fromEntries(history));
      });
    });
  }

  public handleWorkerUpdate(worker: WorkerInfo): void {
    emitShown(this.nsp, 'worker-update', worker, shownWorker);
    if (!this.history[worker.agentId]) {
      this.history[worker.agentId] = [];
    }
    this.history[worker.agentId].push({ ...worker });
    this.history[worker.agentId] = this.history[worker.agentId].slice(-this.MAX_HISTORY_POINTS);
  }

  public handleWorkerRemoved(agentId: string): void {
    delete this.history[agentId];
  }
}
