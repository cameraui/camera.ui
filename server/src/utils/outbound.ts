import { Agent, buildConnector } from 'undici';

import { isOwnAddress } from '../access/sources.js';
import { inject } from '../container.js';
import { listenPort } from '../services/config/platform-values.js';

import type { Socket } from 'node:net';

const CONNECT_TIMEOUT_MS = 10_000;

export function outboundAgent(options: buildConnector.BuildOptions = {}): Agent {
  const connect = buildConnector({ timeout: CONNECT_TIMEOUT_MS, ...options });

  return new Agent({
    connect: (target, callback) => {
      connect(target, (...result) => {
        const [error, socket] = result;
        if (error || !isTrustingListener(socket)) return callback(...result);
        socket.destroy();
        callback(new Error('This address belongs to an internal service of camera.ui'), null);
      });
    },
  });
}

function isTrustingListener({ remoteAddress, remotePort }: Socket): boolean {
  const { go2rtcConfig, proxyAuth } = inject('configService');
  const ports = [listenPort(go2rtcConfig.api.tls_listen), proxyAuth?.port];
  return ports.includes(remotePort) && isOwnAddress(remoteAddress);
}
