import { BASE_AUDIO_LABELS, OBJECT_DETECTION_LABELS } from '@camera.ui/sdk';

import { audioLabelKey, eventKindKey } from '@/common/eventLabels.js';

import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { AccessRight } from '@camera.ui/sdk';
import type { AutomationDraft, ShownAutomation } from '@shared/types';
import type { Edge, Node } from '@vue-flow/core';

import type { PaletteDragPoint } from '@/composables/usePaletteDrag.js';

export type AutomationNodeCategory = 'trigger' | 'condition' | 'action' | 'utility';

export type TriggerNodeType =
  | 'trigger-detection'
  | 'trigger-sensor'
  | 'trigger-schedule'
  | 'trigger-webhook'
  | 'trigger-system'
  | 'trigger-manual'
  | 'trigger-geofence'
  | 'trigger-mqtt'
  | 'trigger-sun';

export type ConditionNodeType = 'condition-ifelse' | 'condition-switch' | 'condition-sensorstate' | 'condition-time' | 'condition-wait' | 'condition-cooldown';

export type SunEvent = 'sunrise' | 'sunset' | 'dawn' | 'dusk';

export type ActionNodeType =
  | 'action-snapshot'
  | 'action-sensor'
  | 'action-notification'
  | 'action-notification-control'
  | 'action-http'
  | 'action-delay'
  | 'action-variable'
  | 'action-plugin'
  | 'action-image-input'
  | 'action-output'
  | 'action-camera-control'
  | 'action-record'
  | 'action-mqtt'
  | 'action-assistant'
  | 'action-automation';

export type AutomationNodeType = TriggerNodeType | ConditionNodeType | ActionNodeType;

export interface TriggerDetectionData {
  type: 'trigger-detection';
  cameraIds: string[];
  eventPhase: ('start' | 'update' | 'end' | 'segment-start' | 'segment-update' | 'segment-end')[];
  detectionLabels: string[];
  confidenceThreshold: number;
  audioLabels: string[];
  faceFilter: string[];
  licensePlateFilter: string[];
  classifierFilter?: string[];
}

export interface TriggerSensorData {
  type: 'trigger-sensor';
  sensorId: string;
  sensorType: string;
  properties: string[];
  value?: string;
  forMs?: number;
  throttleMs?: number;
}

export interface TriggerSunData {
  type: 'trigger-sun';
  event: SunEvent;
  offsetMinutes: number;
}

export interface TriggerScheduleData {
  type: 'trigger-schedule';
  cron: string;
}

export interface TriggerWebhookData {
  type: 'trigger-webhook';
  webhookId: string;
  webhookSecret?: string;
}

export interface TriggerSystemData {
  type: 'trigger-system';
  category: 'system' | 'plugin' | 'camera';
  eventType: string;
  targetId: string;
}

export interface TriggerMqttData {
  type: 'trigger-mqtt';
  topic: string;
  matchMode: 'any' | 'exact' | 'json';
  payloadFilter: string;
  jsonPath: string;
  jsonValue: string;
}

export interface TriggerManualData {
  type: 'trigger-manual';
}

export interface ConditionIfElseData {
  type: 'condition-ifelse';
  leftOperand: string;
  operator: '==' | '!=' | '>' | '<' | '>=' | '<=' | 'contains' | 'startsWith' | 'endsWith';
  rightOperand: string;
}

export interface ConditionSwitchData {
  type: 'condition-switch';
  variable: string;
  cases: string[];
}

export interface ConditionWaitData {
  type: 'condition-wait';
  waitFor: 'sensor' | 'detection';
  timeoutMs: number;
  sensorId: string;
  sensorType: string;
  property: string;
  value: string;
  cameraIds: string[];
  detectionLabels: string[];
  confidenceThreshold: number;
  faceFilter: string[];
  licensePlateFilter: string[];
  audioLabels: string[];
}

export interface ConditionCooldownData {
  type: 'condition-cooldown';
  periodMs: number;
  key: string;
}

