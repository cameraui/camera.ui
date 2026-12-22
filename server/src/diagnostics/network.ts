import { connect } from 'node:net';

const CONNECT_TIMEOUT_MS = 3000;
const SOURCE_URL = /(?:rtsps?|rtspx|rtmps?|https?|onvif):\/\/[^\s#]+/;
const DEFAULT_PORTS: Record<string, number> = { 'rtsp:': 554, 'rtsps:': 322, 'rtspx:': 7441, 'rtmp:': 1935, 'rtmps:': 443, 'http:': 80, 'https:': 443, 'onvif:': 80 };

export function answers(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ port, host, timeout: CONNECT_TIMEOUT_MS });
    const finish = (result: boolean) => {
      socket.destroy();
      resolve(result);
    };
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

export async function sourceReachable(urls: string[]): Promise<boolean | undefined> {
  const targets = urls.flatMap((url) => {
    const address = SOURCE_URL.exec(url)?.[0];
    if (!address || !URL.canParse(address)) return [];
    const { hostname, port, protocol } = new URL(address);
    return [{ host: hostname.replace(/^\[|\]$/g, ''), port: Number(port) || DEFAULT_PORTS[protocol] }];
  });
  if (!targets.length) return undefined;
  return (await Promise.all(targets.map(({ host, port }) => answers(host, port)))).includes(true);
}
