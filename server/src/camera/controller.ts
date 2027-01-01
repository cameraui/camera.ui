import { isEqual, PromiseTimeout } from '@camera.ui/common/utils';
import { callerIsViewer, RPCMethod } from '@camera.ui/rpc';
import { API_EVENT, BehaviorSubject, filter, pairwise, SensorType, Subject } from '@camera.ui/sdk';

import { callerAccess } from '../access/caller.js';
import { CamerasService } from '../api/services/cameras.service.js';
import { inject } from '../container.js';
import { emitInternalEvent } from '../internal-bus.js';
import { PLUGIN_STATUS } from '../plugins/types.js';
import { NamespaceManager } from '../rpc/namespaces.js';
import { recordPrivacySpan } from '../sensors/privacy.js';
import { buildSnapshotUrl, buildTargetUrl, createSourceName, isTalkUrl } from '../utils/camera.js';
import { scaleJpeg } from '../utils/image.js';
import { getSourceCodecInfo, setSourceCodecInfo } from './codecCache.js';
import { NO_ACTIVITY } from './decoder/types.js';
import { FrameWorker } from './decoder/worker.js';
import { CameraDevice } from './index.js';
import { detectionPaused, PauseTimers } from './pauses.js';
import { SnapshotPrivacy } from './privacy/snapshot.js';
import { privacyPlaceholder } from './privacyPlaceholder.js';
import { SensorController } from './sensors/controller.js';
import { SnapshotStore } from './snapshot-store.js';
import { Fmp4Session } from './streaming/fmp4-session.js';
import { RtpSession } from './streaming/rtp-session.js';
import { sdkAudioCodec, sdkVideoCodec, streamInfoFromOffers } from './utils.js';

import type { Logger } from '@camera.ui/common/logger';
import type { Promisify, RPCClient } from '@camera.ui/rpc';
import type {
  Camera,
  CameraDeviceSource,
  CameraImplementation,
  CameraInput,
  DetectionEvent,
  DetectionEventType,
  DeviceStorage,
  Disposable,
  Observable,
  ProbeConfig,
  ProbeStream,
  RTSPUrlOptions,
  Sensor,
  SensorLike,
  VideoBitrate,
} from '@camera.ui/sdk';
import type { DetectionEventMessage } from '@camera.ui/sdk/internal';
import type { CameraUiAPI } from '../api.js';
import type { Go2RtcApi } from '../go2rtc/api/index.js';
import type { SourceBitrates } from '../go2rtc/source-bitrates.js';
import type { Go2RtcState, Go2RtcStreamState } from '../go2rtc/state.js';
import type { Go2RTCOfferCodec, Go2RTCOffers } from '../go2rtc/types.js';
import type {
  CameraActivity,
  CameraDeviceInterface,
  CameraDeviceListenerMessagePayload,
  RefreshedStates,
  SnapshotRequestOptions,
  SnapshotUpdatedEvent,
  SnapshotWithMeta,
} from '../rpc/interfaces/device.js';
import type { StoredSensorData } from '../rpc/interfaces/sensor.js';
import type { CameraNamespaces, FrameWorkerDetectionNamespaces } from '../rpc/namespaces.js';
import type { LoggerService } from '../services/logger/index.js';
import type { SourceCodecInfo } from './codecCache.js';
import type { StoredSnapshot } from './snapshot-store.js';

const PRELOAD_KINDS: ProbeConfig = { video: true, audio: true, microphone: true };
const COLD_PROBE_TIMEOUT_MS = 30_000;
const SOURCE_CODEC_KEYS: (keyof SourceCodecInfo)[] = ['videoCodec', 'audioCodecs', 'hasAudio', 'backchannelAudioCodec'];
const SNAPSHOT_CONCURRENCY = 16;
const CARD_WIDTH = 1280;
const CARD_QUALITY = 80;

export class CameraController extends CameraDevice implements CameraDeviceInterface {
  public readonly frameWorker: FrameWorker;
  public readonly sensorController: SensorController;

  readonly #sensorAddedSubject = new Subject<{ sensorId: string; sensorType: SensorType }>();
  readonly #sensorRemovedSubject = new Subject<{ sensorId: string; sensorType: SensorType }>();
  readonly #detectionEventSubject = new Subject<{ type: DetectionEventType; event: DetectionEvent }>();

  public readonly onSensorAdded: Observable<{ sensorId: string; sensorType: SensorType }> = this.#sensorAddedSubject.asObservable();
  public readonly onSensorRemoved: Observable<{ sensorId: string; sensorType: SensorType }> = this.#sensorRemovedSubject.asObservable();
  public readonly onDetectionEvent: Observable<{ type: DetectionEventType; event: DetectionEvent }> = this.#detectionEventSubject.asObservable();

