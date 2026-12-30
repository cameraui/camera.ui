import { PromiseTimeout } from '@camera.ui/common/utils';
import { isNoRespondersError } from '@camera.ui/rpc';
import { SensorType } from '@camera.ui/sdk';

import { NamespaceManager } from '../../rpc/namespaces.js';
import { detectionRecord } from './debug/detection-record.js';
import { EVENT_THUMB_MAX_WIDTH } from './event-thumbnailer.js';
import { faceRead } from './event-trace.js';
import { faceNote, faceParent, facePx, FaceTrackNames, setFaceNote, stillOwner, votesOnReads } from './face-tracks.js';
import { directionBetween, MOMENT_QUALITY, momentFormat, momentWindow } from './moment-crop.js';
import { MIN_PLATE_LENGTH, normalizePlateText } from './plate-vote.js';
import { hasSecondaryModelSpec, isVideoInputSpec } from './plugin-registry.js';
import { SideQueue } from './side-queue.js';
import { DETECT_TIMEOUT_MS, ensureDetectionBoxes, FULL_FRAME_BOX } from './types.js';

import type { Logger } from '@camera.ui/common/logger';
import type { Promisify, RPCClient } from '@camera.ui/rpc';
import type { WorldObject } from '@camera.ui/rust-postprocessor';
import type { BoundingBox, ClassifierResult, Detection, FaceResult, LicensePlateResult, ModelSpec, Point, TrackedDetection, VideoFrameData } from '@camera.ui/sdk';
import type { Frame } from 'node-av/lib';
import type { CoreManagerInterface } from '../../rpc/interfaces/core.js';
import type { CroppedRegion, DetectionResults, DetectionThumbnail, ServerFaceDetection, TrainingSuggestion } from '../../rpc/interfaces/detection.js';
import type { DetectionCoordinator } from './detection-coordinator.js';
import type { DetectionPipeline, PipelineResult } from './detection-pipeline.js';
import type { TrackedClassifierDetection, TrackedClipEmbedding, TrackedFaceDetection, TrackedLicensePlateDetection } from './event-manager.js';
import type { TraceFaceRead, TraceReadFrame } from './event-trace.js';
import type { FaceAttempt, FaceNote, FaceWorld } from './face-tracks.js';
import type { ConsumerSpec, CropFit, FrameScaler, ScaleTarget } from './frame-scaler.js';
import type { CropWindow } from './moment-crop.js';
import type { PerfTracker } from './perf-tracker.js';
import type { PluginRegistry, RegisteredPlugin } from './plugin-registry.js';

const SECONDARY_CONSUMERS: { type: SensorType; key: string; fit: CropFit }[] = [
  { type: SensorType.Face, key: 'face', fit: 'expand' },
  { type: SensorType.LicensePlate, key: 'lpd', fit: 'stretch' },
];

interface FaceMatch {
  identity?: string;
  score?: number;
  closest?: string;
  closestScore?: number;
  runnerUp?: string;
  runnerUpScore?: number;
}

interface NvrFaceMatcher {
  matchFaces(embeddings: number[][], embeddingModel: string, sensitivity: string): Promise<(FaceMatch | null)[]>;
  matchFacesNearest?(embeddings: number[][], embeddingModel: string, sensitivity: string): Promise<(FaceMatch | null)[]>;
  onFaceDeleted(callback: (name: string) => void): Promise<() => void>;
}

const FACE_CROP_PADDING = 0.25;
const NEAREST_RETRY_MS = 10 * 60_000;
const EMBEDDED_TRACKS_MAX = 256;
const EMBEDDED_TRACK_IDLE_MS = 60_000;
const CLIP_EVERY_MS = 10_000;
const CLIP_AREA_FACTOR = 1.5;
const CLIP_TIMEOUT_MS = 5_000;
const FACE_TIMEOUT_MS = 5_000;
const CLIP_FULL_FRAME_KEY = 'full';
const PERSON_VECTORS_PER_TRACK = 3;
const PERSON_EVERY_MS = 2_000;
const MIN_PERSON_PX = 48;
const PERSON_TIMEOUT_MS = 5_000;

interface ClipTrack {
  at: number;
  area: number;
}

interface ClipJob {
  region: CroppedRegion;
  capturedAt: number;
}

interface PersonJob {
  region: CroppedRegion;
  trackId: number;
  capturedAt: number;
}

interface PersonTrack {
  at: number;
  taken: number;
}

interface FaceJob {
  face: TrackedFaceDetection;
  region: CroppedRegion;
  capturedAt: number;
  card?: { jpeg: Buffer; window: CropWindow; frameWidth: number; frameHeight: number };
  key: string;
  trigger: string;
  frame?: TraceReadFrame;
  px: number;
  attempt: FaceAttempt;
}

function triggeredBy(consumer: ConsumerSpec, label: string): boolean {
  return consumer.triggerLabels.length === 0 || consumer.triggerLabels.some((l) => l.toLowerCase() === label.toLowerCase());
}

export class SecondaryStage {
  private readonly faceNames = new FaceTrackNames();
  private readonly faceDeletedAt = new Map<string, number>();
  private nearestFailedAt = 0;
  private matchSensitivity?: string;
  private readonly clipTracks = new Map<string, ClipTrack>();
  private readonly clipQueue = new SideQueue<ClipJob>(
    (jobs) => this.runClip(jobs),
    CLIP_TIMEOUT_MS,
    (error) => {
      if (this.coordinator.running && !isNoRespondersError(error)) this.logger.error('CLIP detection error:', error);
    },
    (jobs) => {
      for (const _job of jobs) this.coordinator.vectorJobSettled();
    },
  );