export interface ConditionSensorStateData {
  type: 'condition-sensorstate';
  sensorId: string;
  sensorType: string;
  conditions: Array<{ property: string; expectedValue: string }>;
  logic: 'AND' | 'OR';
}

export interface ActionSnapshotData extends RepeatSettings {
  type: 'action-snapshot';
  cameraId: string;
  forceNew: boolean;
}

export interface RepeatSettings {
  repeat?: number;
  repeatDelayMs?: number;
  repeatConcurrency?: number;
}

export interface ActionSensorData {
  type: 'action-sensor';
  sensorId: string;
  sensorType: string;
  properties: Array<{ property: string; value: string }>;
}

export interface ActionNotificationData {
  type: 'action-notification';
  title: string;
  body: string;
  severity: 'info' | 'warn' | 'error' | 'critical';
  deepLink: string;
  targets: string[];
  image?: string;
}

export interface ActionAssistantData {
  type: 'action-assistant';
  user: string;
  profileId?: string;
  prompt: string;
  image?: string;
  deliver: 'push' | 'thread' | 'both' | 'none';
  title: string;
}

export interface ActionNotificationControlData {
  type: 'action-notification-control';
  mode: 'enable' | 'disable';
  scope: 'global' | 'camera' | 'user';
  userId?: string;
  cameraId?: string;
}

export interface ActionHttpData extends RepeatSettings {
  type: 'action-http';
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  headers: Record<string, string>;
  body: string;
}

export interface ActionMqttData extends RepeatSettings {
  type: 'action-mqtt';
  topic: string;
  payload: string;
  retain: boolean;
}

export interface ActionDelayData {
  type: 'action-delay';
  duration: number;
  unit: 'seconds' | 'minutes' | 'hours';
}

export interface ActionVariableData {
  type: 'action-variable';
  variableName: string;
  operator: '=' | '+=' | '-=' | 'clear';
  value: string;
  scope?: 'run' | 'automation' | 'global';
  ttlMs?: number;
}

export interface ActionAutomationData {
  type: 'action-automation';
  automationId: string;
  mode: 'run' | 'enable' | 'disable';
  wait: boolean;
  inputs: Array<{ key: string; value: string }>;
}

export interface ActionPluginData extends RepeatSettings {
  type: 'action-plugin';
  pluginName: string;
  pluginInterface: string;
  method: string;
  params: Record<string, string>;
  config: Record<string, unknown>;
}

export interface TriggerGeofenceData {
  type: 'trigger-geofence';
  geofenceId: string;
  geofenceUserSecrets?: Record<string, string>;
  zoneName: string;
  latitude: number;
  longitude: number;
  radius: number;
  event: 'enter' | 'leave' | 'both';
  users: string[];
}

export interface ConditionTimeData {
  type: 'condition-time';
  startTime: string;
  endTime: string;
  startSun?: SunEvent;
  startOffset?: number;
  endSun?: SunEvent;
  endOffset?: number;
  days: number[];
}

export interface ActionCameraControlData {
  type: 'action-camera-control';
  cameraId: string;
  properties: Array<{ property: string; value: string }>;
}

export interface ActionRecordData {
  type: 'action-record';
  cameraId: string;
  minutes: Partial<Record<'high' | 'mid' | 'low', number>>;
  lock: boolean;
  lockDays: number;
}

export interface ActionImageInputData {
  type: 'action-image-input';
  source: string;
  variableName: string;
  resizeWidth?: number;
  resizeHeight?: number;
  resizeFit?: 'cover' | 'contain' | 'fill' | 'inside' | 'outside';
  outputFormat?: 'jpeg' | 'raw-rgb' | 'raw-rgba' | 'raw-gray';
}

export interface ActionOutputData {
  type: 'action-output';
  variables: Array<{ label: string; value: string }>;
}