  private proxy: RPCClient;
  private namespaces: CameraNamespaces & FrameWorkerDetectionNamespaces;

  private go2rtcApi: Go2RtcApi;
  private go2rtcState: Go2RtcState;
  private sourceBitrates: SourceBitrates;
  private loggerService: LoggerService;
  private api: CameraUiAPI;
  private readonly activityState = new BehaviorSubject<CameraActivity>(NO_ACTIVITY);

  private closeProxy?: () => Promise<void>;
  private detectionEventUnsub?: () => void;
  private activityUnsub?: () => void;
  private autoRefreshInterval?: NodeJS.Timeout;
  private snapshotPrivacy: SnapshotPrivacy;
  private pauses: PauseTimers;
  private readonly snapshots = new SnapshotStore((sourceId, entry) => this.announceSnapshot(sourceId, entry));
  private readonly preloadsInFlight = new Set<string>();
  private readonly snapshotsInFlight = new Map<string, Promise<ArrayBuffer | undefined>>();

  constructor(camera: Camera, logger: Logger) {
    super(camera, logger);

    this.snapshotPrivacy = new SnapshotPrivacy(logger);
    this.snapshotPrivacy.update(camera.zones);
    this.pauses = new PauseTimers(() => this.name, logger);

    this.api = inject('api');
    this.go2rtcApi = inject('go2rtcApi');
    this.go2rtcState = inject('go2rtcState');
    this.sourceBitrates = inject('sourceBitrates');
    this.loggerService = inject('logger');
    this.proxy = inject('proxy').proxy;

    this.frameWorker = new FrameWorker(this);
    this.sensorController = new SensorController(this, this.frameWorker, this.proxy);

    this.namespaces = {
      ...NamespaceManager.cameraNamespaces(camera._id),
      ...NamespaceManager.frameWorkerDetectionNamespaces(camera._id),
    };

    this.addSubscriptions(this.subscribeToCameraState(), this.subscribeToFrameWorkerState(), this.subscribeToCameraChanges());

    this.go2rtcState.on('stream', this.handleStreamState);
    this.go2rtcState.on('snapshot', this.handleStreamSnapshot);

    this.api.setMaxListeners(this.api.getMaxListeners() + 1);
    this.api.once(API_EVENT.SHUTDOWN, () => {
      this.cleanup();
    });

    this.initialized.next(true);
  }

  public get logPath(): string {
    return this.loggerService.getCameraLogPath(this.id) ?? '';
  }

  public get streamSource(): CameraDeviceSource {
    return (this.highResolutionSource ?? this.midResolutionSource ?? this.lowResolutionSource)!;
  }

  public get camera(): Camera {
    return this.cameraObject;
  }

  public get cameraDeviceProxy(): Promisify<CameraDeviceInterface & Partial<CameraImplementation>> | undefined {
    const namespace = this.pluginCameraImplRpc;
    return namespace ? this.proxy.createProxy<CameraDeviceInterface & Partial<CameraImplementation>>(namespace) : undefined;
  }

  public get sources(): CameraDeviceSource[] {
    const sources: CameraInput[] = JSON.parse(JSON.stringify(this.cameraSubject.getValue().sources));

    return sources.map((source): CameraDeviceSource => {
      return {
        ...source,
        generateRTSPUrl: (options: RTSPUrlOptions): string => {
          return buildTargetUrl(source.urls.rtsp.base, options);
        },
        generateSnapshotUrl: (options: RTSPUrlOptions): string => {
          return buildSnapshotUrl(this.name, source.name, source.urls.snapshot.jpeg, options);
        },
        snapshot: (forceNew): Promise<ArrayBuffer | undefined> => {
          return this.snapshot(source._id, forceNew);
        },
        probeStream: (probeConfig?: ProbeConfig, refresh = false): Promise<ProbeStream | undefined> => {
          return this.probeStream(source._id, probeConfig, refresh);
        },
        getStreamStatus: (): Promise<string> => {
          return this.getStreamStatus(source._id);
        },
        getVideoBitrate: (): Promise<VideoBitrate> => {
          return this.getVideoBitrate(source._id);
        },
        createRtpSession: (urlOrOptions?: string | RTSPUrlOptions): RtpSession => {
          return new RtpSession(this, source, urlOrOptions);
        },
        createFmp4Session: (urlOrOptions?: string | RTSPUrlOptions): Fmp4Session => {
          return new Fmp4Session(this, source, urlOrOptions);
        },
      };
    });
  }

