import { i18n } from '@/i18n/index.js';

import type { SocketChannel } from '@/connection/index.js';
import type { AdoptSensorSettings, DBHiddenSensor, DiscoveredSensorListItem, SensorsNamespaceEvents } from '@shared/types';

export interface SensorsSocketState {
  isLoading: boolean;
  sensors: DiscoveredSensorListItem[];
  isScanning: boolean;
  hiddenSensors: DBHiddenSensor[];
  showHidden: boolean;
  error: string | null;
}

interface SubscribeResult {
  success: boolean;
  sensors?: DiscoveredSensorListItem[];
  isScanning?: boolean;
  hiddenSensors?: DBHiddenSensor[];
}

interface RescanResult {
  success: boolean;
  error?: string;
}

interface AdoptResult {
  success: boolean;
  error?: string;
}

interface HiddenSensorsResult {
  success: boolean;
  hiddenSensors?: DBHiddenSensor[];
  error?: string;
}

type SourceChangedHandler = (event: SensorsNamespaceEvents['sensor:source:changed']) => void;

const DISPOSAL_GRACE_MS = 5_000;

const state = reactive<SensorsSocketState>({
  isLoading: true,
  sensors: [],
  isScanning: false,
  hiddenSensors: [],
  showHidden: false,
  error: null,
});

let scope: ReturnType<typeof effectScope> | null = null;
let channel: SocketChannel | null = null;
let isSubscribed = false;
let refCount = 0;
let disposalTimer: ReturnType<typeof setTimeout> | null = null;
const sourceChangedHandlers = new Set<SourceChangedHandler>();

function resetState(): void {
  state.isLoading = true;
  state.sensors = [];
  state.isScanning = false;
  state.hiddenSensors = [];
  state.showHidden = false;
  state.error = null;
}

function hiddenKey(item: DBHiddenSensor): string {
  return `${item.pluginName}:${item.id}`;
}

function ensureChannel(): SocketChannel {
  if (channel) return channel;

  scope = effectScope(true);
  scope.run(() => {
    const ch = useSocket('/sensors');
    channel = ch;

    ch.onReady(() => {
      subscribeInternal();
    });
    watch(ch.connected, (connected, was) => {
      if (!connected && was) isSubscribed = false;
    });

    ch.on<SensorsNamespaceEvents['sensors:discovered']>('sensors:discovered', (data) => {
      state.sensors = [...state.sensors.filter((s) => s.pluginId !== data.source), ...data.sensors];
    });

    ch.on<SensorsNamespaceEvents['sensors:scanning']>('sensors:scanning', (data) => {
      state.isScanning = data.isScanning;
    });

    ch.on<SensorsNamespaceEvents['sensors:adopted']>('sensors:adopted', (data) => {
      state.sensors = state.sensors.filter((s) => !(s.pluginId === data.pluginId && s.id === data.id));
    });

    ch.on<SensorsNamespaceEvents['sensor:source:changed']>('sensor:source:changed', (data) => {
      for (const handler of sourceChangedHandlers) handler(data);
    });
  });

  return channel!;
}

async function subscribeInternal(): Promise<SubscribeResult> {
  if (!channel || isSubscribed) {
    return { success: isSubscribed, sensors: state.sensors, isScanning: state.isScanning, hiddenSensors: state.hiddenSensors };
  }
  try {
    const result = await channel.request<SubscribeResult>('sensors:subscribe', {});
    isSubscribed = result.success;
    if (result.sensors) state.sensors = result.sensors;
    if (result.isScanning !== undefined) state.isScanning = result.isScanning;
    if (result.hiddenSensors) state.hiddenSensors = result.hiddenSensors;
    state.isLoading = false;
    return result;
  } catch (err) {
    state.isLoading = false;
    state.error = err instanceof Error ? err.message : 'subscribe failed';
    return { success: false };
  }
}

async function unsubscribeInternal(): Promise<{ success: boolean }> {
  if (!channel || !isSubscribed) return { success: true };
  try {
    const result = await channel.request<{ success: boolean }>('sensors:unsubscribe', {});
    isSubscribed = !result.success;
    return result;
  } catch {
    return { success: false };
  }
}

function teardown(): void {
  if (isSubscribed) {
    unsubscribeInternal();
  }
  scope?.stop();
  scope = null;
  channel = null;
  isSubscribed = false;
  resetState();
}

