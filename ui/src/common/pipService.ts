import { getServerEndpointsFn } from '@/api/routes/server.js';
import { getConnection, getDirectServer, isConnectionBooted, screenTunnelAddresses } from '@/connection/index.js';
import { pickPipPlayer } from '@/utils/pipPlayers.js';

import type { TunnelAddresses } from '@/connection/index.js';

interface PipServer extends Partial<TunnelAddresses> {
  url: string;
  token: string;
  leafSha256?: string;
}

interface PipFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PipWindow extends PipContent {
  id: number;
  server: PipServer;
  frame: PipFrame;
}

type PipOptions = { width: number; height: number } & Partial<PipWindow>;

interface PipPlugin {
  enter(options: PipOptions): Promise<{ entered: boolean }>;
  exit(): Promise<void>;
  place(options: { id: number; frame?: PipFrame }): Promise<void>;
  release(options: { id: number }): Promise<void>;
  setAutoEnter(options: PipOptions & { enabled: boolean }): Promise<void>;
  addListener(event: 'pipChanged', cb: (data: PipChange) => void): Promise<{ remove: () => Promise<void> }>;
  addListener(event: 'pipWindow', cb: (data: { id: number; open: boolean }) => void): Promise<{ remove: () => Promise<void> }>;
  addListener(event: 'pipWillEnter' | 'pipEnterFailed', cb: () => void): Promise<{ remove: () => Promise<void> }>;
}

interface PipChange extends PipReturn {
  active: boolean;
  id?: number;
}

export interface PipContent {
  muted: boolean;
  liveSource?: string;
  recording?: PipRecording;
}

export interface PipRecording {
  cuts: { cameraId: string; startMs?: number; endMs?: number }[];
  cutIndex: number;
  role: string;
  speed: number;
  positionMs: number;
}

export interface PipReturn {
  reportedAt?: number;
  paused?: boolean;
  positionMs?: number;
  cameraId?: string;
}

export interface PipPlayer {
  main: boolean;
  ready: boolean;
  width: number;
  height: number;
  show: (active: boolean) => void;
  cover: (covered: boolean) => void;
  frame: () => DOMRect | undefined;
  visibleFrame: () => DOMRect | undefined;
  content: () => PipContent | undefined;
  handOver: () => void;
  takeBack: (at: PipReturn) => void;
}

const REPORT_INTERVAL_MS = 1000;
const REPORT_RETRY_MS = 50;
const ADDRESS_RETRY_MS = 10_000;

const log = useLogger();

export const nativePip = ref(false);
export const nativePipActive = ref(false);
export const pipOwnPlayer = ref(false);

const players = new Map<number, PipPlayer>();
let pluginPromise: Promise<{ plugin: PipPlugin | null }> | null = null;
let armedId: number | undefined;
let shownId: number | undefined;
let windowId: number | undefined;
let sent = '';
let addresses: Partial<TunnelAddresses> = {};
let addressesFor = '';
let retryTimer: ReturnType<typeof setTimeout> | undefined;

export function setPipPlayer(id: number, player: PipPlayer): void {
  players.set(id, player);
  arm();
}

export function removePipPlayer(id: number): void {
  if (!players.delete(id)) return;
  if (pipOwnPlayer.value) placeNativePip(id);
  arm();
}

export async function enterNativePip(id: number): Promise<void> {
  const player = players.get(id);
  const { plugin } = await getPlugin();
  if (!player || !plugin) return;
  if (pipOwnPlayer.value) {
    await openWindow(plugin, id, player);
    return;
  }
  try {
    show(id);
    await nextPaint();
    const { entered } = await plugin.enter({ width: player.width, height: player.height });
    if (!entered) hide();
  } catch (error) {
    hide();
    log.warn('Pip.enter failed', error);
  }
}

export async function exitNativePip(): Promise<void> {
  const { plugin } = await getPlugin();
  try {
    await plugin?.exit();
  } catch (error) {
    log.warn('Pip.exit failed', error);
  }
}

export async function placeNativePip(id: number): Promise<void> {
  const { plugin } = await getPlugin();
  const frame = players.get(id)?.visibleFrame();
  try {
    await plugin?.place({ id, frame: frame && toFrame(frame) });
  } catch (error) {
    log.warn('Pip.place failed', error);
  }
}

export async function releaseNativePip(id: number): Promise<void> {
  const { plugin } = await getPlugin();
  // the native picture lies over the player until now
  await nextPaint();
  try {
    await plugin?.release({ id });
  } catch (error) {
    log.warn('Pip.release failed', error);
  }
}