  public async init(): Promise<void> {
    this.closeProxy = await this.proxy.registerHandler(this.namespaces.cameraControllerRpc, this, {
      isolatedConnection: true,
      concurrency: { snapshot: SNAPSHOT_CONCURRENCY, snapshotWithMeta: SNAPSHOT_CONCURRENCY },
    });
    await this.sensorController.init();

    this.pauses.sync(this.camera);

    const { detectionEventSubject, activitySubject } = NamespaceManager.detectionEventNamespaces(this.id);
    this.detectionEventUnsub = await this.proxy.subscribe<DetectionEventMessage>(detectionEventSubject, (msg) => {
      this.#detectionEventSubject.next({ type: msg.type, event: msg.data });
    });
    this.activityUnsub = await this.proxy.subscribe<CameraActivity>(activitySubject, (activity) => {
      this.activityState.next(activity);
    });

    if (this.disabled) {
      this.logger.log('Camera is disabled — skipping preload, auto-refresh, and stream startup');
      this.stopAllPreloads();
      return;
    }

    if (!this.pluginInfo) {
      await this.initialPreload();
      this.cameraState.next(true);
    }

    this.startAutoRefresh();
    this.reconcilePreloads();
  }

  public removePluginSensors(pluginId: string): void {
    this.sensorController.unassignPluginSensors(pluginId);
  }

  public getSensorByType(sensorType: SensorType): StoredSensorData | undefined {
    return this.sensorController.getSensorByTypeInternal(sensorType)?.data;
  }

  public createStorage<T extends Record<string, any> = Record<string, any>>(): DeviceStorage<T> {
    throw new Error('Method not implemented.');
  }

  public async implement(): Promise<void> {
    throw new Error('Method not implemented.');
  }

  @RPCMethod
  public onActivity(callback: (activity: CameraActivity) => void | Promise<void>): () => void {
    const viewer = callerIsViewer();
    let sent = '';
    const send = () => {
      const activity = viewer && this.cameraSubject.getValue().privacy.enabled ? NO_ACTIVITY : this.activityState.getValue();
      const key = JSON.stringify(activity);
      if (key === sent) return;
      sent = key;
      Promise.resolve(callback(activity)).catch(() => {});
    };
    const activity = this.activityState.subscribe(send);
    const privacy = viewer ? this.cameraSubject.subscribe(send) : undefined;
    return () => {
      activity.dispose();
      privacy?.dispose();
    };
  }

  @RPCMethod
  public async connect(): Promise<void> {
    this.cameraState.next(true);
  }

  @RPCMethod
  public async disconnect(): Promise<void> {
    this.cameraState.next(false);
  }

  @RPCMethod
  public async setSourceAvailable(sourceId: string, available: boolean): Promise<void> {
    await new CamerasService().setSourceAvailable(this.id, sourceId, available);
  }

  @RPCMethod
  public async setPipCamera(nativeId: string | undefined): Promise<void> {
    await new CamerasService().setPipCamera(this.id, nativeId);
  }

  @RPCMethod
  public async snapshot(sourceId: string, forceNew?: boolean, preferNative?: boolean): Promise<ArrayBuffer | undefined> {
    if (this.privacy.enabled) return privacyPlaceholder();
    if (this.disabled && callerIsViewer()) return undefined;
    return this.takeSnapshot(sourceId, forceNew, preferNative);
  }

  @RPCMethod
  public async detectionSnapshot(sourceId: string): Promise<ArrayBuffer | undefined> {
    return this.takeSnapshot(sourceId, true, true);
  }

  @RPCMethod
  public async snapshotWithMeta(sourceId: string, forceNew?: boolean, knownFetchedAt?: number, options?: SnapshotRequestOptions): Promise<SnapshotWithMeta | undefined> {
    const calledAt = Date.now();
    const data = await this.snapshot(sourceId, forceNew);
    if (!data) return undefined;

    const stored = this.snapshots.get(sourceId);
    if (stored?.data !== data) return { data, ageMs: 0 };

    const ageMs = Math.max(0, Date.now() - stored.fetchedAt);
    if (!forceNew && knownFetchedAt !== undefined && stored.fetchedAt === knownFetchedAt) {
      return { notModified: true, fetchedAt: stored.fetchedAt, ageMs };
    }
    // the caller gets this picture with the push this call set off
    if (options?.receivesPushes && this.snapshots.pushedSince(sourceId, stored.fetchedAt, calledAt)) {
      return { pushed: true, fetchedAt: stored.fetchedAt, ageMs };
    }

    return { data: options?.variant === 'card' ? await this.cardOf(stored) : data, ageMs, fetchedAt: stored.fetchedAt };
  }

