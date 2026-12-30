import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { networkInterfaces } from 'node:os';

import { inject } from '../container.js';
import { listenPort } from '../services/config/platform-values.js';
import { addressList, listsAddress } from '../utils/trusted-addresses.js';

import type { Access } from './access.js';

const NETWORK_SOURCE = /^(?:rtsps?|rtspx|rtmps?|https?|httpx|onvif):\/\/(?:[^/?#\s\\]*@)?([\d.]+|\[[\da-f:.]+\])(?::\d+)?(?:[/?#]|$)/i;
const PLUGIN_SOURCE = /^cui:\/\/127\.0\.0\.1:\d+\/api\/cameras\/streams\/([^/?#]+)\//;
const THIS_MACHINE = ['127.0.0.0/8', '0.0.0.0/8', '::1', '::'];
const DEFAULT_PORTS: Record<string, number> = { 'rtsp:': 554, 'rtsps:': 322, 'rtmp:': 1935, 'http:': 80, 'https:': 443 };
const LINK_LOCAL = ['169.254.0.0/16', 'fe80::/10'];
const SOURCE_OPTION = /^(?:(?:gop|noAudio|noVideo|noBackchannel|backchannel|timeout|handshake_timeout|media|keepalive|keyframe|header)(?:=.*)?|transport=(?:tcp|udp))?$/;
const FFMPEG_SOURCE = /^ffmpeg:(rtsps?:\/\/[^\s"'`\\#{}]+)(?:#|$)/i;
const FFMPEG_OPTION = new RegExp(
  `^(?:${[
    'video=(?:copy|h264|h265|mjpeg)',
    'audio=(?:copy|mp3|(?:opus|aac)(?:/16000)?|pcm[aul]?(?:/(?:8000|16000))?)',
    'hardware(?:=(?:vaapi|cuda|dxva2|videotoolbox|v4l2m2m|rkmpp))?',
    '(?:width|height)=\\d{1,5}',
    'rotate=(?:90|180|270|-90)',
    'bitrate=\\d{1,6}[kM]?',
    'timeout=\\d{1,3}',
    'async|noAudio|noVideo|noBackchannel',
  ].join('|')})?$`,
);

// go2rtc trusts callers on the same machine and starts programs for some sources: either
// one could show a hidden camera or read files
export function sourceRefusal(access: Access, urls: string[], ownCameraId?: string): string | undefined {
  if (access.can('config:write')) return undefined;

  for (const url of urls.map((entry) => entry.trim())) {
    // ffmpeg follows a camera that sends it on to another stream of this server
    const input = access.cameras('live:read') === 'all' ? FFMPEG_SOURCE.exec(url)?.[1] : undefined;
    const allowed = input ? FFMPEG_OPTION : SOURCE_OPTION;
    const pluginCameraId = PLUGIN_SOURCE.exec(url)?.[1];
    if (pluginCameraId === undefined) {
      if (!isOtherDevice(input ?? url)) return 'Enter an address with the IP address of the camera, such as rtsp://192.168.1.20/stream';
    } else if (pluginCameraId !== ownCameraId && !access.can('live:read', pluginCameraId)) {
      return 'This source belongs to another camera';
    }
    const unknown = url
      .split('#')
      .slice(1)
      .find((option) => !allowed.test(option));
    if (unknown !== undefined) return `The option #${unknown} is not available`;
  }
  return undefined;
}

function isOtherDevice(url: string): boolean {
  const host = NETWORK_SOURCE.exec(url)?.[1].replace(/^\[|\]$/g, '');
  if (!host) return false;

  return isIP(host) !== 0 && !isOwnAddress(host);
}

export async function reachesServerItself(host: string): Promise<boolean> {
  const own = addressList([...ownAddresses(), ...LINK_LOCAL]);
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  return addresses.some(({ address }) => listsAddress(own, address));
}

export async function leadsToOwnStreams(url: string): Promise<boolean> {
  if (PLUGIN_SOURCE.test(url)) return false;
  const address = url.replace(/^ffmpeg:/i, '').split('#')[0];
  if (!URL.canParse(address)) return false;

  const { rtsp, rtmp, api } = inject('configService').go2rtcConfig;
  const { protocol, hostname, port } = new URL(address);
  const ports = [rtsp.listen, rtmp?.listen, api.listen, api.tls_listen].map((listen) => listen && listenPort(listen));
  return ports.includes(Number(port) || DEFAULT_PORTS[protocol]) && (await reachesServerItself(hostname.replace(/^\[|\]$/g, '')));
}

export function isOwnAddress(address: string | undefined): boolean {
  return listsAddress(addressList(ownAddresses()), address);
}

function ownAddresses(): string[] {
  const interfaces = Object.values(networkInterfaces()).flatMap((entries) => (entries ?? []).map(({ address }) => address.split('%')[0]));
  return [...THIS_MACHINE, ...interfaces];
}