function getPlugin(): Promise<{ plugin: PipPlugin | null }> {
  pluginPromise ??= loadPlugin();
  return pluginPromise;
}

async function loadPlugin(): Promise<{ plugin: PipPlugin | null }> {
  if (!__CAPACITOR__) return { plugin: null };
  const { Capacitor, registerPlugin } = await import('@capacitor/core');
  if (!Capacitor.isPluginAvailable('Pip')) return { plugin: null };

  const plugin = registerPlugin<PipPlugin>('Pip');
  if (Capacitor.getPlatform() === 'ios') {
    await plugin.addListener('pipChanged', passOn);
    await plugin.addListener('pipWindow', onWindowChange);
    pipOwnPlayer.value = true;
    setInterval(() => {
      if (document.hidden) return;
      if (armedId !== undefined) arm();
      if (windowId !== undefined) placeNativePip(windowId);
    }, REPORT_INTERVAL_MS);
    document.addEventListener('visibilitychange', () => {
      if (windowId !== undefined && !document.hidden) placeNativePip(windowId);
    });
  } else {
    await plugin.addListener('pipChanged', ({ active }) => (active ? show(shownId ?? armedId) : hide()));
    await plugin.addListener('pipWillEnter', () => show(armedId));
    await plugin.addListener('pipEnterFailed', hide);
  }
  window.addEventListener('pagehide', () => {
    plugin.setAutoEnter({ enabled: false, width: 16, height: 9 });
  });
  nativePip.value = true;
  return { plugin };
}

async function openWindow(plugin: PipPlugin, id: number, player: PipPlayer): Promise<void> {
  const options = windowOptions(id, player);
  if (!options) return;
  try {
    await plugin.enter({ width: player.width, height: player.height, ...options });
  } catch (error) {
    log.warn('Pip.enter failed', error);
  }
}

function onWindowChange({ id, open }: { id: number; open: boolean }): void {
  windowId = open ? id : undefined;
  players.get(id)?.cover(open);
}

function toFrame({ x, y, width, height }: DOMRect): PipFrame {
  return { x, y, width, height };
}

function passOn({ active, id, ...at }: PipChange): void {
  const player = id === undefined ? undefined : players.get(id);
  if (active) player?.handOver();
  else player?.takeBack(at);
}

function windowOptions(id: number, player: PipPlayer): PipWindow | undefined {
  const frame = player.frame();
  const content = player.content();
  const server = currentServer();
  if (!frame?.width || !frame.height || !content || !server) return undefined;
  return { id, server, frame: toFrame(frame), ...content };
}

function currentServer(): PipServer | undefined {
  const target = isConnectionBooted() ? getConnection().target.value : null;
  if (!target) return undefined;
  loadAddresses(target.endpoint.url);
  return { url: target.endpoint.url, token: target.tokens.access, leafSha256: getDirectServer()?.leafSha256, ...addresses };
}

async function loadAddresses(url: string): Promise<void> {
  if (addressesFor === url) return;
  addressesFor = url;
  try {
    const { internalAddresses, externalAddresses, ca } = await getServerEndpointsFn();
    addresses = { ...screenTunnelAddresses(internalAddresses, externalAddresses), ca };
  } catch {
    setTimeout(() => (addressesFor = ''), ADDRESS_RETRY_MS);
  }
}

function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

async function arm(): Promise<void> {
  armedId = pickPipPlayer(players);
  const id = armedId;
  const player = id === undefined ? undefined : players.get(id);
  const { plugin } = await getPlugin();
  const own = pipOwnPlayer.value && id !== undefined && player ? windowOptions(id, player) : undefined;
  clearTimeout(retryTimer);
  if (pipOwnPlayer.value && player && !own) retryTimer = setTimeout(arm, REPORT_RETRY_MS);
  const options = { enabled: Boolean(pipOwnPlayer.value ? own : player), width: player?.width ?? 16, height: player?.height ?? 9, ...own };
  if (!plugin || sent === JSON.stringify(options)) return;
  sent = JSON.stringify(options);
  try {
    await plugin.setAutoEnter(options);
  } catch (error) {
    log.warn('Pip.setAutoEnter failed', error);
  }
}

function show(id: number | undefined): void {
  shownId = id;
  nativePipActive.value = true;
  document.documentElement.classList.add('cui-native-pip');
  if (id !== undefined) players.get(id)?.show(true);
}

function hide(): void {
  if (shownId !== undefined) players.get(shownId)?.show(false);
  shownId = undefined;
  nativePipActive.value = false;
  document.documentElement.classList.remove('cui-native-pip');
}

if (__CAPACITOR__) {
  getPlugin().catch((error) => log.warn('Pip failed to load', error));
}