  @RPCMethod
  public async streamUrl(sourceId: string): Promise<string | undefined> {
    return this.cameraDeviceProxy?.streamUrl?.(sourceId);
  }

  @RPCMethod
  public async talkUrl(sourceId: string): Promise<string | undefined> {
    return this.cameraDeviceProxy?.talkUrl?.(sourceId);
  }

  @RPCMethod
  public async probeStream(sourceId: string, _probeConfig?: ProbeConfig, refresh = false): Promise<ProbeStream | undefined> {
    const cameraSource = this.sources.find((source) => source._id === sourceId);
    if (!cameraSource) {
      return;
    }

    const src = createSourceName(this.name, cameraSource.name);

    if (!refresh) {
      const current = this.applyOffers(sourceId, this.go2rtcState.offers(src));
      if (current && !this.talkCodecUnknown(sourceId, current)) {
        return current;
      }
    }

    try {
      const { offers } = await PromiseTimeout(this.go2rtcApi.streamsRoute.probeStreamSource({ src }, PRELOAD_KINDS), COLD_PROBE_TIMEOUT_MS);
      this.go2rtcState.rememberOffers(src, offers);
      const probed = this.applyOffers(sourceId, offers);
      if (probed) {
        return probed;
      }
    } catch (err) {
      this.logger.error('Error while probing stream source', err.message.split('\n')[0]);
    }

    return this.applyOffers(sourceId, this.go2rtcState.offers(src));
  }

  @RPCMethod
  public async getStreamStatus(sourceId: string): Promise<string> {
    const source = this.cameraObject.sources.find((s) => s._id === sourceId);
    if (!source) return 'idle';
    return this.go2rtcState.get(createSourceName(this.name, source.name))?.status ?? 'idle';
  }

  @RPCMethod
  public async getVideoBitrate(sourceId: string): Promise<VideoBitrate> {
    return this.sourceBitrates.videoBitrate(sourceId);
  }

  @RPCMethod
  public async refreshStates(): Promise<RefreshedStates> {
    return {
      camera: this.camera,
      cameraState: this.connected,
      frameWorkerState: this.frameWorker.status === PLUGIN_STATUS.STARTED,
      sensorStates: this.sensorController.getStatesForCamera(callerAccess()),
      stateSubject: true,
      viewerStateSubject: true,
    };
  }

  public getSensors(): SensorLike[] {
    return this.sensorController.getAllSensors();
  }

  public getSensor(sensorId: string): SensorLike | undefined {
    return this.sensorController.getSensor(sensorId, { activatedOnly: true });
  }

  public getSensorsByType(type: SensorType): SensorLike[] {
    return this.sensorController.getSensorsByType(type);
  }

  public async addSensor<T extends object>(sensor: Sensor<T>): Promise<void> {
    const registry = inject('sensorRegistry');
    const sensorJSON = sensor.toJSON();
    sensorJSON.nativeId ??= `${this.id}:${sensor.type}:${sensor.name}`;
    registry.registerSensor(sensorJSON, sensor.pluginId ?? '', { assignCameraId: this.id });
  }

  public async removeSensor(sensorId: string): Promise<void> {
    const registry = inject('sensorRegistry');
    registry.unregisterSensor(sensorId);
  }

  public updateCamera(updatedCamera: Camera): void {
    super.updateCamera(updatedCamera);
  }

  public updateFrameWorkerState(state: boolean): void {
    super.updateFrameWorkerState(state);
  }

  public updateSensorState(sensorId: string, type: SensorType, addedOrRemoved: 'added' | 'removed'): void {
    if (addedOrRemoved === 'added') {
      this.#sensorAddedSubject.next({ sensorId, sensorType: type });
    } else {
      this.#sensorRemovedSubject.next({ sensorId, sensorType: type });
    }
  }

  public async cleanup(): Promise<void> {
    this.go2rtcState.off('stream', this.handleStreamState);
    this.go2rtcState.off('snapshot', this.handleStreamSnapshot);
    this.pauses.dispose();
    this.stopAutoRefresh();
    this.snapshots.dispose();
    this.detectionEventUnsub?.();
    this.activityUnsub?.();
    this.snapshotPrivacy.dispose();
    await this.frameWorker.destroy();
    await this.sensorController.destroy();
    this.removeAllListeners();
    this.unsubscribe();
    await this.closeProxy?.();
  }

  public async stop(): Promise<void> {
    this.initialized.next(false);
    await this.cleanup();
    this.loggerService.removeCameraLogger(this.id);
    this.triggerProxyEvent('removed');
  }