export function useSensorsSocket() {
  if (disposalTimer) {
    clearTimeout(disposalTimer);
    disposalTimer = null;
  }
  refCount++;

  function connect(): void {
    ensureChannel();
    if (channel?.connected.value && !isSubscribed) {
      subscribeInternal();
    }
  }

  function disconnect(): void {
    if (isSubscribed) {
      unsubscribeInternal();
    }
  }

  async function forceRescan(): Promise<RescanResult> {
    if (!channel?.ready.value) return { success: false, error: i18n.global.t('servers.connection.not_connected') };
    state.sensors = [];
    state.isScanning = true;
    try {
      const result = await channel.request<RescanResult>('sensors:rescan', {});
      if (!result.success) state.isScanning = false;
      return result;
    } catch (err) {
      state.isScanning = false;
      return { success: false, error: err instanceof Error ? err.message : 'rescan failed' };
    }
  }

  async function adoptSensor(item: DiscoveredSensorListItem, settings?: AdoptSensorSettings): Promise<AdoptResult> {
    if (!channel?.ready.value) return { success: false, error: i18n.global.t('servers.connection.not_connected') };
    const { pluginId, pluginName: _pluginName, ...sensor } = item;
    try {
      return await channel.request<AdoptResult>('sensors:adopt', { pluginId, sensor, settings });
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'adopt failed' };
    }
  }

  async function updateHidden(event: 'sensors:hide' | 'sensors:unhide', items: DiscoveredSensorListItem[]): Promise<HiddenSensorsResult> {
    if (!channel?.ready.value) return { success: false, error: i18n.global.t('servers.connection.not_connected') };
    const sensors = items.map(({ pluginName, id }) => ({ pluginName, id }));
    try {
      const result = await channel.request<HiddenSensorsResult>(event, { sensors });
      if (result.success && result.hiddenSensors) state.hiddenSensors = result.hiddenSensors;
      return result;
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : `${event} failed` };
    }
  }

  function hideSensors(items: DiscoveredSensorListItem[]): Promise<HiddenSensorsResult> {
    return updateHidden('sensors:hide', items);
  }

  function unhideSensors(items: DiscoveredSensorListItem[]): Promise<HiddenSensorsResult> {
    return updateHidden('sensors:unhide', items);
  }

  function toggleShowHidden(): void {
    state.showHidden = !state.showHidden;
  }

  function onSourceChanged(handler: SourceChangedHandler): () => void {
    sourceChangedHandlers.add(handler);
    return () => sourceChangedHandlers.delete(handler);
  }

  const hiddenKeys = computed(() => new Set(state.hiddenSensors.map(hiddenKey)));

  const hiddenCount = computed(() => state.sensors.filter((item) => hiddenKeys.value.has(hiddenKey(item))).length);

  const sortedSensors = computed(() => {
    const byName = (a: DiscoveredSensorListItem, b: DiscoveredSensorListItem): number => a.name.localeCompare(b.name);
    const visible = state.sensors.filter((item) => !hiddenKeys.value.has(hiddenKey(item))).sort(byName);
    const hidden = state.showHidden ? state.sensors.filter((item) => hiddenKeys.value.has(hiddenKey(item))).sort(byName) : [];
    return [...visible, ...hidden];
  });

  function isHidden(item: DiscoveredSensorListItem): boolean {
    return hiddenKeys.value.has(hiddenKey(item));
  }

  tryOnScopeDispose(() => {
    refCount--;
    if (refCount > 0) return;
    refCount = 0;
    disposalTimer = setTimeout(() => {
      if (refCount <= 0) {
        teardown();
        disposalTimer = null;
      }
    }, DISPOSAL_GRACE_MS);
  });

  return {
    state: readonly(state),
    isConnected: computed(() => channel?.connected.value ?? false),
    isLoading: computed(() => state.isLoading),
    sensors: computed(() => state.sensors),
    isScanning: computed(() => state.isScanning),
    showHidden: computed(() => state.showHidden),
    hiddenCount,
    error: computed(() => state.error),

    sortedSensors,

    connect,
    disconnect,
    subscribe: subscribeInternal,
    unsubscribe: unsubscribeInternal,
    forceRescan,
    adoptSensor,
    hideSensors,
    unhideSensors,
    toggleShowHidden,
    isHidden,
    onSourceChanged,
  };
}
