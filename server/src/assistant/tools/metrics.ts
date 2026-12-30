import { toolDefinition } from '@tanstack/ai';
import * as zod from 'zod';

import { inject } from '../../container.js';
import { toolError } from './shared.js';

import type { MetricsNamespace } from '../../api/websocket/nsp/metrics.js';
import type { ProcessInfo } from '../../api/websocket/types.js';
import type { CoreTool, CoreToolMetadata, ToolContext } from './shared.js';

function compact(info: ProcessInfo | undefined | null) {
  if (!info) return undefined;
  return { cpu: info.cpuLoad, memory: info.memLoad, worker: info.worker, perf: info.perf };
}

const getMetrics = toolDefinition({
  name: 'get_metrics',
  lazy: true,
  description: 'Current load: CPU and memory of host, server, streaming engine, plugins and workers, plus inference timings. How busy is it, is something slow.',
  inputSchema: zod.object({}),
  metadata: { right: 'metrics:read' } satisfies CoreToolMetadata,
}).server<ToolContext['context']>(async (_input, ctx) => {
  const metrics = inject('socketService').namespaces.get('/metrics') as MetricsNamespace | undefined;
  const snapshot = await metrics?.snapshot(ctx.context.access);
  if (!snapshot?.processes) return toolError('Metrics are not collected yet, ask again in a few seconds.');

  const { processes, system } = snapshot;
  const named = (group: Record<string, ProcessInfo> | undefined) => Object.fromEntries(Object.entries(group ?? {}).map(([name, info]) => [name, compact(info)]));

  return {
    system: compact(system),
    server: compact(processes['camera.ui']),
    streamingEngine: compact(processes.go2rtc),
    messaging: compact(processes.nats),
    plugins: named(processes.plugins),
    workers: named(processes.workers),
    collectedAt: system?.timestamp ? new Date(system.timestamp).toISOString() : undefined,
  };
});

export const metricsTools: CoreTool[] = [getMetrics];