  public storageProxy(pluginId: string): Promisify<DeviceStorage> {
    const namespaces = NamespaceManager.pluginCameraNamespaces(pluginId, this.id);
    return this.proxy.createProxy<DeviceStorage>(namespaces.cameraStorageRpc);
  }

  public sensorStorageProxy(pluginId: string, sensorId: string): Promisify<DeviceStorage> {
    const namespaces = NamespaceManager.pluginSensorNamespaces(pluginId, sensorId);
    return this.proxy.createProxy<DeviceStorage>(namespaces.sensorStorageRpc);
  }

  private get pluginSnapshotProxy(): Promisify<CameraDeviceInterface & Partial<CameraImplementation>> | undefined {
    const namespace = this.pluginCameraImplRpc;
    return namespace ? this.proxy.createProxy<CameraDeviceInterface & Partial<CameraImplementation>>(namespace, { noResponderRetry: { maxRetries: 0 } }) : undefined;
  }

  private get pluginCameraImplRpc(): string | undefined {
    const pluginId = this.camera.pluginInfo?.id;
    return pluginId ? NamespaceManager.pluginCameraNamespaces(pluginId, this.id).cameraImplRpc : undefined;
  }

  private async onDisabled(): Promise<void> {
    this.logger.log('Camera disabled — stopping FrameWorker, preloads, and auto-refresh');
    this.stopAutoRefresh();
    await this.frameWorker.close();
    await this.stopAllPreloads();
  }

  private async onSnoozed(): Promise<void> {
    this.logger.log('Camera snoozed — stopping FrameWorker (detections paused)');
    await this.frameWorker.close();
  }

  private async onUnsnoozed(): Promise<void> {
    this.logger.log('Camera unsnoozed — resuming detections');
    this.frameWorker.start();
  }

  private async onEnabled(): Promise<void> {
    this.logger.log('Camera enabled — resuming preloads, auto-refresh, and stream startup');

    if (!this.pluginInfo) {
      await this.initialPreload();
      if (!this.connected) {
        this.cameraState.next(true);
      }
    }

    this.startAutoRefresh();
    this.reconcilePreloads();

    this.frameWorker.start();
  }

  private async initialPreload(): Promise<void> {
    for (const source of this.sources) {
      if (!source.hotMode) continue;
      try {
        const sourceName = createSourceName(this.name, source.name);
        await this.go2rtcApi.streamsRoute.addPreloadStream({ src: sourceName }, PRELOAD_KINDS);
      } catch {
        // go2rtc may not be ready yet
      }
    }
  }

  private reconcilePreloads(): void {
    for (const source of this.cameraObject.sources) {
      this.reconcilePreload(source, this.go2rtcState.get(createSourceName(this.name, source.name)));
    }
  }

  private async reconcilePreload(source: CameraInput, state: Go2RtcStreamState | undefined): Promise<void> {
    if (!state || !this.connected || this.disabled) return;

    const src = createSourceName(this.name, source.name);
    const preloaded = state.preload !== null;
    if (Boolean(source.hotMode) === preloaded || this.preloadsInFlight.has(src)) return;

    this.preloadsInFlight.add(src);
    try {
      if (source.hotMode) {
        this.logger.debug(`Preloading source "${source.name}" for camera "${this.name}"`);
        await this.go2rtcApi.streamsRoute.addPreloadStream({ src }, PRELOAD_KINDS);
      } else {
        this.logger.debug(`Stopping preload for source "${source.name}" for camera "${this.name}"`);
        await this.go2rtcApi.streamsRoute.deletePreloadStream({ src });
      }
    } catch {
      // retried with the next state of this stream
    } finally {
      this.preloadsInFlight.delete(src);
    }
  }

  private applyStreamState(source: CameraInput, state: Go2RtcStreamState | undefined): void {
    this.applyOffers(source._id, this.go2rtcState.offers(createSourceName(this.name, source.name)));
    this.reconcilePreload(source, state);
  }

  private async stopAllPreloads(): Promise<void> {
    for (const source of this.sources) {
      try {
        const src = createSourceName(this.name, source.name);
        const preloadInfo = await this.go2rtcApi.streamsRoute.getPreloadStream({ src });
        if (preloadInfo.status === 'started') {
          this.logger.debug(`Stopping preload for source "${source.name}" (camera disabled)`);
          await this.go2rtcApi.streamsRoute.deletePreloadStream({ src });
        }
      } catch {
        // ignore
      }
    }
  }

