import type {
  Camera,
  DiscoveredSensor,
  ModelSpec,
  PropertySpecOverride,
  SensorDevice,
  SensorHistoryEntry,
  SensorPropertySpec,
  SensorSourceState,
  SensorType,
} from '@camera.ui/sdk';
import type { PropertyChangedEvent, SensorDeviceState, SensorJSON, SensorSourcePatch, SensorUse } from '@camera.ui/sdk/internal';

export interface DiscoveredSensorListItem extends DiscoveredSensor {
  pluginId: string;
  pluginName: string;
}

export interface SensorDiscoveryEvents {
  'sensors:discovered': { sensors: DiscoveredSensorListItem[]; source: string };
  'sensors:scanning': { isScanning: boolean };
  'sensors:adopted': { pluginId: string; id: string };
}

export interface SensorDiscoveryGenericEvent<K extends keyof SensorDiscoveryEvents> {
  type: K;
  data: SensorDiscoveryEvents[K];
}

export interface SensorsNamespaceEvents extends SensorDiscoveryEvents {
  'sensor:source:changed': SensorSourceChangedEvent;
}

export interface StoredSensorData {
  id: string;
  type: SensorType;
  name: string;
  displayName: string;
  shortName: string;
  device?: SensorDevice;
  primary: boolean;
  nativeId?: string;
  pluginId: string;
  assignedCameraIds: string[];
  use?: SensorUse;
  boundCameraId?: string;
  roomId?: string;
  exposed: boolean;
  origin?: string;
  address?: string;
  sourceState?: SensorSourceState;
  connected: boolean;
  properties: Record<string, unknown>;
  capabilities: string[];
  propertySpecs: Record<string, SensorPropertySpec>;
  propertySpecOverrides?: Record<string, PropertySpecOverride>;
  requiresFrames?: boolean;
  modelSpec?: ModelSpec;
}

export interface SensorRefreshedState {
  type: SensorType;
  properties: Record<string, unknown>;
  capabilities: string[];
  displayName?: string;
  deviceState?: SensorDeviceState;
  propertySpecs?: Record<string, SensorPropertySpec>;
}

export interface SensorRegistration {
  id: string;
  assignedCameraIds: string[];
  use?: SensorUse;
  active: boolean;
  stateSubject?: boolean;
  deviceState: SensorDeviceState;
  propertySpecs: Record<string, SensorPropertySpec>;
}

export interface RegisterSensorOptions {
  assignCameraId?: string;
}

export interface SensorRegistryInterface {
  resolveSensor(sensor: SensorJSON, pluginId: string, options?: RegisterSensorOptions): string;
  registerSensor(sensor: SensorJSON, pluginId: string, options?: RegisterSensorOptions): SensorRegistration;
  unregisterSensor(sensorId: string): void;
  updatePropertyValues(sensorId: string, properties: Record<string, unknown>): void;
  updateCapabilities(sensorId: string, capabilities: string[]): void;
  updateModelSpec(sensorId: string, modelSpec: ModelSpec): void;
  updateSource(sensorId: string, patch: SensorSourcePatch): void;
  getPropertyValue(sensorId: string, property: string): unknown;
  getAllPropertyValues(sensorId: string): Record<string, unknown>;
  getSensorState(sensorId: string): SensorRefreshedState | undefined;
  getSensorStates(): Record<string, SensorRefreshedState>;
  getSensors(pluginId?: string): StoredSensorData[];
  getSensorRpc(sensorId: string, pluginId?: string): StoredSensorData | undefined;
  setDisplayName(sensorId: string, displayName: string): void;
  getSensorHistory(sensorIds: string[], from: number, to: number): SensorHistoryEntry[];
}

export interface SensorWriteMessage {
  sensorId: string;
  properties: Record<string, unknown>;
  timestamp: number;
  instanceId?: string;
}

export interface SensorEventHandlerInterface {
  onPropertyChanged: (event: PropertyChangedEvent) => void;
}

export interface SensorAddedEvent {
  sensor: StoredSensorData;
  state: SensorRefreshedState;
}

export interface SensorAdoptedEvent {
  sensor: StoredSensorData;
}

export interface SensorSourceChangedEvent {
  sensorId: string;
  sensorType: SensorType;
  sourceState?: SensorSourceState;
  address?: string;
}

export interface SensorDeletedEvent {
  sensorId: string;
  sensorType: SensorType;
}

export interface SensorConnectedChangedEvent {
  sensorId: string;
  sensorType: SensorType;
  connected: boolean;
  assignedCameraIds?: string[];
}

export interface SensorCapabilitiesChangedEvent {
  sensorId: string;
  capabilities: string[];
}

export interface SensorDisplayNameChangedEvent {
  sensorId: string;
  displayName: string;
}

export interface SensorDeviceChangedEvent {
  sensorId: string;
  sensorType: SensorType;
  deviceState: SensorDeviceState;
}

export interface SensorSpecsChangedEvent {
  sensorId: string;
  sensorType: SensorType;
  propertySpecs: Record<string, SensorPropertySpec>;
}

export interface SensorExposedChangedEvent {
  sensorId: string;
  sensorType: SensorType;
  exposed: boolean;
  origin?: string;
}

export interface SensorRoomChangedEvent {
  sensorId: string;
  roomId?: string;
}

export interface SensorAssignmentChangedEvent {
  sensorId: string;
  sensorType: SensorType;
  cameraId: string;
  assigned: boolean;
}

export interface SensorUseChangedEvent {
  sensorId: string;
  pluginId: string;
  use: SensorUse;
}

export interface SensorEventMessage {
  type:
    | 'property:changed'
    | 'sensor:added'
    | 'sensor:adopted'
    | 'sensor:source:changed'
    | 'sensor:deleted'
    | 'sensor:connected:changed'
    | 'sensor:displayName:changed'
    | 'sensor:capabilities:changed'
    | 'sensor:assignment:changed'
    | 'sensor:use:changed'
    | 'sensor:exposed:changed'
    | 'sensor:device:changed'
    | 'sensor:specs:changed'
    | 'sensor:room:changed';
  data:
    | PropertyChangedEvent
    | SensorAddedEvent
    | SensorAdoptedEvent
    | SensorSourceChangedEvent
    | SensorDeletedEvent
    | SensorConnectedChangedEvent
    | SensorDisplayNameChangedEvent
    | SensorCapabilitiesChangedEvent
    | SensorAssignmentChangedEvent
    | SensorUseChangedEvent
    | SensorExposedChangedEvent
    | SensorDeviceChangedEvent
    | SensorSpecsChangedEvent
    | SensorRoomChangedEvent;
}

export interface CameraEventMessage {
  type: 'removed' | 'updated' | 'cameraState' | 'frameWorkerState';
  data?: Camera | boolean;
}