  private readonly faceQueue = new SideQueue<FaceJob>(
    (jobs) => this.runFaces(jobs),
    FACE_TIMEOUT_MS,
    (error) => {
      if (this.coordinator.running && !isNoRespondersError(error)) this.logger.error('Face recognition error:', error);
    },
    (jobs) => {
      for (const job of jobs) {
        this.faceNames.markSettled(job.face, job.attempt);
        this.coordinator.vectorJobSettled();
      }
    },
  );

  private readonly personTracks = new Map<number, PersonTrack>();
  private readonly personQueue = new SideQueue<PersonJob>(
    (jobs) => this.runPersons(jobs),
    PERSON_TIMEOUT_MS,
    (error) => {
      if (this.coordinator.running && !isNoRespondersError(error)) this.logger.error('Person re-identification error:', error);
    },
    (jobs) => {
      for (const _job of jobs) this.coordinator.vectorJobSettled();
    },
  );

  private nvrProxy?: Promisify<NvrFaceMatcher>;
  private nvrProxyPromise?: Promise<Promisify<NvrFaceMatcher> | undefined>;
  private faceDeletes?: Promise<(() => void) | undefined>;
  private disposed = false;

  constructor(
    private readonly coordinator: DetectionCoordinator,
    private readonly plugins: PluginRegistry,
    private readonly pipeline: DetectionPipeline,
    private readonly frameScaler: FrameScaler,
    private readonly proxy: RPCClient,
    private readonly perf: PerfTracker,
    private readonly logger: Logger,
  ) {}

  public async detect(
    sourceFrame: Frame,
    scaler: FrameScaler,
    objectDetections: Detection[],
    results: DetectionResults,
    { stillPersons = [], stamp }: { stillPersons?: Detection[]; stamp?: TraceReadFrame } = {},
  ): Promise<void> {
    await this.queueClip(sourceFrame, scaler, objectDetections);
    await this.queuePersons(sourceFrame, scaler, objectDetections);
    const regionMap = await this.prepareSecondaryRegions(sourceFrame, scaler, objectDetections);
    await this.runAllSecondaries(regionMap, results, stillPersons);
    await this.recognizeFaces(sourceFrame, scaler, results, stamp);
    // doubts raised by reads that landed between ticks ride along with this one
    const doubt = this.faceNames.takeDoubts();
    if (doubt.length > 0) results.faceTrace = { ...results.faceTrace, doubt };
  }

  public async detectFullFrame(
    rawFrame: Frame,
    results: DetectionResults,
    { stamp, labels }: { stamp?: TraceReadFrame; labels: Detection['label'][] },
  ): Promise<Buffer | null> {
    // the scene vector takes the camera's label, a report without one gets no vector
    if (labels.length > 0) await this.queueFullFrameClip(rawFrame, labels[0]);
    const regionMap = await this.prepareFullFrameRegions(rawFrame, labels);

    if (regionMap.size > 0) {
      await this.runAllSecondaries(regionMap, results);
      await this.recognizeFaces(rawFrame, this.frameScaler, results, stamp);
    }

    try {
      return await this.frameScaler.frameToJPEG(rawFrame, EVENT_THUMB_MAX_WIDTH);
    } catch (error) {
      this.logger.debug('Full-frame scene thumbnail failed:', error);
      return null;
    }
  }

  public async findAttributes(
    frame: Frame,
    scaler: FrameScaler,
    parent: Detection,
  ): Promise<{ faces: TrackedFaceDetection[]; plates: { kept: TrackedLicensePlateDetection[]; weak: TrackedLicensePlateDetection[] } }> {
    const consumers = this.collectConsumers(false).filter(({ key }) => SECONDARY_CONSUMERS.some((consumer) => consumer.key === key));
    const regions = await this.prepareSecondaryRegions(frame, scaler, [parent], consumers);
    const facePlugin = this.plugins.get(SensorType.Face);
    const lpdPlugin = this.plugins.get(SensorType.LicensePlate);
    const faceRegions = regions.get('face');
    const plateRegions = regions.get('lpd');
    const faces = facePlugin && faceRegions ? await this.facesIn(facePlugin, faceRegions) : [];
    const plates = lpdPlugin && plateRegions ? await this.platesIn(lpdPlugin, plateRegions) : [];
    return { faces: this.pipeline.runNms(faces), plates: this.pipeline.splitPlates(this.pipeline.runNms(plates)) };
  }

  public async generateThumbnails(sourceFrame: Frame, scaler: FrameScaler, results: DetectionResults): Promise<DetectionThumbnail[]> {
    const thumbnails: DetectionThumbnail[] = [];
    const settings = this.coordinator.detectionSettings;

    if (results.face?.detections) {
      const faceMinConfidence = settings.face?.confidence ?? 0;
      const faces = results.face.detections.filter((d) => d.confidence >= faceMinConfidence);
      for (const [detection, jpeg] of await this.attributeCrops(sourceFrame, scaler, faces)) {
        detection.thumbnail ??= jpeg;
        thumbnails.push(this.attributeThumbnail(`face:${detection.identity ?? 'unknown'}`, detection, jpeg));
      }
    }

    if (results.licensePlate?.detections) {
      const plateMinConfidence = settings.licensePlate?.ocrConfidence ?? 0;
      const plateMinLength = settings.licensePlate?.minLength ?? MIN_PLATE_LENGTH;
      const plates = results.licensePlate.detections.filter((d) => {
        if (!d.plateText || normalizePlateText(d.plateText).length < plateMinLength) return false;
        return d.ocrConfidence === undefined || d.ocrConfidence >= plateMinConfidence;
      });
      for (const [detection, jpeg] of await this.attributeCrops(sourceFrame, scaler, plates)) {
        thumbnails.push(this.attributeThumbnail(`plate:${normalizePlateText(detection.plateText)}`, detection, jpeg));
      }
    }

    if (results.classifiers) {
      for (const classifierResult of Object.values(results.classifiers)) {
        const classifications = classifierResult.detections.filter((d) => d.subAttribute);
        for (const [detection, jpeg] of await this.attributeCrops(sourceFrame, scaler, classifications)) {
          // keyed by subAttribute, the label injectSegmentThumbnails looks up
          thumbnails.push(this.attributeThumbnail(`class:${detection.subAttribute}`, detection, jpeg));
        }
      }
    }

    return thumbnails;
  }