  private startAutoRefresh(): void {
    this.stopAutoRefresh();

    const settings = this.snapshotSettings;
    if (settings.mode !== 'interval') return;

    const interval = Math.max(10, Math.min(3600, settings.interval)) * 1000;

    this.logger.debug(`Starting snapshot auto-refresh with interval ${settings.interval}s`);

    this.autoRefreshInterval = setInterval(async () => {
      if (this.disabled || !this.connected) return;

      const source = this.snapshotSource;
      if (!source) return;

      try {
        await this.snapshot(source._id, true);
      } catch (error: any) {
        this.logger.debug('Auto-refresh snapshot failed:', error.message);
      }
    }, interval);
  }

  private stopAutoRefresh(): void {
    if (this.autoRefreshInterval) {
      clearInterval(this.autoRefreshInterval);
      this.autoRefreshInterval = undefined;
    }
  }

  private async takeSnapshot(sourceId: string, forceNew?: boolean, preferNative?: boolean): Promise<ArrayBuffer | undefined> {
    if (!forceNew) {
      const stored = this.snapshots.serve(sourceId, this.snapshotSettings, sourceId === this.snapshotSource?._id);
      if (stored) return stored;
    }

    const source = this.sources.find((source) => source._id === sourceId);
    if (!source) {
      throw new Error('Source not found');
    }

    const key = `${sourceId}|${preferNative ? 1 : 0}`;
    const running = forceNew ? undefined : this.snapshotsInFlight.get(key);
    if (running) return running;

    const fetching = this.fetchSnapshot(source, forceNew, preferNative);
    this.snapshotsInFlight.set(key, fetching);
    try {
      return await fetching;
    } finally {
      if (this.snapshotsInFlight.get(key) === fetching) this.snapshotsInFlight.delete(key);
    }
  }

  private async fetchSnapshot(source: CameraDeviceSource, forceNew?: boolean, preferNative?: boolean): Promise<ArrayBuffer | undefined> {
    const storeSnapshot = async (s: CameraDeviceSource, data: ArrayBuffer): Promise<ArrayBuffer | undefined> => {
      const masked = await this.snapshotPrivacy.apply(data);
      // a picture taken in privacy mode or of a disabled camera reaches no client
      if (masked && masked.byteLength > 0 && !this.privacy.enabled && !this.disabled) {
        this.snapshots.set(s._id, masked, Date.now(), s._id === this.snapshotSource?._id);
      }

      return masked;
    };

    const fetchSnapshotFromSource = async (s: CameraDeviceSource): Promise<ArrayBuffer | undefined> => {
      try {
        const sourceName = createSourceName(this.name, s.name);
        const snapshot = await this.go2rtcApi.snapshotRoute.jpeg({ src: sourceName, ...(forceNew ? { gop: 0 as const } : {}) });
        if (snapshot.byteLength === 0) {
          return snapshot;
        }

        return await storeSnapshot(s, snapshot);
      } catch (error) {
        if (error.name === 'AbortError' || error.message?.includes('aborted')) {
          this.logger.debug('Snapshot request timed out for', this.name);
        } else {
          this.logger.error('Error while fetching snapshot:', error.message);
        }
      }
    };

    const fetchSnapshotFromPlugin = async (s: CameraDeviceSource): Promise<ArrayBuffer | undefined> => {
      try {
        const pluginSnapshot = await this.pluginSnapshotProxy?.snapshot?.(s._id, forceNew);
        if (pluginSnapshot && pluginSnapshot.byteLength > 0) {
          return await storeSnapshot(s, pluginSnapshot);
        }
      } catch {
        // fall back to go2rtc
      }
    };

    const designatedSnapshotSource = source.role === 'snapshot' || source.useForSnapshot;

    if (preferNative || !designatedSnapshotSource) {
      const pluginSnapshot = await fetchSnapshotFromPlugin(source);
      if (pluginSnapshot) {
        return pluginSnapshot;
      }
    }

    const snapshot = await fetchSnapshotFromSource(source);
    if (snapshot && snapshot.byteLength > 0) {
      return snapshot;
    }

    if (designatedSnapshotSource) {
      const fallback = [this.lowResolutionSource, this.midResolutionSource, this.highResolutionSource].find((s) => s && s._id !== source._id);
      return fallback ? fetchSnapshotFromSource(fallback) : snapshot;
    }

    return snapshot;
  }

  private announceSnapshot(sourceId: string, entry: StoredSnapshot): void {
    // only browser cards read the pushed picture, the others fetch the one they need
    this.cardOf(entry).then((snapshot) => this.triggerProxyEvent('snapshot:updated', { sourceId, snapshot, fetchedAt: entry.fetchedAt }));
    emitInternalEvent('camera:snapshot:updated', { cameraId: this.id, cameraName: this.name });
  }