export type AutomationNodeData =
  | TriggerDetectionData
  | TriggerSensorData
  | TriggerScheduleData
  | TriggerWebhookData
  | TriggerSystemData
  | TriggerManualData
  | TriggerGeofenceData
  | TriggerMqttData
  | TriggerSunData
  | ConditionIfElseData
  | ConditionSwitchData
  | ConditionSensorStateData
  | ConditionTimeData
  | ConditionWaitData
  | ConditionCooldownData
  | ActionSnapshotData
  | ActionSensorData
  | ActionNotificationData
  | ActionAssistantData
  | ActionNotificationControlData
  | ActionHttpData
  | ActionMqttData
  | ActionDelayData
  | ActionVariableData
  | ActionPluginData
  | ActionCameraControlData
  | ActionRecordData
  | ActionImageInputData
  | ActionOutputData
  | ActionAutomationData;

export type AliasedNodeData = AutomationNodeData & { alias?: string };

export type AutomationNode = Node<AutomationNodeData, Record<string, never>, AutomationNodeType>;
export type AutomationEdge = Edge<{ label?: string }>;

export type FlowRunStatus = 'success' | 'error' | 'running' | 'idle';

export interface AutomationFlow {
  _id: string;
  name: string;
  enabled: boolean;
  nodes: AutomationNode[];
  edges: AutomationEdge[];
  suppressDuplicates: boolean;
  singleExecution: boolean;
  restartOnTrigger?: boolean;
  requiresUpdate?: boolean;
  lockedBy?: ShownAutomation['lockedBy'];
  lastRun?: {
    status: FlowRunStatus;
    timestamp: number;
    error?: string;
  };
  createdAt: number;
  updatedAt: number;
}

export interface AutomationBlueprint {
  version: 1 | 2;
  name: string;
  description?: string;
  nodes: AutomationNode[];
  edges: AutomationEdge[];
  suppressDuplicates?: boolean;
  singleExecution?: boolean;
  restartOnTrigger?: boolean;
}

export type AutomationInputType = 'camera' | 'plugin' | 'sensor' | 'notification-targets' | 'system-target' | 'text';

export interface AutomationBlueprintInput {
  key: string;
  type: AutomationInputType;
  label?: string;
  interface?: string;
  sensorTypes?: string[];
  multiple?: boolean;
  placeholder?: string;
  default?: string;
}

export interface AutomationStoreBlueprint extends AutomationBlueprint {
  inputs?: AutomationBlueprintInput[];
}

export interface NodeDefinition {
  type: AutomationNodeType;
  category: AutomationNodeCategory;
  labelKey: InterfaceKey;
  descriptionKey: InterfaceKey;
  icon: Component;
  color: string;
  defaults: AutomationNodeData;
  supportsRepeat?: boolean;
  rights?: AccessRight[];
}

export function getNodeCategory(type: AutomationNodeType): AutomationNodeCategory {
  if (type.startsWith('trigger-')) return 'trigger';
  if (type.startsWith('condition-')) return 'condition';
  if (type === 'action-image-input' || type === 'action-output') return 'utility';
  return 'action';
}

export const SYSTEM_EVENT_KEYS: Record<TriggerSystemData['category'], Record<string, InterfaceKey>> = {
  system: {
    'system:started': 'automation_triggers.system.event_started',
    'system:shutdown': 'automation_triggers.system.event_shutdown',
    'camera:added': 'automation_triggers.system.event_camera_added',
    'camera:removed': 'automation_triggers.system.event_camera_removed',
  },
  plugin: {
    'plugin:started': 'automation_triggers.system.event_plugin_started',
    'plugin:stopped': 'automation_triggers.system.event_plugin_stopped',
    'plugin:error': 'automation_triggers.system.event_plugin_error',
    'plugin:notification': 'automation_triggers.system.event_plugin_notification',
  },
  camera: {
    'camera:connected': 'automation_triggers.system.event_camera_connected',
    'camera:disconnected': 'automation_triggers.system.event_camera_disconnected',
    'camera:frameworker:started': 'automation_triggers.system.event_frame_worker_started',
    'camera:frameworker:stopped': 'automation_triggers.system.event_frame_worker_stopped',
    'camera:property:changed': 'automation_triggers.system.event_property_changed',
    'sensor:added': 'automation_triggers.system.event_sensor_added',
    'sensor:deleted': 'automation_triggers.system.event_sensor_deleted',
  },
};

