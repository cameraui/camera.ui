import { restartConnectedStreams, restartStillStreams } from '@camera.ui/browser';
import {
  attachBackoff,
  attachCrossTab,
  attachDegradedRecovery,
  attachNetworkChange,
  attachPersistence,
  attachPresence,
  attachProbeLoop,
  attachTokenLifecycle,
  attachTransportSync,
  createBackgroundProbe,
  createConnectionJournal,
  createConnectionSignal,
  createKernel,
  createPathCheck,
  DEFAULT_RACE_TIMEOUT_BY_MODE,
  dialWebSocket,
  refusedByServer,
} from '@camera.ui/transport';
import axios from 'axios';

import { isOnMobileData, NETWORK_PATH_EVENT } from './adapters/network.js';
import { UNLOCK_EVENT, WAKE_EVENT } from './adapters/wake.js';
import { createConnectionAttemptLog } from './attempts.js';
import { isLanEndpoint } from './endpointScope.js';
import { createTrailingThrottle, jitteredSchedule } from './pacing.js';
import {
  BACKGROUND_PREFER_GRACE_MS,
  HOME_CHECK_INTERVAL_MS,
  LOST_PATH_LAN_TIMEOUT_MS,
  LOST_PATH_QUICK_ROUNDS,
  LOST_PATH_RETRY_DELAYS_MS,
  MOBILE_PREFER_GRACE_MS,
  NETWORK_CHANGE_DEBOUNCE_MS,
  OFFLINE_RETRY_JITTER,
  OFFLINE_RETRY_SCHEDULE_MS,
  PATH_SETTLE_MS,
  PROBE_LOCK_TIMEOUT_MS,
  UPGRADE_RETRY_DELAYS_MS,
  UPGRADE_THROTTLE_MS,
  WAKE_FAST_RETRY_DELAY_MS,
  WAKE_FAST_RETRY_WINDOW_MS,
} from './timing.js';
import { createTransports } from './transports.js';

import type {
  BackgroundProbeOutcome,
  CheckedTransport,
  ConnectionPhase,
  ConnectionSignal,
  ConnectionTarget,
  Persistence,
  ReducerContext,
  TokenLifecycle,
  TransportStatus,
} from '@camera.ui/transport';
import type { Connection, ConnectionOptions, RouteHint } from './types.js';

const DEFAULT_API_PREFIX = '/api';
const PERSIST_STORAGE_KEY = 'camera.ui:connection:target';
const REFRESH_LOCK_KEY = 'camera.ui:refresh';

