import { parseWorkloadKey, WorkerCapability } from '../workers/types.js';

import type { WorkerInfo } from '../workers/types.js';
import type { Access } from './access.js';

export function shownWorker(worker: WorkerInfo, access: Access): WorkerInfo {
  if (access.full) return worker;

  const shows = (workload?: { capability: WorkerCapability; id: string }) => workload?.capability === WorkerCapability.PluginHost || access.sees(workload?.id ?? '');
  const cameras = (ids: string[]) => ids.filter((id) => access.sees(id));
  return {
    ...worker,
    cameras: cameras(worker.cameras),
    workloads: worker.workloads?.filter(({ key }) => shows(parseWorkloadKey(key))),
    processes: worker.processes?.filter(shows),
    health: worker.health && { ...worker.health, cameras: cameras(worker.health.cameras) },
  };
}