export const CATEGORY_COLORS: Record<AutomationNodeCategory, string> = {
  trigger: '#22c55e',
  condition: '#f59e0b',
  action: '#3b82f6',
  utility: '#8b5cf6',
};

export interface CuiAutomationToolbarProps {
  flow: AutomationFlow;
  editing?: boolean;
  showHistory?: boolean;
  editable?: boolean;
  deletable?: boolean;
  leftOffset?: number;
}

export interface CuiAutomationToolbarEmits {
  (e: 'update:name', name: string): void;
  (e: 'toggle-enabled'): void;
  (e: 'toggle-suppress-duplicates'): void;
  (e: 'toggle-single-execution'): void;
  (e: 'toggle-restart-on-trigger'): void;
  (e: 'show-history'): void;
  (e: 'delete'): void;
}

export interface CuiAutomationFlowCardProps {
  flow: ShownAutomation;
  selectionMode?: boolean;
  selected?: boolean;
}

export interface CuiAutomationFlowCardEmits {
  (e: 'click', event: MouseEvent): void;
  (e: 'more', event: MouseEvent): void;
  (e: 'toggle', value: boolean): void;
}

export interface CuiAutomationRunsDialogProps {
  flowId: string;
}

export interface CuiAutomationDraftDialogProps {
  onDraft: (draft: AutomationDraft) => void;
}

export interface CuiAutomationNodeConfigProps {
  node: AutomationNode;
}

export interface CuiAutomationNodeConfigEmits {
  (e: 'close'): void;
  (e: 'update:data', data: Partial<AutomationNodeData>): void;
  (e: 'duplicate'): void;
  (e: 'delete'): void;
}

export interface CuiAutomationCanvasProps {
  flow: AutomationFlow;
  mobile?: boolean;
  readonly?: boolean;
}

export interface CuiAutomationCanvasEmits {
  (e: 'node-select', nodeId: string | null): void;
  (e: 'change'): void;
  (e: 'clear'): void;
}

export interface CuiAutomationNodePaletteProps {
  mode?: 'drag' | 'click';
}

export interface CuiAutomationNodePaletteEmits {
  (e: 'node-click', type: AutomationNodeType): void;
  (e: 'drag-start', type: AutomationNodeType): void;
  (e: 'drag-end', type: AutomationNodeType, point: PaletteDragPoint | null): void;
}

export const CUI_AUTOMATION_NODE_PALETTE_DEFAULTS: { mode: 'drag' | 'click' } = {
  mode: 'drag',
};

export interface CuiAutomationMobileNodeConfigProps {
  node: {
    id: string;
    type?: string;
    data: AutomationNodeData;
  };
}

export interface ConfigNodeUpdateEmits {
  (e: 'update:data', data: Record<string, unknown>): void;
}

export interface ConfigNodeProps<T extends AutomationNodeData> {
  data: T;
}

export interface ConfigNodePropsWithId<T extends AutomationNodeData> extends ConfigNodeProps<T> {
  nodeId: string;
}

export interface ConfigActionHttpProps {
  data: ActionHttpData;
  nodeId: string;
}

export interface ConfigActionPluginProps {
  data: ActionPluginData;
  nodeId: string;
}

export interface ConfigActionSensorProps {
  data: ActionSensorData;
  nodeId: string;
}

export interface ConfigActionVariableProps {
  data: ActionVariableData;
  nodeId: string;
}

export interface ConfigActionSnapshotProps {
  data: ActionSnapshotData;
  nodeId: string;
}

export interface ConfigActionCameraControlProps {
  data: ActionCameraControlData;
  nodeId: string;
}

export interface ConfigActionRecordProps {
  data: ActionRecordData;
  nodeId: string;
}

interface LabelOption {
  labelKey: InterfaceKey;
  value: string;
}

