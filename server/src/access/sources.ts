import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { networkInterfaces } from 'node:os';

import { addressList, listsAddress } from '../utils/trusted-addresses.js';

import type { Access } from './access.js';

const NETWORK_SOURCE = /^(?:rtsps?|rtspx|rtmps?|https?|httpx|onvif):\/\/(?:[^/?#\s\\]*@)?([\d.]+|\[[\da-f:.]+\])(?::\d+)?(?:[/?#]|$)/i;
const PLUGIN_SOURCE = /^cui:\/\/127\.0\.0\.1:\d+\/api\/cameras\/streams\/([^/?#]+)\//;
const THIS_MACHINE = ['127.0.0.0/8', '0.0.0.0/8', '::1', '::'];
const LINK_LOCAL = ['169.254.0.0/16', 'fe80::/10'];
const SOURCE_OPTION = /^(?:(?:gop|noAudio|noVideo|noBackchannel|backchannel|timeout|handshake_timeout|media|keepalive|keyframe|header)(?:=.*)?|transport=(?:tcp|udp))?$/;

// go2rtc trusts callers on the same machine and starts programs for some sources: either
// one could show a hidden camera or read files
export function sourceRefusal(access: Access, urls: string[], ownCameraId?: string): string | undefined {
  if (access.cameras('cameras:write') === 'all' || access.cameras('sources:write') === 'all') return undefined;

  for (const url of urls.map((entry) => entry.trim())) {
    const pluginCameraId = PLUGIN_SOURCE.exec(url)?.[1];
    if (pluginCameraId === undefined) {
      if (!isOtherDevice(url)) return 'Enter an address with the IP address of the camera, such as rtsp://192.168.1.20/stream';
    } else if (pluginCameraId !== ownCameraId && !access.can('live:read', pluginCameraId)) {
      return 'This source belongs to another camera';
    }
    const unknown = url
      .split('#')
      .slice(1)
      .find((option) => !SOURCE_OPTION.test(option));
    if (unknown !== undefined) return `The option #${unknown} is not available`;
  }
  return undefined;
}

function isOtherDevice(url: string): boolean {
  const host = NETWORK_SOURCE.exec(url)?.[1].replace(/^\[|\]$/g, '');
  if (!host) return false;

  return isIP(host) !== 0 && !listsAddress(addressList(ownAddresses()), host);
}

export async function reachesServerItself(host: string): Promise<boolean> {
  const own = addressList([...ownAddresses(), ...LINK_LOCAL]);
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  return addresses.some(({ address }) => listsAddress(own, address));
}

function ownAddresses(): string[] {
  const interfaces = Object.values(networkInterfaces()).flatMap((entries) => (entries ?? []).map(({ address }) => address.split('%')[0]));
  return [...THIS_MACHINE, ...interfaces];
}