  private cardOf(entry: StoredSnapshot): Promise<ArrayBuffer> {
    entry.card ??= scaleJpeg(entry.data, CARD_WIDTH, CARD_QUALITY).then(
      (card) => card ?? entry.data,
      (error) => {
        this.logger.debug(`Could not scale the snapshot of camera "${this.name}": ${error.message}`);
        return entry.data;
      },
    );
    return entry.card;
  }

  private async remaskSnapshots(): Promise<void> {
    const preferred = this.snapshotSource?._id;
    for (const [sourceId, entry] of this.snapshots.list()) {
      const masked = await this.snapshotPrivacy.apply(entry.data);
      if (!masked || masked.byteLength === 0) {
        this.snapshots.delete(sourceId);
      } else if (masked !== entry.data) {
        // a new stamp, so a client holding the unmasked picture never gets it confirmed as current
        this.snapshots.set(sourceId, masked, entry.fetchedAt + 1, sourceId === preferred);
      }
    }
  }

  private subscribeToCameraState(): Disposable {
    return this.cameraState
      .pipe(
        pairwise(),
        filter(([oldState, newState]) => oldState !== newState),
      )
      .subscribe(([, newState]) => {
        this.logger.log(`Camera ${newState ? 'connected' : 'disconnected'}`);
        this.triggerProxyEvent('cameraState', newState);

        if (newState && !this.disabled) {
          this.reconcilePreloads();
        }

        emitInternalEvent(newState ? 'camera:connected' : 'camera:disconnected', { cameraId: this.id, cameraName: this.name });
      });
  }

  private subscribeToFrameWorkerState(): Disposable {
    return this.frameWorkerState
      .pipe(
        pairwise(),
        filter(([oldState, newState]) => oldState !== newState),
      )
      .subscribe(([oldState, newState]) => {
        this.logger.log(`FrameWorker ${newState ? 'started' : 'stopped'}`);
        this.triggerProxyEvent('frameWorkerState', newState);
        if (!newState) this.activityState.next(NO_ACTIVITY);

        emitInternalEvent(newState ? 'camera:frameworker:started' : 'camera:frameworker:stopped', { cameraId: this.id, cameraName: this.name });

        this.sensorController.onFrameWorkerStateChanged(oldState, newState);
      });
  }

  private applyOffers(sourceId: string, offers: Go2RTCOffers | undefined): ProbeStream | undefined {
    const streamInfo = streamInfoFromOffers(offers);
    if (!streamInfo || !offers) {
      return undefined;
    }

    this.applySourceCodec(sourceId, offers);

    return streamInfo;
  }

  private talkCodecUnknown(sourceId: string, probe: ProbeStream): boolean {
    if (probe.audio.some((audio) => audio.direction === 'recvonly')) {
      return false;
    }
    const camera = inject('dbs').camerasDB.get(this.id);
    return camera?.sources.find((s) => s._id === sourceId)?.urls.some(isTalkUrl) ?? false;
  }

  private applySourceCodec(sourceId: string, offers: Go2RTCOffers): void {
    const known = getSourceCodecInfo(sourceId);
    const native = (codecs: Go2RTCOfferCodec[]): Go2RTCOfferCodec[] => codecs.filter((codec) => codec.native);

    const videoCodecs = [...new Set(native(offers.video).flatMap((codec) => sdkVideoCodec(codec.codec) ?? []))];
    const audioCodecs = [...new Set(native(offers.audio).flatMap((codec) => sdkAudioCodec(codec.codec) ?? []))];

    const info: SourceCodecInfo = {
      videoCodec: videoCodecs.length > 1 ? known?.videoCodec : videoCodecs[0],
      audioCodecs: audioCodecs.length ? audioCodecs : undefined,
      // also for a codec the sdk has no name for, a consumer that can't take it transcodes it
      hasAudio: native(offers.audio).length ? true : undefined,
      backchannelAudioCodec: native(offers.backchannel?.codecs ?? []).flatMap((codec) => sdkAudioCodec(codec.codec) ?? [])[0],
    };
    if (isEqual(known, info, true)) return;

    setSourceCodecInfo(sourceId, info);

    const camera = this.cameraObject;
    const source = camera.sources.find((s) => s._id === sourceId);
    if (!source) return;

    for (const key of SOURCE_CODEC_KEYS) {
      if (info[key] === undefined) {
        delete source[key];
      } else {
        Object.assign(source, { [key]: info[key] });
      }
    }
    this.updateCamera(camera);
  }