  public forgetUntrackedFaces(): void {
    this.faceNames.forgetUntracked();
  }

  public updateNvrRpc(namespace?: string): void {
    // a restarted NVR no longer knows the subscription
    this.stopFaceDeletes();
    if (namespace && this.nvrProxy) this.watchFaceDeletes(namespace);
  }

  public dispose(): void {
    this.disposed = true;
    this.stopFaceDeletes();
  }

  public deletedSince(name: string | undefined, at: number): boolean {
    return name !== undefined && at <= (this.faceDeletedAt.get(name) ?? -Infinity);
  }

  public noteWorld(result: PipelineResult, ptzEnded: boolean): void {
    const persons: FaceWorld['persons'] = [];
    for (const track of [...result.tracked, ...result.staticTracks]) {
      if (track.label === 'person' && track.trackId !== undefined) persons.push({ id: track.trackId, box: track.box, active: track.stationarySince === undefined });
    }
    const events = result.events.map(({ eventType, object }: { eventType: string; object: WorldObject & { farFromAnchor?: boolean } }) => ({
      id: object.trackId,
      kind: eventType,
      far: object.farFromAnchor,
    }));
    this.faceNames.noteWorld({ events, persons, reassociated: result.reassociated }, ptzEnded);
  }

  private async attributeCrops<T extends { box: BoundingBox; parentBox?: BoundingBox }>(
    sourceFrame: Frame,
    scaler: FrameScaler,
    detections: T[],
  ): Promise<[T, Buffer, CropWindow][]> {
    const format = momentFormat('card');
    const crops: [T, Buffer, CropWindow][] = [];

    for (const detection of detections) {
      const hint = detection.parentBox ? directionBetween(detection.box, detection.parentBox) : undefined;
      const window = momentWindow({ subject: detection.box, hint }, sourceFrame.width, sourceFrame.height, format);
      if (!window) continue;
      try {
        const jpeg = await scaler.cropWindowToJPEG(sourceFrame, window, format.width, format.height, MOMENT_QUALITY);
        if (jpeg) crops.push([detection, jpeg, window]);
      } catch (error) {
        this.logger.debug('Attribute crop failed:', error);
      }
    }

    return crops;
  }

  private attributeThumbnail(label: string, detection: { box: BoundingBox; confidence: number }, jpeg: Buffer): DetectionThumbnail {
    const thumbnail: DetectionThumbnail = {
      label,
      score: detection.confidence,
      jpeg,
      area: detection.box.width * detection.box.height,
      onEdge: this.isOnEdge(detection.box),
    };
    detectionRecord.attributeCandidate(label, { score: thumbnail.score, area: thumbnail.area, onEdge: thumbnail.onEdge, box: detection.box }, jpeg);
    return thumbnail;
  }

  private async runAllSecondaries(regionMap: Map<string, CroppedRegion[]>, results: DetectionResults, stillPersons: Detection[] = []): Promise<void> {
    await Promise.allSettled([
      this.runSecondaryDetection(SensorType.Face, results, () => this.runFaceDetection(regionMap.get('face') ?? [], results, stillPersons)),
      this.runSecondaryDetection(SensorType.LicensePlate, results, () => this.runLicensePlateDetection(regionMap.get('lpd') ?? [], results)),
      this.runSecondaryDetection(SensorType.Classifier, results, () => this.runClassifierDetections(regionMap)),
    ]);

    if (results.face?.detections.length) {
      const embedPlugin = this.plugins.get(SensorType.FaceEmbedder);
      results.faceEmbeddingModel = (embedPlugin?.modelSpec as ModelSpec | undefined)?.embeddingModel;
    }
  }

  private async recognizeFaces(sourceFrame: Frame, scaler: FrameScaler, results: DetectionResults, stamp: TraceReadFrame | undefined): Promise<void> {
    if (!results.face?.detections.length) return;
    // a changed threshold applies on this tick, not with the next read
    this.syncMatchSensitivity();
    await this.queueFaces(sourceFrame, scaler, results.face.detections, stamp);
    this.faceNames.carry(results.face.detections);
  }

  private async queueFaces(sourceFrame: Frame, scaler: FrameScaler, faces: ServerFaceDetection[], stamp: TraceReadFrame | undefined): Promise<void> {
    const plugin = this.plugins.get(SensorType.FaceEmbedder);
    const spec = plugin?.modelSpec as ModelSpec | undefined;
    const input = spec && isVideoInputSpec(spec.input) ? spec.input : undefined;
    if (!input) return;

    for (const face of this.faceNames.turns(faces)) {
      const key = this.faceNames.key(face);
      // faces without a person of their own keep the timed pace
      const trigger = key.startsWith('u') ? this.faceNames.wantsVector(face, sourceFrame) : this.faceNames.wantsRead(face, sourceFrame);
      if (!trigger) continue;

      const scaled = await scaler.cropAndScaleMulti(
        sourceFrame,
        face,
        // a stretched face drifts from its enrolled picture (cosine p10 0.35 stretched, 0.60 square)
        [{ key: 'faceEmbed', width: input.width, height: input.height, format: input.format, fit: 'expand' }],
        FACE_CROP_PADDING,
      );
      const region = scaled.get('faceEmbed');
      if (!region) continue;

      const [crop] = await this.attributeCrops(sourceFrame, scaler, [face]);
      const card = crop ? { jpeg: crop[1], window: crop[2], frameWidth: sourceFrame.width, frameHeight: sourceFrame.height } : undefined;

      const attempt = this.faceNames.markAttempt(face, sourceFrame);
      const px = Math.round(facePx(face, sourceFrame));
      const job: FaceJob = { face: { ...(face as TrackedFaceDetection) }, region, capturedAt: Date.now(), card, key, trigger, frame: stamp, px, attempt };
      if (!this.faceQueue.push(key, job)) this.coordinator.vectorJobStarted();
    }
  }

