import { SensorType } from '@camera.ui/sdk';

import type { BoundingBox, LoadedModel, MotionResolution, StreamingRole } from '@camera.ui/sdk';
import type { CameraActivity } from '../../rpc/interfaces/device.js';
import type { SystemInfo } from '../../utils/system-info.js';

const MOVING_SPEED = 0.03;

export type PixelFormat = 'yuv420p' | 'rgb24' | 'nv12';

export type AnalysisStream = 'low' | 'main';

export const FULL_FRAME_BOX: BoundingBox = { x: 0, y: 0, width: 1, height: 1 };

export function ensureDetectionBoxes<T extends { box?: BoundingBox }>(detections: readonly T[]): (T & { box: BoundingBox })[] {
  return detections.map((detection) => (detection.box ? (detection as T & { box: BoundingBox }) : { ...detection, box: { ...FULL_FRAME_BOX } }));
}

export function isFullFrameBox(box: BoundingBox): boolean {
  return box.x <= 0 && box.y <= 0 && box.width >= 1 && box.height >= 1;
}

export function isMovingTrack(detection: { trackSpeed?: number }): boolean {
  return (detection.trackSpeed ?? 0) >= MOVING_SPEED && (detection as { stationarySince?: number }).stationarySince === undefined;
}

export function isTrainingSubject(detection: { box?: BoundingBox }): boolean {
  if (!detection.box || isFullFrameBox(detection.box)) return false;
  return (detection as { stationarySince?: number }).stationarySince === undefined;
}

export interface CoordinatorSourceUrl {
  role: StreamingRole;
  url: string;
}

export const NO_ACTIVITY: CameraActivity = { motion: false, objects: [], attributes: [] };

export const MOTION_WIDTH_MAP: Record<MotionResolution, number> = {
  low: 320,
  medium: 480,
  high: 640,
};

export const DETECT_TIMEOUT_MS = 30_000;
export const OBJECT_MERGE_IOU_THRESHOLD = 0.3;

export interface WorkerToMainMessage {
  message: 'started';
  data: { instanceId?: string; handshake?: number; resume?: boolean };
  instanceId?: string;
}

export interface MainToWorkerMessage {
  message: 'resume';
  data: { runId: string; instanceId?: string };
}

export interface InitializeResult {
  instanceId?: string;
  reused: boolean;
}

export interface ObjectBenchmarkResult {
  camera: string;
  worker?: string;
  plugin: string;
  sensorId: string;
  runtime?: string;
  models?: LoadedModel[];
  input: string;
  iterations: number;
  failed: number;
  concurrency: number;
  effectiveConcurrency?: number;
  totalMs: number;
  perSecond: number;
  handlerMs: number;
}

export type BenchmarkSystem = SystemInfo;

export interface BenchmarkHost {
  worker?: string;
  system?: BenchmarkSystem;
}

export interface ObjectBenchmarkRun {
  hosts: BenchmarkHost[];
  total: {
    cameras: number;
    iterations: number;
    failed: number;
    concurrency: number;
    effectiveConcurrency?: number;
    totalMs: number;
    perSecond: number;
    handlerMs: number;
  };
  cameras: ObjectBenchmarkResult[];
}

export interface FrameWorkerPerfCounters {
  loopMs: number;
  idleTicks: number;
  activeTicks: number;
  mainTicks: number;
  mainLoopMs: number;
  switches: number;
  decodeMs: number;
  decodedFrames: number;
  mainDecodeMs: number;
  mainDecodedFrames: number;
  scaleMs: number;
  motionScaleMs: number;
  motionScaleCount: number;
  postMs: number;
  jpegMs: number;
  motionMs: number;
  motionCount: number;
  objectMs: number;
  objectCount: number;
  assistMs: number;
  assistCount: number;
  faceMs: number;
  faceCount: number;
  plateMs: number;
  plateCount: number;
  clipMs: number;
  clipCount: number;
  faceEmbedMs: number;
  faceEmbedCount: number;
  personEmbedMs: number;
  personEmbedCount: number;
  classifierMs: number;
  classifierCount: number;
  secondaryMs: number;
  objects: number;
  faces: number;
  plates: number;
  framesWithObjects: number;
  objectWorkMs: number;
  objectLoopMs: number;
  vectorJobs: number;
  vectorsAccepted: number;
  vectorsParked: number;
  vectorsDropped: number;
  closeDelays: number;
  closeDelayMs: number;
  zoomTicks: number;
  zoomWindows: number;
}

export const DETECTOR_METRIC_TYPES = [
  SensorType.Motion,
  SensorType.Object,
  SensorType.Face,
  SensorType.FaceEmbedder,
  SensorType.PersonEmbedder,
  SensorType.LicensePlate,
  SensorType.Classifier,
  SensorType.Clip,
] as const;

export interface DetectorTiming {
  handlerMs: number;
  transportMs: number;
  calls: number;
}

export interface DetectorInfo extends Partial<DetectorTiming> {
  plugin: string;
  input?: string;
  runtime?: string;
  models?: LoadedModel[];
}

export interface FrameWorkerPerfSnapshot extends FrameWorkerPerfCounters {
  uptimeMs: number;
  ticks: number;
  mainStreamEnabled: boolean;
  frameAnalysis: boolean;
  decoder?: { inUse: string; width: number };
  detectors: Record<string, DetectorInfo>;
  frameBytes?: Record<string, number>;
}
