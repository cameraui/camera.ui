import * as zod from 'zod';

import type { WorkerHeartbeat } from './types.js';

const strings = zod.array(zod.string()).nullish();
const entries = zod.array(zod.looseObject({})).nullish();

const heartbeatSchema = zod.looseObject({
  agentId: zod.string(),
  name: zod.string().nullish(),
  cameras: strings,
  uptime: zod.number().nullish(),
  capabilities: strings,
  version: zod.string().nullish(),
  platform: zod.looseObject({}).nullish(),
  addresses: entries,
  system: zod.looseObject({}).nullish(),
  pid: zod.number().nullish(),
  cpuLoad: zod.string().nullish(),
  memLoad: zod.string().nullish(),
  plugins: entries,
  processes: entries,
  update: zod.looseObject({}).nullish(),
  bootId: zod.string().nullish(),
  prevBootIds: strings,
  protocol: zod.number().nullish(),
  runId: zod.string().nullish(),
  appliedSeq: zod.number().nullish(),
  reportSeq: zod.number().nullish(),
  workloads: entries,
  lease: zod.looseObject({ state: zod.string() }).nullish(),
  pluginProtocol: zod.looseObject({ level: zod.number(), min: zod.number() }).nullish(),
  appVersion: zod.string().nullish(),
});

export function parseHeartbeat(agentId: string, heartbeat: unknown): WorkerHeartbeat {
  const parsed = heartbeatSchema.safeParse(heartbeat);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`Worker ${agentId} sent a heartbeat with an invalid ${issue.path.join('.') || 'body'}`);
  }
  return heartbeat as WorkerHeartbeat;
}