  private async runFaces(jobs: FaceJob[]): Promise<void> {
    const plugin = this.plugins.get(SensorType.FaceEmbedder);
    if (!plugin || !this.coordinator.running) return;

    const started = Date.now();
    const embedded = await plugin.proxy.embedFaces(jobs.map((job, index) => ({ ...job.region.frame, id: String(index) })));
    this.perf.faceEmbedMs += Date.now() - started;
    this.perf.faceEmbedCount += jobs.length;

    const faces: TrackedFaceDetection[] = [];
    for (let i = 0; i < jobs.length; i++) {
      const { face, region, card, attempt } = jobs[i];
      const { embedding, landmarks, quality } = embedded[i] ?? {};
      if (!embedding?.length) {
        this.faceNames.markEmpty(face, attempt);
        continue;
      }

      face.embedding = embedding;
      face.quality = quality;
      face.landmarks = landmarks?.map((point) => this.cropPointToFrame(point, region));
      if (card) {
        face.thumbnail = card.jpeg;
        face.thumbnailLandmarks = face.landmarks?.map((point): Point => [
          (point[0] * card.frameWidth - card.window.x) / card.window.width,
          (point[1] * card.frameHeight - card.window.y) / card.window.height,
        ]);
      }
      faces.push(face);
    }

    const failed = await this.resolveFaceIdentities(faces);
    const reads: TraceFaceRead[] = [];
    for (let i = 0; i < jobs.length; i++) {
      const { face, capturedAt, key, trigger, frame, px, attempt } = jobs[i];
      const context = { frame, trigger, key, px, quality: embedded[i]?.quality };
      if (!embedded[i]?.embedding?.length) {
        reads.push(faceRead(face, capturedAt, undefined, { ...context, empty: true }));
        continue;
      }
      // matched before the person was deleted
      if (this.deletedSince(face.identity, capturedAt)) {
        face.identity = undefined;
        face.matchScore = undefined;
      }
      face.matched = face.identity;
      const outcome = failed ? this.faceNames.markFailed(face, attempt) : this.faceNames.markVector(face, attempt, trigger);
      const tracked = key.startsWith('t');
      // also in doubt or unanswered, so the read lands in its epoch's slot instead of unknown
      if (tracked) face.identity = this.deletedSince(outcome.name, capturedAt) ? undefined : outcome.name;
      const note: FaceNote = { key };
      if (face.identity) note.source = tracked ? 'track' : key.startsWith('s') ? 'own' : 'single';
      if (outcome.epoch !== undefined) note.epoch = outcome.epoch;
      const shared = faceNote(face)?.shared;
      if (shared !== undefined) note.shared = shared;
      setFaceNote(face, note);
      if (failed) {
        const { empty: _empty, ...read } = faceRead(face, capturedAt, undefined, { ...context, empty: true });
        reads.push({ ...read, failed: true });
        continue;
      }
      const read = faceRead(face, capturedAt, votesOnReads(face) ? this.faceNames.tally(face) : undefined, { ...context, source: note.source });
      if (outcome.epoch !== undefined) read.epoch = outcome.epoch;
      reads.push(read);
    }
    detectionRecord.faceReads(reads);
    this.coordinator.traceFaceReads(reads);
    if (faces.length === 0 || !this.coordinator.running) return;

    const embeddingModel = (plugin.modelSpec as ModelSpec | undefined)?.embeddingModel ?? '';
    for (const job of jobs) {
      if (!job.face.embedding?.length) continue;
      this.coordinator.acceptFaceVectors([job.face], embeddingModel, job.capturedAt);
      // a tracked face's name reaches the sensor through carry, and only outside doubt
      if (job.face.identity && !job.key.startsWith('t')) this.coordinator.acceptFaceIdentity(job.face, job.capturedAt);
    }
  }

  private cropPointToFrame(point: Point, region: CroppedRegion): Point {
    return [
      (region.offset.x + point[0] * region.cropSize.width) / region.originalSize.width,
      (region.offset.y + point[1] * region.cropSize.height) / region.originalSize.height,
    ];
  }

  private collectConsumers(requireFrames: boolean): ConsumerSpec[] {
    const consumers: ConsumerSpec[] = [];

    for (const { type, key, fit } of SECONDARY_CONSUMERS) {
      const plugin = this.plugins.get(type);
      if (!plugin || (requireFrames && !plugin.requiresFrames)) continue;
      if (hasSecondaryModelSpec(plugin.modelSpec) && isVideoInputSpec(plugin.modelSpec.input)) {
        consumers.push({ key, triggerLabels: plugin.modelSpec.triggerLabels, input: plugin.modelSpec.input, fit });
      }
    }

    for (const plugin of this.plugins.getAll(SensorType.Classifier)) {
      if (requireFrames && !plugin.requiresFrames) continue;
      if (hasSecondaryModelSpec(plugin.modelSpec) && isVideoInputSpec(plugin.modelSpec.input)) {
        consumers.push({ key: `classifier:${plugin.pluginId}`, triggerLabels: plugin.modelSpec.triggerLabels, input: plugin.modelSpec.input, fit: 'expand' });
      }
    }

    return consumers;
  }

