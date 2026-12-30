import { inject } from '../../../container.js';
import { createSourceName } from '../../../utils/camera.js';
import { emitShown, socketAccess } from '../audience.js';
import { onClientEvent } from '../client-events.js';

import type { Namespace, Server, Socket } from 'socket.io';
import type { Access } from '../../../access/access.js';
import type { CameraUiAPI } from '../../../api.js';
import type { SourceBitrates } from '../../../go2rtc/source-bitrates.js';
import type { Go2RtcState } from '../../../go2rtc/state.js';
import type { Go2RTCOfferCodec, Go2RTCOffers, StreamStatus } from '../../../go2rtc/types.js';
import type { CameraUi } from '../../../master.js';
import type { SocketNsp } from '../types.js';

interface StreamCodecs {
  video: Go2RTCOfferCodec[];
  audio: Go2RTCOfferCodec[];
}

interface CameraStreams {
  status: Record<string, StreamStatus>;
  connections: Record<string, number>;
  codecs: Record<string, StreamCodecs | undefined>;
  bitrates: Record<string, number>;
}

type StreamMaps = { [K in keyof CameraStreams]: Record<string, CameraStreams[K]> };

type StreamStatusDelta = Record<string, (Omit<CameraStreams, 'codecs'> & Partial<Pick<CameraStreams, 'codecs'>>) | null>;

interface DeltaKey {
  state: string;
  codecs: string;
}

const FULL_ROOM = 'stream-status:full';
const DELTA_ROOM = 'stream-status:delta';
const BROADCAST_DELAY_MS = 100;

export class MainNamespace {
  public nsp: Namespace;
  public nspName: SocketNsp = '/camera.ui';

  private cameraui: CameraUi;
  private api: CameraUiAPI;
  private go2rtcState: Go2RtcState;
  private sourceBitrates: SourceBitrates;
  private broadcastTimer?: NodeJS.Timeout;
  private lastFull?: string;
  private lastDeltas = new Map<string, DeltaKey>();

  constructor(io: Server) {
    this.cameraui = inject('cameraui');
    this.api = inject('api');
    this.go2rtcState = inject('go2rtcState');
    this.sourceBitrates = inject('sourceBitrates');

    this.nsp = io.of(this.nspName);
    this.nsp.on('connection', (socket: Socket) => {
      onClientEvent(socket, 'get-status', this.getStatus.bind(this));

      onClientEvent(socket, 'get-stream-status', (options?: { deltas?: boolean }) => {
        this.sendStreamStatus(socket, options?.deltas === true);
      });

      onClientEvent(socket, 'stream-status:unsubscribe', () => {
        socket.leave(FULL_ROOM);
        socket.leave(DELTA_ROOM);
      });
    });

    this.go2rtcState.on('stream', () => this.scheduleBroadcast());
    this.go2rtcState.on('snapshot', () => this.scheduleBroadcast());
    this.go2rtcState.on('stats', () => this.scheduleBroadcast());
  }

  public async getStatus(_payload: any, callback?: (data: 'loading' | 'ready') => void): Promise<'loading' | 'ready'> {
    const status = this.cameraui.status;
    callback?.(status);
    return status;
  }

  public accessChanged(socket: Socket): void {
    socket.emit('access-changed');
    if (socket.rooms.has(FULL_ROOM) || socket.rooms.has(DELTA_ROOM)) this.sendStreamStatus(socket, false);
  }

  private sendStreamStatus(socket: Socket, deltas: boolean): void {
    const streams = this.cameraStreams();
    this.broadcast(streams);

    const room = deltas || socket.rooms.has(DELTA_ROOM) ? DELTA_ROOM : FULL_ROOM;

    if (!this.roomSize(room)) {
      if (room === FULL_ROOM) this.lastFull = JSON.stringify(streamMaps(streams));
      else this.lastDeltas = new Map([...streams].map(([cameraId, camera]) => [cameraId, deltaKey(camera)]));
    }
    if (room === DELTA_ROOM) socket.leave(FULL_ROOM);
    socket.join(room);

    const access = socketAccess(socket);
    const maps = streamMaps(new Map([...streams].filter(([cameraId]) => access.sees(cameraId))));
    socket.emit('stream-status', maps.status);
    socket.emit('stream-connections', maps.connections);
    socket.emit('stream-codecs', maps.codecs);
    socket.emit('stream-bitrates', maps.bitrates);
  }

  private scheduleBroadcast(): void {
    if (this.broadcastTimer) return;
    this.broadcastTimer = setTimeout(() => this.broadcast(), BROADCAST_DELAY_MS);
  }

