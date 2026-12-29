import { createSocket } from 'node:dgram';
import { networkInterfaces } from 'node:os';

import { inject, tryInject } from '../container.js';
import { stunMappings } from '../utils/stun.js';
import { msg } from './message.js';
import { answers } from './network.js';

import type { NetworkInterfaceInfo } from 'node:os';
import type { StunTarget } from '../utils/stun.js';
import type { Check, Section } from './types.js';

const STUN_URL = /^stun:([^:?[\]]+)(?::(\d+))?$/i;
const DEFAULT_STUN_PORT = 3478;
const EXTRA_STUN: StunTarget[] = [
  { host: 'stun.cloudflare.com', port: DEFAULT_STUN_PORT },
  { host: 'stun.l.google.com', port: 19302 },
];

export async function checkWebRtc(): Promise<Section> {
  const [port, stun] = await Promise.all([portCheck(), stunCheck()]);
  const checks = [port, addressCheck(), stun, relayCheck()];
  return { id: 'webrtc', checks: checks.filter((check) => check !== undefined) };
}

async function portCheck(): Promise<Check> {
  const port = Number(inject('configService').go2rtcConfig.webrtc.listen.split(':').at(-1)?.split('/')[0]);
  const label = msg('webrtc_port');
  if (!port) return { label, status: 'warning', value: msg('webrtc_port_off'), hint: msg('webrtc_port_hint') };

  const [tcp, udp] = await Promise.all([answers('127.0.0.1', port), udpInUse(port)]);
  const open = tcp && udp;
  return {
    label,
    status: open ? 'ok' : 'error',
    value: msg(open ? 'webrtc_port_open' : 'webrtc_port_closed', { port: String(port) }),
    hint: open ? undefined : msg('webrtc_port_hint'),
  };
}

function addressCheck(): Check | undefined {
  const pinned = inject('configService').go2rtcConfig.webrtc.filters?.candidates;
  if (!pinned?.length) return undefined;

  const own = new Set(ownAddresses().map(({ address }) => address));
  const gone = pinned.filter((address) => !own.has(address)).length;
  return {
    label: msg('webrtc_addresses'),
    status: gone ? 'warning' : 'ok',
    value: msg(gone ? 'webrtc_addresses_gone' : 'webrtc_addresses_ok', { count: gone, total: pinned.length }),
    hint: gone ? msg('webrtc_addresses_hint') : undefined,
  };
}

async function stunCheck(): Promise<Check> {
  const label = msg('webrtc_nat');
  const configured = inject('configService')
    .iceServers.flatMap((server) => server.urls)
    .flatMap((url) => {
      const match = STUN_URL.exec(url);
      return match ? [{ host: match[1], port: Number(match[2] ?? DEFAULT_STUN_PORT) }] : [];
    });
  if (!configured.length) return { label, status: 'info', value: msg('stun_none') };

  const targets = [...configured, ...EXTRA_STUN.filter((extra) => !configured.some(({ host }) => host === extra.host))].slice(0, Math.max(2, configured.length));
  const found = (await stunMappings(targets)).filter((mapping) => mapping !== undefined);
  if (!found.length) return { label, status: 'warning', value: msg('stun_silent'), hint: msg('stun_silent_hint') };
  if (found.length === 1) return { label, status: 'ok', value: msg('stun_answers') };

  const varies = new Set(found.map(({ port }) => port)).size > 1;
  return { label, status: varies ? 'info' : 'ok', value: msg(varies ? 'nat_varies' : 'nat_steady'), hint: varies ? msg('nat_varies_hint') : undefined };
}

function relayCheck(): Check {
  const status = tryInject('remoteAccessManager')?.turnRelay.status() ?? 'off';
  return { label: msg('relay'), status: status === 'ready' ? 'ok' : status === 'unavailable' ? 'warning' : 'info', value: msg(`relay_${status}`) };
}

function ownAddresses(): NetworkInterfaceInfo[] {
  return Object.values(networkInterfaces()).flatMap((addresses) => addresses ?? []);
}

async function udpInUse(port: number): Promise<boolean> {
  const own = ownAddresses().filter(({ family }) => family === 'IPv4');
  // go2rtc takes the port per address, Windows still gives it out for all of them at once
  for (const address of ['0.0.0.0', ...own.map(({ address }) => address)]) {
    if (await udpTaken(port, address)) return true;
  }
  return false;
}

function udpTaken(port: number, address: string): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createSocket('udp4');
    socket.once('error', (error: NodeJS.ErrnoException) => {
      socket.close();
      resolve(error.code === 'EADDRINUSE');
    });
    socket.bind(port, address, () => {
      socket.close();
      resolve(false);
    });
  });
}