  private async prepareSecondaryRegions(
    rawFrame: Frame,
    scaler: FrameScaler,
    objectDetections: Detection[],
    consumers = this.collectConsumers(false),
  ): Promise<Map<string, CroppedRegion[]>> {
    const result = new Map<string, CroppedRegion[]>();
    if (consumers.length === 0) return result;

    for (const detection of objectDetections) {
      const targets: ScaleTarget[] = [];

      for (const consumer of consumers) {
        if (triggeredBy(consumer, detection.label)) {
          targets.push({ key: consumer.key, width: consumer.input.width, height: consumer.input.height, format: consumer.input.format, fit: consumer.fit });
        }
      }

      if (targets.length === 0) continue;

      const uniqueTargets: ScaleTarget[] = [];
      const dupeMap = new Map<string, string[]>(); // sizeKey → [consumerKey, ...]
      for (const t of targets) {
        const sizeKey = `${t.width}x${t.height}_${t.format}_${t.fit ?? 'stretch'}`;
        const existing = dupeMap.get(sizeKey);
        if (existing) {
          existing.push(t.key);
        } else {
          dupeMap.set(sizeKey, [t.key]);
          uniqueTargets.push(t);
        }
      }

      const regions = await scaler.cropAndScaleMulti(rawFrame, detection, uniqueTargets);

      for (const [_sizeKey, consumerKeys] of dupeMap) {
        const primaryKey = consumerKeys[0];
        const region = regions.get(primaryKey);
        if (!region) continue;
        for (const key of consumerKeys) {
          const list = result.get(key);
          if (list) {
            list.push(region);
          } else {
            result.set(key, [region]);
          }
        }
      }
    }

    return result;
  }

  private async prepareFullFrameRegions(rawFrame: Frame, labels: Detection['label'][]): Promise<Map<string, CroppedRegion[]>> {
    const result = new Map<string, CroppedRegion[]>();
    const consumers = this.collectConsumers(true);
    if (consumers.length === 0) return result;

    for (const consumer of consumers) {
      const label = labels.find((l) => triggeredBy(consumer, l));
      if (!label) continue;
      const region = await this.fullFrameRegion(rawFrame, consumer.input, consumer.key, label);
      if (region) result.set(consumer.key, [region]);
    }

    return result;
  }

  private async fullFrameRegion(
    rawFrame: Frame,
    input: { width: number; height: number; format: ScaleTarget['format'] },
    key: string,
    label: Detection['label'],
  ): Promise<CroppedRegion | undefined> {
    const letterboxed = await this.frameScaler.letterboxToSpec(rawFrame, input);
    if (!letterboxed) return undefined;
    const g = letterboxed.geometry;
    return {
      frame: this.frameScaler.toVideoFrameData(letterboxed.padded, `fullframe:${key}`),
      detection: { label, confidence: 1.0, box: { ...FULL_FRAME_BOX } },
      // a virtual crop over frame and bars, so transformBoxToOriginal un-letterboxes for free
      offset: { x: (-g.padX / g.innerWidth) * rawFrame.width, y: (-g.padY / g.innerHeight) * rawFrame.height },
      cropSize: { width: (g.targetWidth / g.innerWidth) * rawFrame.width, height: (g.targetHeight / g.innerHeight) * rawFrame.height },
      originalSize: { width: rawFrame.width, height: rawFrame.height },
    };
  }

  private async runSecondaryDetection(
    type: SensorType.Face | SensorType.LicensePlate | SensorType.Classifier,
    results: DetectionResults,
    fn: () => Promise<FaceResult | LicensePlateResult | { pluginId: string; result: ClassifierResult }[] | undefined>,
  ): Promise<void> {
    let detections: Awaited<ReturnType<typeof fn>>;
    const startedAt = Date.now();

    try {
      detections = await fn();
      if (detections) this.trackTiming(type, Date.now() - startedAt);
    } catch (error) {
      if (!this.coordinator.running || isNoRespondersError(error)) return;
      const logType = type === SensorType.Face ? 'Face' : type === SensorType.LicensePlate ? 'License plate' : 'Classifier';
      this.logger.error(`${logType} detection error:`, error);
    }

    if (!detections) return;

    if (type === SensorType.Face) {
      results.face = detections as FaceResult;
    } else if (type === SensorType.LicensePlate) {
      results.licensePlate = detections as LicensePlateResult;
    } else if (type === SensorType.Classifier) {
      results.classifiers ??= {};
      for (const { pluginId, result } of detections as { pluginId: string; result: ClassifierResult }[]) {
        results.classifiers[pluginId] = result;
      }
      if (Object.keys(results.classifiers).length === 0) delete results.classifiers;
    }
  }

  private trackTiming(type: SensorType.Face | SensorType.LicensePlate | SensorType.Classifier, ms: number): void {
    if (type === SensorType.Face) {
      this.perf.faceMs += ms;
      this.perf.faceCount++;
    } else if (type === SensorType.LicensePlate) {
      this.perf.plateMs += ms;
      this.perf.plateCount++;
    } else {
      this.perf.classifierMs += ms;
      this.perf.classifierCount++;
    }
  }

  private async runFaceDetection(croppedRegions: CroppedRegion[], results: DetectionResults, stillPersons: Detection[]): Promise<FaceResult | undefined> {
    const facePlugin = this.plugins.get(SensorType.Face);
    if (!facePlugin || croppedRegions.length === 0) return undefined;

    const allFaces = await this.facesIn(facePlugin, croppedRegions, stillPersons);
    if (allFaces.length === 0) return { detected: false, detections: [] };
    // NMS only, the crops come from zone-filtered object detections
    const { kept, weak } = this.pipeline.splitFaces(this.pipeline.runNms(allFaces));
    this.suggest(results, this.pipeline.trainingSuggestionsFor(weak, 'face'));
    if (weak.length > 0) results.weakFaces = weak;
    this.faceNames.groupFaces(kept);
    return { detected: kept.length > 0, detections: kept };
  }