  private subscribeToCameraChanges(): Disposable {
    return this.cameraSubject
      .pipe(
        pairwise(),
        filter(([oldCamera, newCamera]) => !isEqual(oldCamera, newCamera, true)),
      )
      .subscribe(([oldCamera, newCamera]) => {
        this.applyChange('update event', () => this.triggerProxyEvent('updated', newCamera));

        const watchedProps = [
          'name',
          'room',
          'sources',
          'detectionSettings',
          'ptzAutotrack',
          'recordingSettings',
          'notificationSettings',
          'zones',
          'frameWorkerSettings',
          'interfaceSettings',
          'privacy',
        ] as const;

        for (const prop of watchedProps) {
          if (!isEqual((oldCamera as any)[prop], (newCamera as any)[prop], true)) {
            emitInternalEvent('camera:property:changed', { cameraId: this.id, cameraName: this.name, property: prop });
          }
        }

        if (!isEqual(oldCamera.zones?.privacy, newCamera.zones?.privacy, true) || oldCamera.zones?.privacyFallback !== newCamera.zones?.privacyFallback) {
          this.applyChange('privacy zones', () => {
            this.snapshotPrivacy.update(newCamera.zones);
            return this.remaskSnapshots();
          });
        }

        if (!isEqual(oldCamera.sources, newCamera.sources, true)) {
          this.applyChange('sources', () => this.snapshots.retain(newCamera.sources.map((source) => source._id)));
        }

        if (oldCamera.name !== newCamera.name) {
          (this.logger as Logger).prefix = newCamera.name;
        }

        if (oldCamera.disabled !== newCamera.disabled) {
          this.applyChange(newCamera.disabled ? 'disable' : 'enable', () => (newCamera.disabled ? this.onDisabled() : this.onEnabled()));
        }

        if (!newCamera.disabled && oldCamera.disabled === newCamera.disabled && !isEqual(oldCamera.sources, newCamera.sources, true)) {
          this.applyChange('preloads', () => this.reconcilePreloads());
        }

        this.applyChange('pause end', () => this.pauses.sync(newCamera));

        if (oldCamera.privacy.enabled !== newCamera.privacy.enabled) {
          emitInternalEvent('camera:snapshot:updated', { cameraId: this.id, cameraName: this.name });
          if (oldCamera.privacy.since !== undefined && !newCamera.privacy.enabled) {
            recordPrivacySpan(this.id, oldCamera.privacy.since, Date.now()).catch((error) => this.logger.warn(`Could not keep the privacy span: ${error.message}`));
          }
        }

        const paused = detectionPaused(newCamera);
        if (detectionPaused(oldCamera) !== paused) {
          this.applyChange(paused ? 'snooze' : 'unsnooze', () => (paused ? this.onSnoozed() : this.onUnsnoozed()));
        }

        if (!newCamera.disabled) {
          const oldSettings = oldCamera.snapshotSettings;
          const newSettings = newCamera.snapshotSettings;
          if (oldSettings.mode !== newSettings.mode || oldSettings.interval !== newSettings.interval) {
            this.applyChange('snapshot settings', () => this.startAutoRefresh());
          }
        }
      });
  }

  private applyChange(change: string, apply: () => unknown): void {
    const failed = (error: unknown) => this.logger.error(`Failed to apply the ${change} change:`, error);

    try {
      const result = apply();
      if (result instanceof Promise) {
        result.catch(failed);
      }
    } catch (error) {
      failed(error);
    }
  }

  private readonly handleStreamState = (name: string, state: Go2RtcStreamState | undefined): void => {
    const source = this.cameraObject.sources.find((s) => createSourceName(this.name, s.name) === name);
    if (source) {
      this.applyStreamState(source, state);
    }
  };

  private readonly handleStreamSnapshot = (): void => {
    for (const source of this.cameraObject.sources) {
      this.applyStreamState(source, this.go2rtcState.get(createSourceName(this.name, source.name)));
    }
  };

  private triggerProxyEvent(stateName: 'removed'): void;
  private triggerProxyEvent(stateName: 'updated', data: Camera): void;
  private triggerProxyEvent(stateName: 'cameraState' | 'frameWorkerState', data: boolean): void;
  private triggerProxyEvent(stateName: 'snapshot:updated', data: SnapshotUpdatedEvent): void;
  private triggerProxyEvent(stateName: CameraDeviceListenerMessagePayload['type'], data?: Camera | boolean | SnapshotUpdatedEvent): void {
    this.proxy.publish(this.namespaces.cameraSubject, { type: stateName, data });
    if (stateName !== 'snapshot:updated') {
      this.proxy.publish(this.namespaces.cameraStateSubject, { type: stateName, data });
    }
  }
}