  private broadcast(streams?: Map<string, CameraStreams>): void {
    clearTimeout(this.broadcastTimer);
    this.broadcastTimer = undefined;

    const full = this.roomSize(FULL_ROOM) > 0;
    const deltas = this.roomSize(DELTA_ROOM) > 0;
    if (!full) this.lastFull = undefined;
    if (!deltas) this.lastDeltas.clear();
    if (!full && !deltas) return;

    streams ??= this.cameraStreams();
    if (full) this.broadcastFull(streams);
    if (deltas) this.broadcastDeltas(streams);
  }

  private broadcastFull(streams: Map<string, CameraStreams>): void {
    const maps = streamMaps(streams);
    const key = JSON.stringify(maps);
    if (key === this.lastFull) return;
    this.lastFull = key;

    emitShown(this.nsp, 'stream-status', maps.status, visibleCameras, FULL_ROOM);
    emitShown(this.nsp, 'stream-connections', maps.connections, visibleCameras, FULL_ROOM);
    emitShown(this.nsp, 'stream-codecs', maps.codecs, visibleCameras, FULL_ROOM);
    emitShown(this.nsp, 'stream-bitrates', maps.bitrates, visibleCameras, FULL_ROOM);
  }

  private broadcastDeltas(streams: Map<string, CameraStreams>): void {
    const delta: StreamStatusDelta = {};

    for (const [cameraId, camera] of streams) {
      const key = deltaKey(camera);
      const last = this.lastDeltas.get(cameraId);
      if (last?.state === key.state && last.codecs === key.codecs) continue;

      const { status, connections, codecs, bitrates } = camera;
      delta[cameraId] = last?.codecs === key.codecs ? { status, connections, bitrates } : { status, connections, bitrates, codecs };
      this.lastDeltas.set(cameraId, key);
    }

    for (const cameraId of this.lastDeltas.keys()) {
      if (streams.has(cameraId)) continue;
      delta[cameraId] = null;
      this.lastDeltas.delete(cameraId);
    }

    if (Object.keys(delta).length > 0) {
      emitShown(
        this.nsp,
        'stream-status-delta',
        delta,
        (all, access) => {
          const shown = visibleCameras(all, access);
          return Object.keys(shown).length > 0 ? shown : undefined;
        },
        DELTA_ROOM,
      );
    }
  }

  private cameraStreams(): Map<string, CameraStreams> {
    const result = new Map<string, CameraStreams>();

    for (const camera of this.api.getCameras()) {
      const streams: CameraStreams = { status: {}, connections: {}, codecs: {}, bitrates: {} };
      for (const source of camera.sources) {
        if (source.role === 'snapshot') {
          continue;
        }
        const name = createSourceName(camera.name, source.name);
        const state = this.go2rtcState.get(name);
        streams.status[source.name] = state?.status ?? 'idle';
        streams.connections[source.name] = state?.consumers.length ?? 0;
        streams.codecs[source.name] = nativeCodecs(this.go2rtcState.offers(name));
        streams.bitrates[source.name] = shownBitrate(this.sourceBitrates.videoBitrate(source._id).maxBitrate);
      }
      result.set(camera.id, streams);
    }

    return result;
  }

  private roomSize(room: string): number {
    return this.nsp.adapter.rooms.get(room)?.size ?? 0;
  }
}

function visibleCameras<T>(byCamera: Record<string, T>, access: Access): Record<string, T> {
  return Object.fromEntries(Object.entries(byCamera).filter(([cameraId]) => access.sees(cameraId)));
}

function streamMaps(streams: Map<string, CameraStreams>): StreamMaps {
  const maps: StreamMaps = { status: {}, connections: {}, codecs: {}, bitrates: {} };
  for (const [cameraId, camera] of streams) {
    maps.status[cameraId] = camera.status;
    maps.connections[cameraId] = camera.connections;
    maps.codecs[cameraId] = camera.codecs;
    maps.bitrates[cameraId] = camera.bitrates;
  }
  return maps;
}

function deltaKey(camera: CameraStreams): DeltaKey {
  return { state: JSON.stringify([camera.status, camera.connections, camera.bitrates]), codecs: JSON.stringify(camera.codecs) };
}

function shownBitrate(bitsPerSecond: number): number {
  if (bitsPerSecond <= 0) return 0;
  const step = 10 ** (Math.floor(Math.log10(bitsPerSecond)) - 1);
  return Math.round(bitsPerSecond / step) * step;
}

function nativeCodecs(offers: Go2RTCOffers | undefined): StreamCodecs | undefined {
  if (!offers || offers.state === 'unknown') return undefined;
  return { video: offers.video.filter((codec) => codec.native), audio: offers.audio.filter((codec) => codec.native) };
}