  private async runLicensePlateDetection(croppedRegions: CroppedRegion[], results: DetectionResults): Promise<LicensePlateResult | undefined> {
    const lpdPlugin = this.plugins.get(SensorType.LicensePlate);
    if (!lpdPlugin || croppedRegions.length === 0) return undefined;

    const allPlates = await this.platesIn(lpdPlugin, croppedRegions);
    if (allPlates.length === 0) return { detected: false, detections: [] };
    // NMS only, the crops come from already zone-filtered object detections
    const { kept, weak } = this.pipeline.splitPlates(this.pipeline.runNms(allPlates));
    this.suggest(results, this.pipeline.trainingSuggestionsFor(weak, 'license_plate'));
    if (weak.length > 0) results.weakPlates = weak;
    return { detected: kept.length > 0, detections: kept };
  }

  private async facesIn(facePlugin: RegisteredPlugin, croppedRegions: CroppedRegion[], stillPersons: Detection[] = []): Promise<TrackedFaceDetection[]> {
    const batchResults = await PromiseTimeout(
      facePlugin.proxy.detectFaces(this.prepareSecondaryFrames(croppedRegions)),
      DETECT_TIMEOUT_MS,
      undefined,
      `Face detection timed out after ${DETECT_TIMEOUT_MS}ms`,
    );
    const allFaces: TrackedFaceDetection[] = [];

    for (let i = 0; i < batchResults.length; i++) {
      for (const face of ensureDetectionBoxes(batchResults[i].detections)) {
        const transformed = this.transformBoxToOriginal(face.box, croppedRegions[i]);
        const parent = faceParent(transformed, croppedRegions, i) ?? stillOwner(transformed, stillPersons);
        const parentTrackId = parent && 'trackId' in parent ? (parent as TrackedDetection).trackId : undefined;
        allFaces.push({ ...face, box: transformed, parentTrackId, parentBox: parent?.box });
      }
    }
    return allFaces;
  }

  private async platesIn(lpdPlugin: RegisteredPlugin, croppedRegions: CroppedRegion[]): Promise<TrackedLicensePlateDetection[]> {
    const batchResults = await PromiseTimeout(
      lpdPlugin.proxy.detectLicensePlates(this.prepareSecondaryFrames(croppedRegions)),
      DETECT_TIMEOUT_MS,
      undefined,
      `License plate detection timed out after ${DETECT_TIMEOUT_MS}ms`,
    );
    const allPlates: TrackedLicensePlateDetection[] = [];

    for (let i = 0; i < batchResults.length; i++) {
      const parent = croppedRegions[i].detection;
      const parentTrackId = 'trackId' in parent ? (parent as TrackedDetection).trackId : undefined;
      for (const plate of ensureDetectionBoxes(batchResults[i].detections)) {
        allPlates.push({ ...plate, box: this.transformBoxToOriginal(plate.box, croppedRegions[i]), parentTrackId, parentBox: parent.box });
      }
    }
    return allPlates;
  }

  private suggest(results: DetectionResults, suggestions: TrainingSuggestion[]): void {
    if (suggestions.length === 0) return;
    results.trainingSuggestions = [...(results.trainingSuggestions ?? []), ...suggestions];
  }

  private async runClassifierDetections(regionMap: Map<string, CroppedRegion[]>): Promise<{ pluginId: string; result: ClassifierResult }[]> {
    const classifierPlugins = this.plugins.getAll(SensorType.Classifier);
    if (classifierPlugins.length === 0) return [];

    const promises: Promise<{ pluginId: string; result: ClassifierResult } | undefined>[] = [];

    for (const classifierPlugin of classifierPlugins) {
      const croppedRegions = regionMap.get(`classifier:${classifierPlugin.pluginId}`);
      if (!croppedRegions || croppedRegions.length === 0) continue;

      const runClassifier = async (): Promise<{ pluginId: string; result: ClassifierResult } | undefined> => {
        const batchResults = await PromiseTimeout(
          classifierPlugin.proxy.detectClassifications(this.prepareSecondaryFrames(croppedRegions)),
          DETECT_TIMEOUT_MS,
          undefined,
          `Classifier detection timed out after ${DETECT_TIMEOUT_MS}ms`,
        );
        const allDetections: TrackedClassifierDetection[] = [];

        for (let i = 0; i < batchResults.length; i++) {
          const parent = croppedRegions[i].detection;
          const parentTrackId = 'trackId' in parent ? (parent as TrackedDetection).trackId : undefined;
          for (const detection of ensureDetectionBoxes(batchResults[i].detections)) {
            allDetections.push({ ...detection, box: this.transformBoxToOriginal(detection.box, croppedRegions[i]), parentTrackId, parentBox: parent.box });
          }
        }

        if (allDetections.length === 0) return undefined;
        const deduped = this.pipeline.runNms(allDetections);
        if (deduped.length === 0) return undefined;
        return { pluginId: classifierPlugin.pluginId, result: { detected: true, detections: deduped } };
      };

      promises.push(runClassifier());
    }

    const settled = await Promise.all(promises);
    return settled.filter((r): r is { pluginId: string; result: ClassifierResult } => r !== undefined);
  }

  private async queueClip(sourceFrame: Frame, scaler: FrameScaler, objectDetections: Detection[]): Promise<void> {
    const target = this.clipTarget(false);
    if (!target) return;

    for (const detection of objectDetections) {
      const label = detection.label.toLowerCase();
      if (target.triggerLabels.length > 0 && !target.triggerLabels.some((l) => l.toLowerCase() === label)) continue;

      const trackId = 'trackId' in detection ? (detection as TrackedDetection).trackId : undefined;
      const key = trackId !== undefined ? `t${trackId}` : `l${label}`;
      if (!this.clipDue(key, detection.box.width * detection.box.height)) continue;

      const regions = await scaler.cropAndScaleMulti(sourceFrame, detection, [target.scale]);
      const region = regions.get('clip');
      if (region) this.pushClipJob(key, region);
    }
  }

  private pushClipJob(key: string, region: CroppedRegion): void {
    if (!this.clipQueue.push(key, { region, capturedAt: Date.now() })) this.coordinator.vectorJobStarted();
  }

