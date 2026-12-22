import { release } from 'node:os';
import { mem } from 'systeminformation';

import { collectSystemInfo } from '../utils/system-info.js';
import { installKind } from './install.js';
import { msg } from './message.js';

import type { Check, Section } from './types.js';

const GB = 1024 ** 3;
const MEMORY_WARNING_GB = 0.5;

export async function checkSystem(version: string, uptimeSeconds?: number): Promise<Section> {
  const [info, memory] = await Promise.all([collectSystemInfo(version), mem()]);
  const free = memory.available / GB;
  const memoryLow = free < MEMORY_WARNING_GB;

  const checks: Check[] = [
    { label: msg('os'), status: 'info', value: [info.os, release()] },
    { label: msg('install'), status: 'info', value: msg(`install_${installKind()}`) },
    { label: msg('cpu'), status: 'info', value: msg('cpu_value', { name: info.cpu, cores: info.cores }) },
    { label: msg('gpu'), status: 'info', value: info.gpu ?? msg('gpu_none') },
    {
      label: msg('memory'),
      status: memoryLow ? 'warning' : 'ok',
      value: msg('memory_value', { free: round(free), total: round(memory.total / GB) }),
      hint: memoryLow ? msg('memory_low') : undefined,
    },
  ];
  if (uptimeSeconds !== undefined) checks.push({ label: msg('uptime'), status: 'info', value: msg('uptime_value', { hours: round(uptimeSeconds / 3600) }) });

  return { id: 'system', checks };
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}
