import type {
  AudioFrameData,
  AudioModelSpec,
  AudioResult,
  BoundingBox,
  ClassifierResult,
  ClipResult,
  Detection,
  FaceDetection,
  FaceEmbeddingResult,
  FaceResult,
  LicensePlateDetection,
  LicensePlateResult,
  ModelSpec,
  MotionResult,
  ObjectModelSpec,
  ObjectResult,
  PersonEmbeddingResult,
  Point,
  SensorType,
  VideoFrameData,
} from '@camera.ui/sdk';
import type { LineCrossingEvent } from '../../camera/decoder/detection-pipeline.js';
import type { TraceFaceTick } from '../../camera/decoder/event-trace.js';

type AnyModelSpec = ObjectModelSpec | ModelSpec | AudioModelSpec;

export interface CroppedRegion {
  frame: VideoFrameData;
  detection: Detection;
  offset: { x: number; y: number };
  cropSize: { width: number; height: number };
  originalSize: { width: number; height: number };
}

export interface TrainingSuggestion {
  label: string;
  box: BoundingBox;
  confidence: number;
}

export interface DetectionThumbnail {
  label: string;
  jpeg: Buffer;
  score: number;
  area: number;
  onEdge: boolean;
}

export interface ServerFaceDetection extends FaceDetection {
  matched?: string;
  matchScore?: number;
  closest?: string;
  closestScore?: number;
  runnerUp?: string;
  runnerUpScore?: number;
  embedding?: number[];
  quality?: number;
  landmarks?: Point[];
  thumbnail?: Uint8Array;
  thumbnailLandmarks?: Point[];
}

export interface ServerFaceResult {
  detected: boolean;
  detections: ServerFaceDetection[];
}

export interface DetectionResults {
  motion?: MotionResult;
  object?: ObjectResult;
  face?: ServerFaceResult;
  faceEmbeddingModel?: string;
  licensePlate?: LicensePlateResult;
  classifiers?: Record<string, ClassifierResult>;
  clip?: ClipResult;
  clipEmbeddingModel?: string;
  audio?: AudioResult;
  cascadeTriggered?: boolean;
  thumbnails?: DetectionThumbnail[];
  lineCrossings?: LineCrossingEvent[];
  trainingSuggestions?: TrainingSuggestion[];
  weakFaces?: ServerFaceDetection[];
  weakPlates?: WeakPlate[];
  faceTrace?: TraceFaceTick;
  timestamp: number;
}

export type PlateShortfall = 'confidence' | 'ocr' | 'length';

export type WeakPlate = LicensePlateDetection & { shortfall: PlateShortfall };

export type CoordinatorSensorRole = 'feeding' | 'witness' | 'bystander';

export interface CoordinatorSensorInfo {
  pluginId: string;
  sensorId: string;
  sensorType: SensorType;
  capabilities: string[];
  requiresFrames: boolean;
  modelSpec?: AnyModelSpec;
  role?: CoordinatorSensorRole;
}

export interface DetectionCoordinatorInterface {
  onSensorAdded(sensor: CoordinatorSensorInfo): Promise<void>;
  onSensorRemoved(sensorId: string): Promise<void>;
  onSensorCapabilitiesChanged(sensorId: string, capabilities: string[]): Promise<void>;
  reportSensorWrite(sensorId: string, sensorType: SensorType, properties: Record<string, unknown>): Promise<void>;
  reportSensorTrigger(sensorId: string, triggerType: string, action: 'activate' | 'deactivate', sustained: boolean, timeoutSeconds: number): Promise<void>;
  reconcileSensorTriggers(activeSensorIds: readonly string[]): Promise<void>;
  hasPlugin(sensorType: SensorType): boolean;
}

export interface DetectionPluginInterface {
  detectMotion(frame: VideoFrameData): Promise<MotionResult>;
  detectObjects(frame: VideoFrameData): Promise<ObjectResult>;
  detectFaces(frames: VideoFrameData[]): Promise<FaceResult[]>;
  detectLicensePlates(frames: VideoFrameData[]): Promise<LicensePlateResult[]>;
  detectClassifications(frames: VideoFrameData[]): Promise<ClassifierResult[]>;
  detectEmbeddings(frames: VideoFrameData[]): Promise<ClipResult[]>;
  embedFaces(frames: VideoFrameData[]): Promise<FaceEmbeddingResult[]>;
  embedPersons(frames: VideoFrameData[]): Promise<PersonEmbeddingResult[]>;
  detectAudio(audio: AudioFrameData): Promise<AudioResult>;
}