  private async queueFullFrameClip(rawFrame: Frame, label: Detection['label']): Promise<void> {
    const target = this.clipTarget(true);
    if (!target || !this.clipDue(CLIP_FULL_FRAME_KEY, 1)) return;

    const region = await this.fullFrameRegion(rawFrame, target.scale, 'clip', label);
    if (region) this.pushClipJob(CLIP_FULL_FRAME_KEY, region);
  }

  private clipTarget(requireFrames: boolean): { triggerLabels: string[]; scale: ScaleTarget } | undefined {
    const plugin = this.plugins.get(SensorType.Clip);
    if (!plugin || (requireFrames && !plugin.requiresFrames)) return undefined;
    if (!hasSecondaryModelSpec(plugin.modelSpec) || !isVideoInputSpec(plugin.modelSpec.input)) return undefined;
    const { input, triggerLabels } = plugin.modelSpec;
    // padded with gray, not squared with the surroundings, which pulled a black car's color to white
    return { triggerLabels, scale: { key: 'clip', width: input.width, height: input.height, format: input.format, fit: 'letterbox' } };
  }

  private clipDue(key: string, area: number): boolean {
    const now = Date.now();
    const seen = this.clipTracks.get(key);
    if (seen && area < seen.area * CLIP_AREA_FACTOR && now - seen.at < CLIP_EVERY_MS) return false;
    this.clipTracks.set(key, { at: now, area: Math.max(area, seen?.area ?? 0) });

    if (this.clipTracks.size > EMBEDDED_TRACKS_MAX) {
      for (const [id, track] of this.clipTracks) {
        if (now - track.at > EMBEDDED_TRACK_IDLE_MS) this.clipTracks.delete(id);
      }
    }
    return true;
  }

  private async runClip(jobs: ClipJob[]): Promise<void> {
    const clipPlugin = this.plugins.get(SensorType.Clip);
    if (!clipPlugin || !this.coordinator.running) return;

    const started = Date.now();
    const batchResults = await clipPlugin.proxy.detectEmbeddings(this.prepareSecondaryFrames(jobs.map((job) => job.region)));
    this.perf.clipMs += Date.now() - started;
    this.perf.clipCount++;
    if (!this.coordinator.running) return;

    const embeddingModel = (clipPlugin.modelSpec as ModelSpec | undefined)?.embeddingModel ?? '';
    for (let i = 0; i < batchResults.length && i < jobs.length; i++) {
      const { region, capturedAt } = jobs[i];
      const parentTrackId = 'trackId' in region.detection ? (region.detection as TrackedDetection).trackId : undefined;
      const embeddings = ensureDetectionBoxes(batchResults[i].embeddings ?? []).map((emb): TrackedClipEmbedding => ({
        ...emb,
        box: this.transformBoxToOriginal(emb.box, region),
        parentTrackId,
        parentBox: region.detection.box,
        onEdge: this.isOnEdge(region.detection.box),
      }));
      this.coordinator.acceptClipVectors(embeddings, embeddingModel, capturedAt);
    }
  }

  private async queuePersons(sourceFrame: Frame, scaler: FrameScaler, objectDetections: Detection[]): Promise<void> {
    const plugin = this.plugins.get(SensorType.PersonEmbedder);
    if (!plugin || !hasSecondaryModelSpec(plugin.modelSpec) || !isVideoInputSpec(plugin.modelSpec.input)) return;
    const { input, triggerLabels } = plugin.modelSpec;
    // re-ID wants the tight box, stretched like the model was trained, not a square with background
    const target: ScaleTarget = { key: 'person', width: input.width, height: input.height, format: input.format, fit: 'stretch' };

    for (const detection of objectDetections) {
      const label = detection.label.toLowerCase();
      if (triggerLabels.length > 0 && !triggerLabels.some((l) => l.toLowerCase() === label)) continue;
      const trackId = 'trackId' in detection ? (detection as TrackedDetection).trackId : undefined;
      if (trackId === undefined || !this.personDue(trackId, detection.box, sourceFrame)) continue;

      const regions = await scaler.cropAndScaleMulti(sourceFrame, detection, [target], 0);
      const region = regions.get('person');
      if (!region) continue;
      if (!this.personQueue.push(`t${trackId}`, { region, trackId, capturedAt: Date.now() })) this.coordinator.vectorJobStarted();
    }
  }

  private personDue(trackId: number, box: BoundingBox, frame: Frame): boolean {
    // a body cut by the side edge is someone walking in or out, its vector drags the track's mean off
    if (box.height * frame.height < MIN_PERSON_PX || box.x < 0.01 || box.x + box.width > 0.99) return false;

    const now = Date.now();
    const seen = this.personTracks.get(trackId);
    if (seen && (seen.taken >= PERSON_VECTORS_PER_TRACK || now - seen.at < PERSON_EVERY_MS)) return false;
    this.personTracks.set(trackId, { at: now, taken: (seen?.taken ?? 0) + 1 });

    if (this.personTracks.size > EMBEDDED_TRACKS_MAX) {
      for (const [id, track] of this.personTracks) {
        if (now - track.at > EMBEDDED_TRACK_IDLE_MS) this.personTracks.delete(id);
      }
    }
    return true;
  }

  private async runPersons(jobs: PersonJob[]): Promise<void> {
    const plugin = this.plugins.get(SensorType.PersonEmbedder);
    if (!plugin || !this.coordinator.running) return;

    const started = Date.now();
    const embedded = await plugin.proxy.embedPersons(jobs.map((job, index) => ({ ...job.region.frame, id: String(index) })));
    this.perf.personEmbedMs += Date.now() - started;
    this.perf.personEmbedCount += jobs.length;
    if (!this.coordinator.running) return;

    for (let i = 0; i < jobs.length; i++) {
      const { embedding, embeddingModel } = embedded[i] ?? {};
      if (!embedding?.length || !embeddingModel) continue;
      this.coordinator.acceptPersonVectors([{ trackId: jobs[i].trackId, embedding }], embeddingModel, jobs[i].capturedAt);
    }
  }