export interface CameraControlPropertyDefinition {
  key: string;
  labelKey: InterfaceKey;
  inputType: 'boolean' | 'number' | 'select' | 'multiselect';
  min?: number;
  max?: number;
  step?: number;
  options?: LabelOption[];
  // multiselect values are JSON-encoded
  defaultValue: string;
}

const OBJECT_LABEL_OPTIONS: LabelOption[] = OBJECT_DETECTION_LABELS.map((label) => ({ labelKey: eventKindKey(label), value: label as string }));
const AUDIO_SOUND_OPTIONS: LabelOption[] = [
  ...BASE_AUDIO_LABELS.map((label) => ({ labelKey: audioLabelKey(label), value: label as string })),
  { labelKey: 'camera_settings.audio.other_sounds', value: 'other' },
];

export const CAMERA_CONTROL_PROPERTY_DEFINITIONS: CameraControlPropertyDefinition[] = [
  { key: 'detectionSettings.snooze', labelKey: 'camera_settings.general.snooze', inputType: 'boolean', defaultValue: 'false' },
  { key: 'disabled', labelKey: 'camera_settings.general.disable', inputType: 'boolean', defaultValue: 'false' },
  { key: 'privacy.enabled', labelKey: 'camera_settings.privacy.mode', inputType: 'boolean', defaultValue: 'true' },
  { key: 'privacy.pauseRecording', labelKey: 'camera_settings.privacy.pause_recording', inputType: 'boolean', defaultValue: 'false' },
  { key: 'recordingSettings.enabled', labelKey: 'camera_settings.recording.enabled', inputType: 'boolean', defaultValue: 'true' },
  {
    key: 'recordingSettings.mode',
    labelKey: 'camera_settings.recording.mode',
    inputType: 'select',
    options: [
      { labelKey: 'camera_settings.recording_mode.continuous', value: 'continuous' },
      { labelKey: 'camera_settings.recording_mode.event', value: 'event' },
      { labelKey: 'camera_settings.recording_mode.adhoc', value: 'adhoc' },
    ],
    defaultValue: 'continuous',
  },
  {
    key: 'recordingSettings.preBuffer',
    labelKey: 'camera_settings.recording.prebuffer_long',
    inputType: 'number',
    min: 0,
    max: 60,
    step: 1,
    defaultValue: '10',
  },
  {
    key: 'recordingSettings.sources',
    labelKey: 'camera_settings.recording.sources',
    inputType: 'multiselect',
    options: [
      { labelKey: 'live.quality.high', value: 'high' },
      { labelKey: 'live.quality.mid', value: 'mid' },
      { labelKey: 'live.quality.low', value: 'low' },
    ],
    defaultValue: '["high","mid","low"]',
  },
  { key: 'ptzAutotrack.enabled', labelKey: 'camera_settings.ptz.autotrack', inputType: 'boolean', defaultValue: 'false' },
  { key: 'ptzAutotrack.returnToHome', labelKey: 'camera_settings.ptz.return_home_long', inputType: 'boolean', defaultValue: 'false' },
  {
    key: 'ptzAutotrack.targetLabels',
    labelKey: 'camera_settings.ptz.target_labels_long',
    inputType: 'multiselect',
    options: OBJECT_LABEL_OPTIONS,
    defaultValue: '["person"]',
  },
  {
    key: 'ptzAutotrack.minConfidence',
    labelKey: 'camera_settings.ptz.min_confidence_long',
    inputType: 'number',
    min: 0.3,
    max: 1,
    step: 0.05,
    defaultValue: '0.5',
  },
  ...OBJECT_DETECTION_LABELS.map((label) => ({
    key: `detectionSettings.object.confidences.${label}`,
    labelKey: `camera_settings.detection.confidence_${label}` as const,
    inputType: 'number' as const,
    min: 0.3,
    max: 1,
    step: 0.05,
    defaultValue: '0.5',
  })),
  { key: 'detectionSettings.motion.timeout', labelKey: 'camera_settings.detection.motion_timeout_long', inputType: 'number', min: 10, defaultValue: '30' },
  {
    key: 'detectionSettings.motion.resolution',
    labelKey: 'camera_settings.detection.motion_resolution',
    inputType: 'select',
    options: [
      { labelKey: 'camera_settings.detection.motion_resolution_low', value: 'low' },
      { labelKey: 'camera_settings.detection.motion_resolution_medium', value: 'medium' },
      { labelKey: 'camera_settings.detection.motion_resolution_high', value: 'high' },
    ],
    defaultValue: 'low',
  },
  { key: 'detectionSettings.audio.timeout', labelKey: 'camera_settings.audio.timeout_long', inputType: 'number', min: 10, defaultValue: '30' },
  {
    key: 'detectionSettings.audio.minDecibels',
    labelKey: 'camera_settings.audio.min_volume',
    inputType: 'number',
    min: -100,
    max: 0,
    defaultValue: '-40',
  },
  {
    key: 'detectionSettings.audio.confidence',
    labelKey: 'camera_settings.audio.confidence',
    inputType: 'number',
    min: 0,
    max: 1,
    step: 0.05,
    defaultValue: '0.7',
  },
  {
    key: 'detectionSettings.audio.labels',
    labelKey: 'camera_settings.audio.sounds',
    inputType: 'multiselect',
    options: AUDIO_SOUND_OPTIONS,
    defaultValue: JSON.stringify(AUDIO_SOUND_OPTIONS.map((option) => option.value)),
  },
  { key: 'detectionSettings.object.suppressStatic', labelKey: 'camera_settings.detection.suppress_static', inputType: 'boolean', defaultValue: 'true' },
  { key: 'detectionSettings.object.timeout', labelKey: 'camera_settings.detection.object_timeout_long', inputType: 'number', min: 10, defaultValue: '15' },
  {
    key: 'detectionSettings.face.confidence',
    labelKey: 'camera_settings.face.confidence',
    inputType: 'number',
    min: 0,
    max: 1,
    step: 0.05,
    defaultValue: '0.5',
  },
  {
    key: 'detectionSettings.face.matchSensitivity',
    labelKey: 'camera_settings.face.sensitivity',
    inputType: 'select',
    options: [
      { labelKey: 'camera_settings.face.sensitivity_strict', value: 'strict' },
      { labelKey: 'camera_settings.face.sensitivity_balanced', value: 'balanced' },
      { labelKey: 'camera_settings.face.sensitivity_relaxed', value: 'relaxed' },
    ],
    defaultValue: 'balanced',
  },
  {
    key: 'detectionSettings.licensePlate.confidence',
    labelKey: 'camera_settings.plate.confidence_long',
    inputType: 'number',
    min: 0,
    max: 1,
    step: 0.05,
    defaultValue: '0.3',
  },
  {
    key: 'detectionSettings.licensePlate.ocrConfidence',
    labelKey: 'camera_settings.plate.reading_confidence_long',
    inputType: 'number',
    min: 0,
    max: 1,
    step: 0.05,
    defaultValue: '0.9',
  },
  {
    key: 'detectionSettings.licensePlate.minLength',
    labelKey: 'camera_settings.plate.min_length',
    inputType: 'number',
    min: 1,
    max: 10,
    step: 1,
    defaultValue: '4',
  },
  { key: 'detectionSettings.sensor.timeout', labelKey: 'camera_settings.detection.sensor_timeout_long', inputType: 'number', min: 10, defaultValue: '30' },
  { key: 'detectionSettings.cascadeDetection', labelKey: 'camera_settings.detection.cascade', inputType: 'boolean', defaultValue: 'true' },
  {
    key: 'detectionSettings.cascadeTimeout',
    labelKey: 'camera_settings.detection.cascade_timeout_long',
    inputType: 'number',
    min: 1,
    max: 300,
    defaultValue: '10',
  },
  {
    key: 'frameWorkerSettings.mainStreamAnalysis',
    labelKey: 'camera_settings.decoder.main_stream_analysis',
    inputType: 'boolean',
    defaultValue: 'false',
  },
  {
    key: 'snapshotSettings.mode',
    labelKey: 'camera_settings.snapshot.mode_long',
    inputType: 'select',
    options: [
      { labelKey: 'camera_settings.snapshot_mode.interval', value: 'interval' },
      { labelKey: 'camera_settings.snapshot_mode.onView', value: 'onView' },
      { labelKey: 'camera_settings.snapshot_mode.onDemand', value: 'onDemand' },
    ],
    defaultValue: 'interval',
  },
  {
    key: 'snapshotSettings.interval',
    labelKey: 'camera_settings.snapshot.interval_long',
    inputType: 'number',
    min: 10,
    max: 3600,
    defaultValue: '60',
  },
  { key: 'snapshotSettings.maxAge', labelKey: 'camera_settings.snapshot.max_age_long', inputType: 'number', min: 10, max: 3600, defaultValue: '60' },
];

