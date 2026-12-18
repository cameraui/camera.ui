import { inject } from '../../container.js';
import { nvrRpcNamespace } from '../../plugins/nvr.js';

import type { ActionContext } from './types.js';

const DAY_MS = 86_400_000;
const RECORD_ROLES = ['high', 'mid', 'low'];

interface NvrRecordRpc {
  recordOnRequest(request: {
    cameraId: string;
    roles: Record<string, number>;
    lock: boolean;
    lockDurationMs: number;
    trigger: 'automation';
    triggerName: string;
  }): Promise<unknown>;
}

export async function actionRecord(ctx: ActionContext, data: Record<string, unknown>): Promise<void> {
  const cameraId = ctx.resolve(data.cameraId as string);
  const camera = ctx.getCamera(cameraId);
  const minutes = (data.minutes as Record<string, number>) ?? {};

  const roles = Object.fromEntries(RECORD_ROLES.filter((role) => minutes[role] > 0).map((role) => [role, minutes[role] * 60_000]));
  if (Object.keys(roles).length === 0) throw new Error('No quality to record');

  const namespace = nvrRpcNamespace();
  if (!namespace) throw new Error('The NVR plugin is not running');

  const rpc = inject('proxy').proxy.createProxy<NvrRecordRpc>(namespace);
  await rpc.recordOnRequest({
    cameraId,
    roles,
    lock: data.lock === true,
    lockDurationMs: (Number(data.lockDays) || 0) * DAY_MS,
    trigger: 'automation',
    triggerName: ctx.flowName,
  });

  if (!ctx.suppressVariableWrites) {
    ctx.variables.set('camera.id', cameraId);
    ctx.variables.set('camera.name', camera.name);
    ctx.variables.set('previous.success', 'true');
  }
}