  private prepareSecondaryFrames(croppedRegions: CroppedRegion[]): VideoFrameData[] {
    return croppedRegions.map((r, i) => ({ ...r.frame, id: String(i), label: r.detection.label }));
  }

  private async matchNearest(nvr: Promisify<NvrFaceMatcher>, embeddings: number[][], model: string, sensitivity: string): Promise<(FaceMatch | null)[] | undefined> {
    if (!nvr.matchFacesNearest || Date.now() - this.nearestFailedAt < NEAREST_RETRY_MS) return undefined;
    try {
      return await nvr.matchFacesNearest(embeddings, model, sensitivity);
    } catch {
      this.nearestFailedAt = Date.now();
      return undefined;
    }
  }

  private async resolveFaceIdentities(faces: ServerFaceDetection[]): Promise<boolean> {
    const withEmbeddings = faces.filter((f) => f.embedding?.length);
    if (!withEmbeddings.length) return false;

    const embedPlugin = this.plugins.get(SensorType.FaceEmbedder);
    const embeddingModel = (embedPlugin?.modelSpec as ModelSpec | undefined)?.embeddingModel;
    if (!embeddingModel) return false;

    const nvr = await this.getNvrProxy();
    if (!nvr) return false;

    const sensitivity = this.syncMatchSensitivity();
    try {
      const embeddings = withEmbeddings.map((f) => f.embedding!);
      const nearest = await this.matchNearest(nvr, embeddings, embeddingModel, sensitivity);
      const matches = nearest ?? (await nvr.matchFaces(embeddings, embeddingModel, sensitivity));
      for (let i = 0; i < withEmbeddings.length; i++) {
        const match = matches[i];
        if (match?.identity) {
          withEmbeddings[i].identity = match.identity;
          withEmbeddings[i].matchScore = match.score;
        } else if (match?.closest) {
          withEmbeddings[i].closest = match.closest;
          withEmbeddings[i].closestScore = match.closestScore;
          withEmbeddings[i].runnerUp = match.runnerUp;
          withEmbeddings[i].runnerUpScore = match.runnerUpScore;
        }
      }
      return false;
    } catch (error) {
      if (this.coordinator.running && !isNoRespondersError(error)) this.logger.error('Could not resolve face identities:', error);
      return true;
    }
  }

  private syncMatchSensitivity(): string {
    const sensitivity = this.coordinator.detectionSettings.face?.matchSensitivity ?? 'balanced';
    if (this.matchSensitivity !== undefined && sensitivity !== this.matchSensitivity) this.faceNames.reopen();
    this.matchSensitivity = sensitivity;
    return sensitivity;
  }

  private transformBoxToOriginal(
    box: { x: number; y: number; width: number; height: number },
    region: CroppedRegion,
  ): { x: number; y: number; width: number; height: number } {
    const pixelX = box.x * region.cropSize.width + region.offset.x;
    const pixelY = box.y * region.cropSize.height + region.offset.y;
    const pixelW = box.width * region.cropSize.width;
    const pixelH = box.height * region.cropSize.height;

    return {
      x: pixelX / region.originalSize.width,
      y: pixelY / region.originalSize.height,
      width: pixelW / region.originalSize.width,
      height: pixelH / region.originalSize.height,
    };
  }

  private isOnEdge(box: { x: number; y: number; width: number; height: number }): boolean {
    return box.x < 0.02 || box.y < 0.02 || box.x + box.width > 0.98 || box.y + box.height > 0.98;
  }

  private getNvrProxy(): Promise<Promisify<NvrFaceMatcher> | undefined> {
    if (this.nvrProxy) return Promise.resolve(this.nvrProxy);

    this.nvrProxyPromise ??= this.resolveNvrProxy().finally(() => {
      this.nvrProxyPromise = undefined;
    });

    return this.nvrProxyPromise;
  }

  private async resolveNvrProxy(): Promise<Promisify<NvrFaceMatcher> | undefined> {
    try {
      const coreManagerProxy = this.proxy.createProxy<CoreManagerInterface>(NamespaceManager.coreManagerNamespaces().coreManagerRpc);
      const plugin = await coreManagerProxy.getPlugin('@camera.ui/camera-ui-nvr');
      if (!plugin) {
        return undefined;
      }

      const ns = NamespaceManager.pluginNamespaces(plugin.id);
      const connection = this.proxy.createProxy<NvrFaceMatcher>(ns.pluginChildRpc, { isolatedConnection: true });
      this.nvrProxy = connection.proxy;
      // not awaited: a plugin without it fails only after the no-responder retries, about 3.5 s
      this.watchFaceDeletes(ns.pluginChildRpc);
      return this.nvrProxy;
    } catch (error) {
      this.logger.error('NVR proxy resolution failed:', error);
      return undefined;
    }
  }

  private watchFaceDeletes(namespace: string): void {
    if (this.disposed || this.faceDeletes) return;
    // a fresh proxy, the methods a cached one listed can predate an update of the plugin
    const nvr = this.proxy.createProxy<NvrFaceMatcher>(namespace);
    this.faceDeletes = nvr
      .onFaceDeleted((name) => this.forgetFace(name))
      .catch((error) => {
        if (!isNoRespondersError(error)) this.logger.debug('Deleted faces are not followed until the NVR starts again:', error);
        return undefined;
      });
  }

  private stopFaceDeletes(): void {
    this.faceDeletes?.then((stop) => stop?.());
    this.faceDeletes = undefined;
  }

  private forgetFace(name: string): void {
    this.faceDeletedAt.set(name, Date.now());
    this.faceNames.forget(name);
    this.coordinator.forgetFaceIdentity(name);
  }
}