export interface ConfigActionDelayProps {
  data: ActionDelayData;
}

export interface ConfigActionImageInputProps {
  data: ActionImageInputData;
  nodeId: string;
}

export interface ConfigActionNotificationProps {
  data: ActionNotificationData;
  nodeId: string;
}

export interface ConfigActionAssistantProps {
  data: ActionAssistantData;
  nodeId: string;
}

export interface ConfigActionNotificationControlProps {
  data: ActionNotificationControlData;
}

export interface ConfigActionOutputProps {
  data: ActionOutputData;
  nodeId: string;
}

export interface ConfigConditionIfElseProps {
  data: ConditionIfElseData;
  nodeId: string;
}

export interface ConfigConditionSwitchProps {
  data: ConditionSwitchData;
  nodeId: string;
}

export interface ConfigConditionSensorStateProps {
  data: ConditionSensorStateData;
  nodeId: string;
}

export interface ConfigConditionTimeProps {
  data: ConditionTimeData;
  nodeId: string;
}

export interface ConfigTriggerDetectionProps {
  data: TriggerDetectionData;
}

export interface ConfigTriggerSensorProps {
  data: TriggerSensorData;
}

export interface ConfigTriggerScheduleProps {
  data: TriggerScheduleData;
}

export interface ConfigTriggerWebhookProps {
  data: TriggerWebhookData;
}

