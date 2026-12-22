import { existsSync, readFileSync } from 'node:fs';

import { hostDevices } from './devices.js';
import { installKind } from './install.js';
import { msg } from './message.js';

import type { Check, Section } from './types.js';

const GB = 1024 ** 3;
const CGROUP_PATH = '/sys/fs/cgroup';
const NET_PATH = '/sys/class/net';
const AVAHI_SOCKET = '/var/run/avahi-daemon/socket';

export function checkContainer(dataPath: string): Section | undefined {
  const install = installKind();
  if (install !== 'docker' && install !== 'proxmox' && install !== 'ha') return undefined;

  const checks = [memoryCheck()];
  if (install !== 'ha') checks.unshift(imageCheck(), networkCheck(), avahiCheck(), dataCheck(dataPath));
  return { id: 'container', checks };
}

function imageCheck(): Check {
  const variant = process.env.FLAVOR ?? '?';
  const cards = hostDevices().flatMap((device) => (device.gpu && device.driver ? [device.gpu] : []));
  const fits = !cards.length || cards.some((card) => variant.startsWith(card));
  return {
    label: msg('image_variant'),
    status: fits ? 'ok' : 'warning',
    value: variant,
    hint: fits ? undefined : msg('image_variant_hint', { variant: cards.at(-1)! }),
  };
}

function networkCheck(): Check {
  const own = !existsSync(`${NET_PATH}/docker0`) && existsSync(`${NET_PATH}/eth0`) && read(`${NET_PATH}/eth0/ifindex`) !== read(`${NET_PATH}/eth0/iflink`);
  return { label: msg('network_mode'), status: 'info', value: msg(own ? 'network_own' : 'network_host'), hint: own ? msg('network_own_hint') : undefined };
}

function avahiCheck(): Check {
  const label = msg('avahi');
  if (existsSync(AVAHI_SOCKET)) return { label, status: 'ok', value: msg('avahi_running') };
  if (process.env.CAMERAUI_DOCKER_AVAHI !== 'true') return { label, status: 'info', value: msg('avahi_off') };
  return { label, status: 'warning', value: msg('avahi_missing'), hint: msg('avahi_missing_hint') };
}

function dataCheck(dataPath: string): Check {
  const mounted = read('/proc/self/mountinfo')
    .split('\n')
    .map((line) => line.split(' ')[4])
    .some((mount) => mount && mount !== '/' && `${dataPath}/`.startsWith(`${mount}/`));
  return {
    label: msg('data_volume'),
    status: mounted ? 'ok' : 'warning',
    value: msg(mounted ? 'data_mounted' : 'data_not_mounted'),
    hint: mounted ? undefined : msg('data_not_mounted_hint'),
  };
}

function memoryCheck(): Check {
  const limit = Number(read(`${CGROUP_PATH}/memory.max`));
  const kills = Number(/^oom_kill (\d+)/m.exec(read(`${CGROUP_PATH}/memory.events`))?.[1] ?? 0);
  const value = limit ? msg('memory_limit_value', { limit: Math.round((limit / GB) * 10) / 10 }) : msg('memory_limit_none');
  return {
    label: msg('memory_limit'),
    status: kills ? 'warning' : 'info',
    value: kills ? [value, msg('memory_kills', { count: kills })] : value,
    hint: kills ? msg('memory_kills_hint') : undefined,
  };
}

function read(path: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}
