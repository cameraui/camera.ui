import type { LoadedModel } from '@camera.ui/sdk';
import type { Namespace, Socket } from 'socket.io';
import type { Access } from '../../access/access.js';
import type { PLUGIN_STATUS } from '../../plugins/types.js';
import type { RuntimeInfo } from '../../services/config/types.js';
import type { PlacementInfo } from '../../workers/lifecycle/remote-placement.js';

export type SocketNsp =
  '/camera.ui' | '/events' | '/metrics' | '/logs' | '/status' | '/notifications' | '/plugins' | '/server' | '/cameras' | '/sensors' | '/workers' | '/training';

export interface SocketNspMap {
  nsp: Namespace;
  accessChanged?(socket: Socket, before: Access): void;
  [key: string]: any;
}

export type ProcessType = 'system' | 'core' | 'frameworker' | 'plugin';

export interface WorkerDetectorStats {
  plugin: string;
  input?: string;
  runtime?: string;
  models?: LoadedModel[];
  inferenceMs: number;
  transportMs: number;
  stamped: boolean;
  crossHost: boolean;
}

export interface WorkerPerfStats {
  detectors: Record<string, WorkerDetectorStats>;
  processingMs: number;
  decodeMs: number;
  mainDecodeMs: number;
  scaleMs: number;
  postMs: number;
  motionScaleMs: number;
  transportMs: number;
  analysedFps: number;
  mainFps: number;
  mainStreamEnabled: boolean;
  frameAnalysis: boolean;
  activePercent: number;
  zoomPercent: number;
  zoomWindows: number;
  objectsPerFrame: number;
  hitPercent: number;
  objectFrames: number;
  objectFps: number;
  objectFrameMs: number;
  objectSecondaryMs: number;
  clipCalls: number;
  faceEmbedCalls: number;
  personEmbedCalls: number;
  vectorJobs: number;
  vectorsAccepted: number;
  vectorsParked: number;
  vectorsDropped: number;
  closeDelays: number;
  closeDelayMs: number;
  switches: number;
  minutes: number;
  frameBytesPerSec: number;
  crossHostBytesPerSec: number;
  crossHostPlugins: string[];
}

export interface ProcessInfo {
  name: string;
  worker?: string;
  pid?: number;
  cpuLoad: string;
  memLoad: string;
  type: ProcessType;
  timestamp: number;
  perf?: WorkerPerfStats;
}

export interface StreamStatsRow {
  cameraId: string;
  cameraName: string;
  sourceName: string;
  connections: number;
  bitrateIn: number;
  bitrateOut: number;
  drops: number;
}

export interface ServerProcessInfo {
  'camera.ui': ProcessInfo;
  go2rtc: ProcessInfo;
  nats: ProcessInfo;
}

export interface ServerProcesses {
  'camera.ui': ProcessInfo[];
  go2rtc: ProcessInfo[];
  nats: ProcessInfo[];
}

export type WorkerProcessInfo = Record<string, ProcessInfo>;

export type WorkerProcesses = Record<string, ProcessInfo[]>;

export interface AllProcesses extends ServerProcessInfo {
  plugins: WorkerProcessInfo;
  workers: WorkerProcessInfo;
}

export interface PluginRuntimeInfo {
  name: string;
  status: PLUGIN_STATUS;
  placement?: PlacementInfo;
}

export interface ServerRuntime {
  'camera.ui'?: RuntimeInfo;
  go2rtc?: RuntimeInfo;
  tunnelClient?: RuntimeInfo;
  nats?: RuntimeInfo;
}

export type WorkerRuntime = Record<string, PluginRuntimeInfo>;