export function createConnection(options: ConnectionOptions): Connection {
  const apiPrefix = options.apiPrefix ?? DEFAULT_API_PREFIX;
  const logger = options.logger;
  const persistKey = options.storageNamespace ? `${PERSIST_STORAGE_KEY}:${options.storageNamespace}` : PERSIST_STORAGE_KEY;
  const refreshLockKey = options.storageNamespace ? `${REFRESH_LOCK_KEY}:${options.storageNamespace}` : REFRESH_LOCK_KEY;

  const ownsEndpoint = options.callbacks.ownsEndpoint;

  const journal = createConnectionJournal();
  const attempts = createConnectionAttemptLog();

  function diag(scope: string, msg: string, detail?: unknown, level: 'debug' | 'warn' | 'error' = 'debug'): void {
    journal.record(scope, msg, detail);
    if (detail === undefined) logger?.[level](scope, msg);
    else logger?.[level](scope, msg, detail);
  }

  const ctx: ReducerContext = { now: () => Date.now() };
  const kernel = createKernel({
    context: ctx,
    onAction: (action, prev, next) => {
      if (next === prev) journal.record('kernel', `${action.type} dropped`, `phase=${prev.kind}`);
    },
  });
  const { http, socketio, nats, natsBulk, ws } = createTransports(apiPrefix, {
    ...options.transportOptions,
    http: { pathSearch: () => (anyChannelUp() ? null : finding), pathLost: () => finding !== null || pathSilent, ...options.transportOptions?.http },
  });

  const phase = shallowRef<ConnectionPhase>(kernel.phase);
  const target = shallowRef<ConnectionTarget | null>(null);

  const signalHandle = createConnectionSignal({ kernel, transports: [socketio, nats] });
  const signal = shallowRef<ConnectionSignal>(signalHandle.current);

  const lastReachableEndpoint = ref<string | null>(null);
  const routeHint = options.routeHint ?? shallowRef<RouteHint | null>(null);
  const cleanups: Array<() => void> = [];

  let finding: Promise<BackgroundProbeOutcome> | null = null;
  let pathSilent = false;
  let searchRound = 0;
  let endSearchPause: (() => void) | null = null;

  const troubleSince = ref<number | null>(null);
  const troubleNow = ref(Date.now());
  let troubleTick: ReturnType<typeof setInterval> | undefined;
  const troubleElapsedMs = computed(() => (troubleSince.value === null ? 0 : troubleNow.value - troubleSince.value));

  const hasBeenOnline = ref(false);

  let restoredTarget: ConnectionTarget | null = null;
  let lastWakeAt = 0;
  let pendingBackoffHintMs: number | null = null;
  let streamsRenewedAt = 0;

  function captureRetryAfter(err: unknown): void {
    const candidate = axios.isAxiosError(err) ? err : err instanceof Error && axios.isAxiosError(err.cause) ? err.cause : null;
    if (!candidate || candidate.response?.status !== 503) return;
    const raw = candidate.response.headers?.['retry-after'];
    const seconds = Number.parseInt(String(raw ?? ''), 10);
    if (Number.isFinite(seconds) && seconds > 0) pendingBackoffHintMs = seconds * 1000;
  }
  const wakeListeners = new Set<() => void>();

  for (const transport of [http, socketio, nats, natsBulk, ws]) {
    const id = transport.spec.id;
    cleanups.push(transport.on('up', () => journal.record(id, 'up')));
    cleanups.push(transport.on('down', ({ reason }) => journal.record(id, 'down', reason)));
    cleanups.push(transport.on('auth-error', (payload) => journal.record(id, 'auth-error', payload?.message ?? payload?.status)));
  }

  for (const transport of [socketio, nats, natsBulk]) {
    // the server is back, the other channels need not sit out their backoff
    cleanups.push(
      transport.on('up', () => {
        for (const other of [nats, natsBulk]) {
          if (other !== transport && !other.health().up) other.ensureAlive().catch(() => {});
        }
      }),
    );
  }

  cleanups.push(
    signalHandle.subscribe((next) => {
      signal.value = next;
      journal.record('signal', next.kind, next.kind === 'degraded' ? next.channels.join(',') : undefined);
    }),
  );
  cleanups.push(() => signalHandle.dispose());

  const acquireRefreshLock =
    typeof navigator !== 'undefined' && 'locks' in navigator
      ? <T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> => navigator.locks.request(refreshLockKey, signal ? { signal } : {}, fn) as Promise<T>
      : undefined;

  const persistence: Persistence = attachPersistence({
    kernel,
    storage: options.adapters.storage,
    key: persistKey,
    onRestore: (restored) => {
      restoredTarget = restored;
      diag('persistence', restored ? `restored — ${restored.endpoint.url}` : 'no stored target');
    },
    onPersist: (t) => diag('persistence', `persisted — ${t.endpoint.url}`),
    onClear: () => diag('persistence', 'cleared'),
    onError: (op, err) => diag('persistence', `${op} error`, err, 'warn'),
  });
  cleanups.push(persistence.detach);

  // same cross-tab lock, otherwise the probe's 401 refresh races other tabs
  options.callbacks.bindRefresh?.({
    acquireLock: acquireRefreshLock ? (fn) => acquireRefreshLock(fn, AbortSignal.timeout(PROBE_LOCK_TIMEOUT_MS)) : async (fn) => fn(),
    getLatestTokens: () => persistence.peek()?.tokens ?? null,
  });

  cleanups.push(
    attachCrossTab({
      kernel,
      key: persistKey,
      accept: ownsEndpoint ? (payload) => !payload.endpoint || ownsEndpoint(payload.endpoint.url) : undefined,
      absorb: (t) => persistence.absorb(t),
      onTokensReceived: () => {
        diag('cross-tab', 'tokens received from another tab');
        // another tab logged in while this one sat in a dead end, a retry picks up its tokens
        const k = kernel.phase.kind;
        if (k === 'needs-auth' || k === 'offline') {
          kernel.dispatch({ type: 'USER_RETRY' });
        } else if (k === 'idle') {
          kernel.dispatch({ type: 'BOOT', instanceId: 'default' });
        }
      },
      onTokensIgnored: (payload) => diag('cross-tab', 'tokens of another instance ignored', payload.endpoint?.url),
      onResetReceived: () => diag('cross-tab', 'logout received from another tab'),
      onError: (op, err) => diag('cross-tab', `${op} error`, err, 'warn'),
    }),
  );

  cleanups.push(
    kernel.subscribe((next, prev, action) => {
      phase.value = next;
      diag('kernel', `${prev.kind} → ${next.kind}`, action.type);

      if (next.kind === 'idle' && prev.kind !== 'idle') {
        options.callbacks.onConnectionReset?.();
      }

      if (next.kind === 'online' && prev.kind === 'online' && next.target.endpoint.url !== prev.target.endpoint.url) streamsRenewedAt = Date.now();
      if (next.kind === 'online') hasBeenOnline.value = true;
      else if (next.kind === 'idle') hasBeenOnline.value = false;

      if (next.kind === 'offline' && pendingBackoffHintMs !== null) {
        const ms = pendingBackoffHintMs;
        pendingBackoffHintMs = null;
        diag('backoff', `server hint: retry after ${Math.round(ms / 1000)}s`);
        queueMicrotask(() => kernel.dispatch({ type: 'BACKOFF_HINT', retryAfterMs: ms, source: 'retry-after' }));
      } else if (next.kind === 'online') {
        pendingBackoffHintMs = null;
      }

      if (next.kind === 'online' || next.kind === 'idle' || next.kind === 'needs-auth') {
        troubleSince.value = null;
        if (troubleTick !== undefined) {
          clearInterval(troubleTick);
          troubleTick = undefined;
        }
      } else if (troubleSince.value === null) {
        troubleSince.value = Date.now();
        troubleNow.value = troubleSince.value;
        troubleTick = setInterval(() => {
          troubleNow.value = Date.now();
        }, 1_000);
      }
    }),
  );
  cleanups.push(() => {
    if (troubleTick !== undefined) {
      clearInterval(troubleTick);
      troubleTick = undefined;
    }
  });

  cleanups.push(
    attachTransportSync({
      kernel,
      transports: [http, socketio, nats, natsBulk, ws],
      onApplied: (t) => {
        target.value = t;
        if (t) restoredTarget = null;
        else if (kernel.phase.kind === 'idle' || kernel.phase.kind === 'needs-auth') restoredTarget = null;
      },
      onError: (transport, _t, err) => diag(transport.spec.id, 'apply failed', err, refusedByServer(err) ? 'debug' : 'error'),
    }),
  );

  cleanups.push(
    attachBackoff({
      kernel,
      schedule: jitteredSchedule(OFFLINE_RETRY_SCHEDULE_MS, OFFLINE_RETRY_JITTER),
      firstAttemptDelayMs: () => (Date.now() - lastWakeAt < WAKE_FAST_RETRY_WINDOW_MS ? WAKE_FAST_RETRY_DELAY_MS : null),
      onScheduled: (attempt, delayMs) => diag('backoff', `attempt #${attempt} in ${Math.round(delayMs / 1000)}s`),
      onFire: (attempt) => diag('backoff', `firing #${attempt}`),
      onCancelled: (reason) => diag('backoff', `cancelled (${reason})`),
    }),
  );

  function wakeTokens(): void {
    lastWakeAt = Date.now();
    lifecycle?.wake();
    options.callbacks.onWake?.();
    if (kernel.phase.kind === 'online') {
      for (const transport of [nats, natsBulk, socketio]) transport.dialAgain();
    }
    checkPath();
    for (const listener of wakeListeners) {
      try {
        listener();
      } catch {
        // ignore
      }
    }
  }

  function reportChecked(transport: CheckedTransport, before: TransportStatus, after: TransportStatus): void {
    if (before.up !== after.up || !after.up) {
      journal.record(transport.spec.id, `ensureAlive → ${after.up ? 'up' : 'down'}`, after.lastError ?? before.lastError);
    }
    // a probe clears a stale heartbeat without an up event
    signalHandle.recompute();
  }

  function ensureTransportsAlive(): void {
    for (const transport of [nats, natsBulk, socketio]) {
      const before = transport.health();
      transport
        .ensureAlive()
        .then((after) => reportChecked(transport, before, after))
        .catch(() => {});
    }
  }

  function targetUrl(): string | null {
    return kernel.phase.kind === 'online' ? kernel.phase.target.endpoint.url : null;
  }

  function findPath(url: string): Promise<BackgroundProbeOutcome> {
    finding ??= searchPath(url).finally(() => {
      finding = null;
      searchRound = 0;
    });
    return finding;
  }

  async function searchPath(url: string): Promise<BackgroundProbeOutcome> {
    searchRound = 1;
    let outcome = await backgroundProbe.run();
    for (const delay of LOST_PATH_RETRY_DELAYS_MS) {
      if (outcome !== 'failed' || isHidden()) break;
      await searchPause(delay);
      searchRound++;
      if (targetUrl() !== url || anyChannelUp()) break;
      outcome = await backgroundProbe.run();
    }
    return outcome;
  }

  function searchPause(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      endSearchPause = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }

  function isHidden(): boolean {
    return (options.adapters.visibilitySource as { visibilityState?: DocumentVisibilityState }).visibilityState === 'hidden';
  }

  async function checkPath(routine = false): Promise<void> {
    const startedAt = Date.now();
    // something about the network changed, the next try need not wait
    endSearchPause?.();
    const url = targetUrl();
    const verdict = await pathCheck.run(routine);
    pathSilent = false;
    if (verdict !== 'alive') diag('path-check', verdict);
    if (verdict === 'alive' || url === null || targetUrl() !== url) return;
    if (verdict !== 'reachable') {
      const outcome = await findPath(url);
      if (verdict === 'down' || targetUrl() !== url || outcome === 'failed') return;
    }
    // the streams of this path died together with its channels, after a short stall most go on by themselves
    if (routine) restartStillStreams();
    else if (streamsRenewedAt < startedAt) restartLiveStreams('channels were dead');
  }

  function shouldRetryOnWake(): boolean {
    return kernel.phase.kind === 'offline';
  }

  function anyChannelUp(): boolean {
    return [socketio, nats].some((t) => t.health().up);
  }

  function restartLiveStreams(reason: string): void {
    streamsRenewedAt = Date.now();
    const restarted = restartConnectedStreams();
    if (restarted > 0) diag('streams', `restarted ${restarted} (${reason})`);
  }

  const backgroundProbe = createBackgroundProbe({
    kernel,
    discover: async (signal) => {
      const pool = await options.callbacks.discover(signal);
      attempts.roundStarted();
      return pool;
    },
    probe: async (probeCtx) => {
      attempts.probeStarted(probeCtx.endpoint.url, probeCtx.endpoint.mode);
      try {
        const tokens = await options.callbacks.probe(probeCtx);
        attempts.probeSucceeded(probeCtx.endpoint.url);
        return tokens;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const kind = err instanceof Error && 'kind' in err ? (err as { kind: string }).kind : 'unknown';
        attempts.probeFailed(probeCtx.endpoint.url, `${kind}: ${msg}`);
        throw err;
      }
    },
    lastTarget: () => target.value ?? restoredTarget ?? persistence.peek(),
    ready: () => persistence.ready,
    prefer: (ep) => ep.mode === 'direct-lan',
    preferGraceMs: () => (isOnMobileData() ? MOBILE_PREFER_GRACE_MS : BACKGROUND_PREFER_GRACE_MS),
    timeoutByMode: (mode) =>
      mode === 'direct-lan' && searchRound > 0 && searchRound <= LOST_PATH_QUICK_ROUNDS ? LOST_PATH_LAN_TIMEOUT_MS : DEFAULT_RACE_TIMEOUT_BY_MODE[mode],
    isCurrentHealthy: () => pathCheck.holds() ?? anyChannelUp(),
    onResult: (outcome, detail) => {
      diag('probe', `background ${outcome}`, detail);
      // the way outside may only have been the first to answer after a short stall at home
      if (outcome === 'swap' && canUpgrade()) runUpgradeProbe();
    },
  });
  cleanups.push(() => backgroundProbe.dispose());

  const pathCheck = createPathCheck({
    kernel,
    transports: [nats, natsBulk, socketio],
    dial: options.dial ?? ((url, signal) => dialWebSocket(`${url.replace(/^http/, 'ws').replace(/\/$/, '')}${apiPrefix}/socket.io/?EIO=4&transport=websocket`, signal)),
    onSilent: () => {
      pathSilent = true;
      if (kernel.phase.kind === 'online') backgroundProbe.run();
    },
    onChecked: reportChecked,
  });
  cleanups.push(() => pathCheck.dispose());

  for (const transport of [socketio, nats]) {
    cleanups.push(
      transport.on('down', ({ reason }) => {
        const url = targetUrl();
        if (reason !== 'endpoint-changed' && url !== null && !anyChannelUp()) findPath(url);
      }),
      transport.on('up', () => endSearchPause?.()),
    );
  }

  // a network that falls silent without an event shows up at the ping timeouts only
  const homeCheck = setInterval(() => {
    const endpoint = target.value?.endpoint;
    if (isHidden() || kernel.phase.kind !== 'online' || !anyChannelUp()) return;
    // the web interface and the home assistant cards call every address direct-lan
    if (endpoint?.mode === 'direct-lan' && isLanEndpoint(endpoint.url)) checkPath(true);
  }, HOME_CHECK_INTERVAL_MS);
  cleanups.push(() => clearInterval(homeCheck));

  let upgradeRetryTimer: ReturnType<typeof setTimeout> | undefined;
  let pathSettleTimer: ReturnType<typeof setTimeout> | undefined;

  const upgradeThrottle = createTrailingThrottle(UPGRADE_THROTTLE_MS, () => {
    if (canUpgrade()) runUpgradeProbe(0);
  });

  function canUpgrade(): boolean {
    return kernel.phase.kind === 'online' && target.value?.endpoint.mode !== 'direct-lan';
  }

  function requestUpgrade(): void {
    if (canUpgrade()) upgradeThrottle.request();
  }

  function runUpgradeProbe(retriesLeft = UPGRADE_RETRY_DELAYS_MS.length): void {
    upgradeThrottle.mark();
    if (upgradeRetryTimer !== undefined) {
      clearTimeout(upgradeRetryTimer);
      upgradeRetryTimer = undefined;
    }
    backgroundProbe.run().then(() => {
      if (retriesLeft <= 0) return;
      if (kernel.phase.kind !== 'online') return;
      if (target.value?.endpoint.mode === 'direct-lan') return;
      const delay = UPGRADE_RETRY_DELAYS_MS[UPGRADE_RETRY_DELAYS_MS.length - retriesLeft];
      diag('probe', `background retry in ${Math.round(delay / 1000)}s (${retriesLeft} left)`);
      upgradeRetryTimer = setTimeout(() => runUpgradeProbe(retriesLeft - 1), delay);
    });
  }

  function onPathChange(): void {
    if (kernel.phase.kind === 'online') checkPath();
    if (pathSettleTimer !== undefined) clearTimeout(pathSettleTimer);
    pathSettleTimer = setTimeout(() => {
      pathSettleTimer = undefined;
      requestUpgrade();
    }, PATH_SETTLE_MS);
  }

  cleanups.push(() => {
    if (upgradeRetryTimer !== undefined) clearTimeout(upgradeRetryTimer);
    if (pathSettleTimer !== undefined) clearTimeout(pathSettleTimer);
    upgradeThrottle.dispose();
  });

  cleanups.push(
    attachDegradedRecovery({
      kernel,
      signal: signalHandle,
      ensureAll: ensureTransportsAlive,
      probe: () => backgroundProbe.run(),
      isReachable: anyChannelUp,
      // Android cuts the network of an app in the background, going offline there would only slow down the return
      isPaused: () => __CAPACITOR__ && isHidden(),
      onEscalate: (round) => diag('degraded-recovery', `round #${round}`),
      onOffline: (reason) => diag('degraded-recovery', reason, undefined, 'warn'),
      onHold: (reason) => diag('degraded-recovery', reason),
    }),
  );

  cleanups.push(
    attachPresence({
      kernel,
      visibilitySource: options.adapters.visibilitySource,
      networkSource: options.adapters.networkSource,
      onOnline: (k) => {
        diag('presence', 'network online');
        wakeTokens();
        if (shouldRetryOnWake()) k.dispatch({ type: 'USER_RETRY' });
        else if (k.phase.kind === 'online') {
          restartLiveStreams('network online');
          runUpgradeProbe();
        }
      },
      onOffline: () => diag('presence', 'network offline'),
      onVisibilityVisible: (k) => {
        diag('presence', 'tab visible');
        wakeTokens();
        if (shouldRetryOnWake()) k.dispatch({ type: 'USER_RETRY' });
        else requestUpgrade();
      },
      onVisibilityHidden: () => diag('presence', 'tab hidden'),
    }),
  );

  let networkChangedAt = 0;
  if (options.adapters.networkChangeSource) {
    cleanups.push(
      attachNetworkChange({
        kernel,
        source: options.adapters.networkChangeSource,
        debounceMs: NETWORK_CHANGE_DEBOUNCE_MS,
        onChange: (k) => {
          diag('network-change', 'connection type changed');
          const changedAt = networkChangedAt;
          networkChangedAt = 0;
          wakeTokens();
          // healthy connections stay online and swap the endpoint in place if a better path opened
          if (k.phase.kind === 'online') {
            if (streamsRenewedAt < changedAt) restartLiveStreams('network change');
            runUpgradeProbe();
          } else if (k.phase.kind === 'offline') {
            diag('network-change', 're-discovering');
            k.dispatch({ type: 'USER_RETRY' });
          }
        },
      }),
    );
    const pathSource = options.adapters.networkChangeSource;
    const onTypeChange = (): void => {
      networkChangedAt ||= Date.now();
      // the check starts now, only what follows a settled network waits for the debounce
      if (kernel.phase.kind === 'online') checkPath();
    };
    pathSource.addEventListener('change', onTypeChange);
    cleanups.push(() => pathSource.removeEventListener('change', onTypeChange));
    pathSource.addEventListener(NETWORK_PATH_EVENT, onPathChange);
    cleanups.push(() => pathSource.removeEventListener(NETWORK_PATH_EVENT, onPathChange));
  }

  function onSystemWake(event: Event): void {
    const resumed = event.type === WAKE_EVENT;
    diag('presence', resumed ? 'system wake' : 'screen unlock');
    wakeTokens();
    if (shouldRetryOnWake()) {
      kernel.dispatch({ type: 'USER_RETRY' });
      return;
    }
    if (kernel.phase.kind !== 'online') return;
    // sleep can kill sockets without a close, a screen lock does not
    if (resumed) restartLiveStreams('system wake');
    requestUpgrade();
  }

  const wakeSource = options.adapters.wakeSource;
  if (wakeSource) {
    for (const type of [WAKE_EVENT, UNLOCK_EVENT]) {
      wakeSource.addEventListener(type, onSystemWake);
      cleanups.push(() => wakeSource.removeEventListener(type, onSystemWake));
    }
  }

  const lifecycle: TokenLifecycle = attachTokenLifecycle({
    kernel,
    transports: [http, nats, natsBulk, socketio, ws],
    graceMs: 5_000,
    maxTransientRetries: 5,
    transientRetryDelayMs: 2_000,
    isTransientError: (err) => {
      if (axios.isAxiosError(err)) {
        if (!err.response) return true;
        if (err.response.status >= 500) return true;
      }
      return false;
    },
    isServerError: (err) => axios.isAxiosError(err) && (err.response?.status ?? 0) >= 500,
    maxServerErrorRetries: 1,
    isReachable: anyChannelUp,
    refresh: options.callbacks.refresh,
    acquireRefreshLock,
    getLatestTokens: () => persistence.peek()?.tokens ?? null,
    onRefreshStart: (reason) => diag('token-lifecycle', `refresh START (${reason})`),
    onRefreshSuccess: (reason, tokens) => {
      const exp = tokens.accessExpiresAt;
      const expIn = typeof exp === 'number' ? Math.round((exp - Date.now()) / 1000) : '?';
      diag('token-lifecycle', `refresh OK (${reason}) — new exp in ${expIn}s`);
    },
    onRefreshSkipped: (reason) => diag('token-lifecycle', `refresh SKIPPED (${reason}) — another tab won`),
    onRefreshError: (reason, err, info) => {
      const msg = err instanceof Error ? err.message : String(err);
      const tag = info.serverError ? 'server-error' : 'transient';
      if (info.willRetry) diag('token-lifecycle', `refresh ${tag} (${reason}) — ${msg}`, undefined, 'warn');
      else if (info.transient) diag('token-lifecycle', `refresh ${tag} give-up → rediscover (${reason}) — ${msg}`, undefined, 'error');
      else diag('token-lifecycle', `refresh permanent (${reason}) — ${msg}`, undefined, 'error');
    },
    onScheduled: (delayMs, expiresAt) => {
      const inSec = Math.round(delayMs / 1000);
      const expSec = Math.round((expiresAt - Date.now()) / 1000);
      diag('token-lifecycle', `scheduled refresh in ${inSec}s (exp in ${expSec}s)`);
    },
    onWakeChecked: (info) => {
      const remaining = typeof info.remainingMs === 'number' ? `${Math.round(info.remainingMs / 1000)}s` : 'n/a';
      diag('token-lifecycle', `wake() → ${info.decision} (phase=${info.phase}, remaining=${remaining})`);
    },
    onTriggerSkipped: (reason, why, phase) => {
      diag('token-lifecycle', `trigger SKIP (${reason}) — ${why} (phase=${phase})`);
    },
  });
  cleanups.push(() => lifecycle.detach());

  cleanups.push(
    attachProbeLoop({
      kernel,
      discover: options.callbacks.discover,
      probe: options.callbacks.probe,
      prefer: (ep) => ep.mode === 'direct-lan',
      lastTarget: () => target.value ?? restoredTarget ?? persistence.peek(),
      ready: () => persistence.ready,
      onDiscoverStart: () => {
        attempts.roundStarted();
        diag('probe', 'discover start');
      },
      onDiscoverSuccess: (pool) => diag('probe', `discover OK — pool=${pool.length}`),
      onDiscoverError: (err) => {
        captureRetryAfter(err);
        diag('probe', 'discover FAILED', err, 'error');
      },
      onProbeStart: (ep) => {
        attempts.probeStarted(ep.url, ep.mode);
        diag('probe', `probe ${ep.url}`);
      },
      onProbeSuccess: (ep) => {
        lastReachableEndpoint.value = ep.url;
        attempts.probeSucceeded(ep.url);
        diag('probe', `probe OK — ${ep.url}`);
      },
      onProbeError: (ep, err) => {
        captureRetryAfter(err);
        const msg = err instanceof Error ? err.message : String(err);
        const kind = err instanceof Error && 'kind' in err ? (err as { kind: string }).kind : 'unknown';
        // needs-auth and fatal both mean the host answered, only transient and aborted never got there
        if (kind === 'needs-auth' || kind === 'fatal') {
          lastReachableEndpoint.value = ep.url;
        }
        attempts.probeFailed(ep.url, `${kind}: ${msg}`);
        diag('probe', `probe FAIL ${ep.url} — [${kind}] ${msg}`, undefined, 'warn');
      },
      onAllFailed: (reason) => {
        attempts.roundFailed(reason);
        diag('probe', `all probes failed — ${reason}`, undefined, 'error');
      },
    }),
  );

  function boot(instanceId: string): void {
    kernel.dispatch({ type: 'BOOT', instanceId });
  }

  function retry(): void {
    kernel.dispatch({ type: 'USER_RETRY' });
  }

  function reset(): void {
    kernel.dispatch({ type: 'RESET' });
  }

  async function seedAndRetry(seedTarget: ConnectionTarget, instanceId = 'default'): Promise<void> {
    await persistence.seed(seedTarget);
    // restoredTarget may hold the stale tokens, the probe loop has to read the seeded target
    restoredTarget = null;
    const kind = kernel.phase.kind;
    if (kind === 'idle' || kind === 'offline' || kind === 'needs-auth') {
      if (kind === 'idle') {
        kernel.dispatch({ type: 'BOOT', instanceId });
      } else {
        kernel.dispatch({ type: 'USER_RETRY' });
      }
    } else if (kind === 'online') {
      // otherwise only persistence gets the seeded tokens, not the live target
      kernel.dispatch({ type: 'TOKENS_REFRESHED', tokens: seedTarget.tokens });
    }
  }

  async function detach(): Promise<void> {
    for (const fn of cleanups.splice(0)) {
      try {
        fn();
      } catch (err) {
        logger?.warn('connection', 'cleanup error', err);
      }
    }
    await Promise.allSettled([http.dispose(), socketio.dispose(), nats.dispose(), natsBulk.dispose(), ws.dispose()]);
    kernel.dispose();
  }

  function whenOnline(opts?: { timeoutMs?: number; signal?: AbortSignal }): Promise<boolean> {
    if (kernel.phase.kind === 'online') return Promise.resolve(true);
    if (opts?.signal?.aborted) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      let done = false;
      let unsub: () => void = () => {};
      const settle = (value: boolean): void => {
        if (done) return;
        done = true;
        unsub();
        resolve(value);
      };
      unsub = kernel.subscribe((next) => {
        if (next.kind === 'online') settle(true);
      });
      if (opts?.timeoutMs !== undefined) setTimeout(() => settle(false), opts.timeoutMs);
      opts?.signal?.addEventListener('abort', () => settle(false), { once: true });
    });
  }

  function onWakeListener(listener: () => void): () => void {
    wakeListeners.add(listener);
    return () => wakeListeners.delete(listener);
  }

  return {
    kernel,
    journal,
    attempts,
    phase,
    signal,
    target,
    http,
    socketio,
    nats,
    natsBulk,
    ws,
    lastReachableEndpoint,
    routeHint,
    troubleElapsedMs,
    hasBeenOnline,
    boot,
    retry,
    reset,
    detach,
    seedAndRetry,
    onWake: onWakeListener,
    whenOnline,
  };
}
