import { anySignal } from '@/common/anySignal.js';

import type { Tokens } from '@camera.ui/transport';
import type { AuthApi, RefreshCoordination, RefreshFn } from '../types.js';

const REUSE_GRACE_MS = 15_000;
const STUCK_AFTER_MS = 1_000;

export interface RefreshInput {
  readonly endpoint: string;
  readonly refreshToken: string | undefined;
  readonly base?: Tokens;
  readonly signal?: AbortSignal;
}

export interface RefreshCoordinator {
  readonly refresh: RefreshFn;
  readonly getFreshTokens: (input: RefreshInput) => Promise<Tokens>;
  readonly bindCoordination: (co: RefreshCoordination) => void;
  readonly clear: () => void;
}

export function createRefresh(api: AuthApi): RefreshCoordinator {
  let inflight: Promise<Tokens> | null = null;
  let running: { endpoint: string; startedAt: number; abort: AbortController } | null = null;
  let cached: Tokens | null = null;
  let cachedEndpoint = '';
  let coordination: RefreshCoordination | null = null;
  let rejected: string | undefined;

  function reusable(tokens: Tokens): boolean {
    return tokens.access !== rejected && !!tokens.accessExpiresAt && tokens.accessExpiresAt > Date.now() + REUSE_GRACE_MS;
  }

  function endStuckRefresh(endpoint: string): void {
    const stuck = running;
    if (!stuck || stuck.endpoint === endpoint) return;
    setTimeout(() => stuck.abort.abort(), Math.max(0, stuck.startedAt + STUCK_AFTER_MS - Date.now()));
  }

  async function doRefresh(endpoint: string, refreshToken: string | undefined, base: Tokens | undefined, signal?: AbortSignal): Promise<Tokens> {
    while (inflight) {
      if (running?.endpoint === endpoint) return inflight;
      await inflight.catch(() => {});
    }
    if (cachedEndpoint === endpoint && cached && reusable(cached)) return cached;

    // another tab may have rotated the refresh token while this one waited for the lock
    const latest: Tokens | null = coordination?.getLatestTokens?.() ?? null;
    if (latest && reusable(latest)) {
      cached = latest;
      cachedEndpoint = endpoint;
      return latest;
    }
    const effectiveRefresh = latest?.refresh ?? refreshToken;
    if (!effectiveRefresh) throw new Error('no refresh token available');

    const abort = new AbortController();
    running = { endpoint, startedAt: Date.now(), abort };
    inflight = (async () => {
      const result = await api.refreshDirect(endpoint, effectiveRefresh, anySignal(signal, abort.signal));
      const merged: Tokens = { ...base, ...result.tokens };
      cached = merged;
      cachedEndpoint = endpoint;
      return merged;
    })();
    try {
      return await inflight;
    } finally {
      inflight = null;
      running = null;
    }
  }

  async function coalesced(endpoint: string, refreshToken: string | undefined, base: Tokens | undefined, signal?: AbortSignal): Promise<Tokens> {
    // cheap pre-check, the authoritative one repeats inside the lock
    if (cachedEndpoint === endpoint && cached && reusable(cached)) return cached;
    endStuckRefresh(endpoint);
    if (inflight && running?.endpoint === endpoint) return inflight;
    const lock = coordination?.acquireLock;
    if (lock) return lock(() => doRefresh(endpoint, refreshToken, base, signal));
    return doRefresh(endpoint, refreshToken, base, signal);
  }

  return {
    refresh: (target, reason) => {
      if (reason === 'auth-error') rejected = target.tokens.access;
      // no lock: tokenLifecycle already holds it and navigator.locks is not reentrant
      return doRefresh(target.endpoint.url, target.tokens.refresh, target.tokens);
    },
    getFreshTokens: ({ endpoint, refreshToken, base, signal }) => {
      // the probe lands here after a 401, its access token was just rejected
      if (base?.access) rejected = base.access;
      return coalesced(endpoint, refreshToken, base, signal);
    },
    bindCoordination: (co) => {
      coordination = co;
    },
    clear: () => {
      cached = null;
      cachedEndpoint = '';
      inflight = null;
    },
  };
}
