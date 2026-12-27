import { PromiseTimeout } from '@camera.ui/common/utils';
import { dialWebSocket, makeProbeFailure } from '@camera.ui/transport';

import { createNetworkAdapters } from '../adapters/network.js';
import { createStorageAdapter } from '../adapters/storage.js';
import { createVisibilitySource } from '../adapters/visibility.js';
import { createDiscoverDirect } from '../auth/discover.js';

import type { Logger } from '@camera.ui/logger';
import type { ConnectionTarget, Endpoint, Tokens } from '@camera.ui/transport';
import type { ConnectionOptions } from '../types.js';

export interface HaHost {
  readonly auth: {
    readonly data: { readonly access_token: string };
    readonly expired: boolean;
    refreshAccessToken(): Promise<void>;
  };
  fetchWithAuth(path: string, init?: RequestInit): Promise<Response>;
  callWS<T>(message: Record<string, unknown>): Promise<T>;
}

const TOKEN_TTL_MS = 10 * 365 * 24 * 60 * 60 * 1000;
const SIGN_EXPIRES_S = 2 * 60 * 60;
const SIGN_EXPIRES_STREAM_S = 5 * 60;
const RESOLVE_REFRESH_MS = 20 * 60_000;
const SIGN_TIMEOUT_MS = 10_000;

export function haProxyPath(entryId: string): string {
  return `/api/cameraui/auth/${entryId}`;
}

export function haTarget(entryId: string): ConnectionTarget {
  const endpoint: Endpoint = { url: `${window.location.origin}${haProxyPath(entryId)}`, mode: 'direct-lan', priority: 0 };
  const tokens: Tokens = { access: 'ha', accessExpiresAt: Date.now() + TOKEN_TTL_MS };
  return { endpoint, tokens };
}

async function signPath(host: HaHost, path: string, expires: number): Promise<string> {
  const signed = await PromiseTimeout(host.callWS<{ path: string }>({ type: 'auth/sign_path', path, expires }), SIGN_TIMEOUT_MS, undefined, 'auth/sign_path timed out');
  return signed.path;
}

function wsOrigin(url: URL): string {
  return `${url.protocol === 'https:' ? 'wss:' : 'ws:'}//${url.host}`;
}

function natsAppendsDeflate(): boolean {
  try {
    return new DecompressionStream('deflate-raw') instanceof DecompressionStream;
  } catch {
    return false;
  }
}

export function buildHaMode(host: HaHost, entryId: string, logger?: Logger): ConnectionOptions {
  const network = createNetworkAdapters();
  const proxyPath = haProxyPath(entryId);

  return {
    adapters: {
      storage: createStorageAdapter(),
      visibilitySource: createVisibilitySource(),
      networkSource: network.networkSource,
      networkChangeSource: network.networkChangeSource,
    },
    callbacks: {
      discover: createDiscoverDirect(`${window.location.origin}${proxyPath}`),
      probe: async (ctx) => {
        let res: Response;
        try {
          res = await host.fetchWithAuth(`${proxyPath}/api/auth/check`, { signal: ctx.signal });
        } catch (err) {
          if (ctx.signal.aborted) throw makeProbeFailure('aborted', 'probe aborted');
          throw makeProbeFailure('transient', err instanceof Error ? err.message : 'auth/check failed');
        }
        if (res.ok) return ctx.lastTokens ?? haTarget(entryId).tokens;
        if (res.status === 401 || res.status === 403) throw makeProbeFailure('needs-auth', 'card access denied');
        throw makeProbeFailure('transient', `auth/check ${res.status}`);
      },
      refresh: async (target) => target.tokens,
    },
    logger,
    storageNamespace: `ha-cards:${entryId}`,
    // unsigned, home assistant would count each check as a failed login
    dial: async (url, signal) => {
      const base = new URL(url);
      const path = await signPath(host, `${base.pathname}/api/socket.io/?EIO=4&transport=websocket`, SIGN_EXPIRES_STREAM_S);
      if (!signal.aborted) await dialWebSocket(`${wsOrigin(base)}${path}`, signal);
    },
    transportOptions: {
      http: {
        authorize: async (config) => {
          if (host.auth.expired) await host.auth.refreshAccessToken();
          config.headers.set('Authorization', `Bearer ${host.auth.data.access_token}`);
        },
      },
      nats: {
        resolveServers: async ({ target, connId }) => {
          const base = new URL(target.endpoint.url);
          const deflate = natsAppendsDeflate();
          const query = new URLSearchParams({ connId });
          if (deflate) query.set('compress', 'cui-deflate');
          const signed = new URL(await signPath(host, `${base.pathname}/api/proxy?${query.toString()}`, SIGN_EXPIRES_S), base.origin);
          if (deflate) signed.searchParams.delete('compress');
          return [`${wsOrigin(base)}${signed.pathname}${signed.search}`];
        },
        resolveRefreshMs: RESOLVE_REFRESH_MS,
      },
      ws: {
        resolveUrl: async ({ target, spec }) => {
          const base = new URL(target.endpoint.url);
          const params = new URLSearchParams();
          for (const [key, value] of Object.entries(spec.query ?? {})) {
            if (value) params.set(key, value);
          }
          const qs = params.toString();
          const path = await signPath(host, `${base.pathname}${spec.path}${qs ? `?${qs}` : ''}`, SIGN_EXPIRES_STREAM_S);
          return `${wsOrigin(base)}${path}`;
        },
      },
      socketio: {
        // HA checks the exact query: engine.io appends EIO/transport and socket.io adds a trailing slash
        resolveQuery: async ({ target, path, query }) => {
          const base = new URL(target.endpoint.url);
          const params = new URLSearchParams({ ...query, EIO: '4', transport: 'websocket' });
          const signed = await signPath(host, `${path}/?${params.toString()}`, SIGN_EXPIRES_S);
          const authSig = new URL(signed, base.origin).searchParams.get('authSig') ?? '';
          return { ...query, authSig };
        },
        resolveRefreshMs: RESOLVE_REFRESH_MS,
      },
    },
  };
}