export interface ConfigTriggerMqttProps {
  data: TriggerMqttData;
}

export interface ConfigActionMqttProps {
  data: ActionMqttData;
  nodeId: string;
}

export interface ConfigTriggerSystemProps {
  data: TriggerSystemData;
}

export interface ConfigTriggerManualProps {
  data: TriggerManualData;
}

export interface ConfigTriggerGeofenceProps {
  data: TriggerGeofenceData;
}

export type DurationUnit = 'seconds' | 'minutes' | 'hours';

export const UNIT_MS: Record<DurationUnit, number> = { seconds: 1000, minutes: 60_000, hours: 3_600_000 };

export interface DurationInputProps {
  modelValue?: number;
  max?: number;
  defaultUnit?: DurationUnit;
  placeholder?: string;
  disabled?: boolean;
}

export interface DurationInputEmits {
  (e: 'update:modelValue', value: number | undefined): void;
}

export interface ConfigTriggerSunProps {
  data: TriggerSunData;
}

export interface ConfigConditionWaitProps {
  data: ConditionWaitData;
  nodeId: string;
}

export interface ConfigConditionCooldownProps {
  data: ConditionCooldownData;
  nodeId: string;
}

export interface ConfigActionAutomationProps {
  data: ActionAutomationData;
  nodeId: string;
}

export interface VariableSuggestionsProps {
  variables: { label: string; value: string }[];
}

export interface VariableSuggestionsEmits {
  (e: 'select', value: string): void;
}

export interface VariableInputProps {
  modelValue: string;
  nodeId: string;
  placeholder?: string;
}

export interface VariableInputEmits {
  (e: 'update:modelValue', value: string): void;
}
