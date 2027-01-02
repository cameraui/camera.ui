import type { BaseCamera, CameraActivityMode, Point, PropertySpecOverride, SENSOR_META, SensorSourceState, SensorType, Severity, UnitSystem } from '@camera.ui/sdk';
import type { AccessRights, CameraInputSettings } from '@camera.ui/sdk/internal';
import type { Types } from '@eneris/push-receiver/dist/client.js';
import type { AccessGrant } from '../../access/grants.js';
import type { NotificationSource } from '../../manager/types.js';
import type { WorkerUpdate } from '../../workers/lifecycle/update.js';
import type { NotificationBellSettings } from '../schemas/notifications.schema.js';
import type {
  AssistantLimit,
  HOME_ACTIONS,
  HOME_BREAKPOINTS,
  HOME_CAMERA_FOLLOW,
  HOME_DOCK_KEYS,
  HOME_ORIENTATIONS,
  HOME_WIDGET_KINDS,
  LanguageAbbreviations,
  UserLanguage,
} from '../schemas/users.schema.js';
import type { NavLayoutSettings } from '../types/index.js';

export interface DBCamera extends BaseCamera {
  sources: CameraInputSettings[];
  pipNativeId?: string;
  workerAgentId?: string;
  workerOnly?: boolean;
  roomId: string | null;
}

export interface DBPlugin {
  readonly _id: string;
  pluginName: string;
  workerAgentId?: string;
  workerOnly?: boolean;
}

export interface DBUserTwoFactor {
  enabled: boolean;
  secret?: string;
  backupCodes?: string[];
  verifiedAt?: Date;
}

export interface DBUser {
  readonly _id: string;
  avatar: string;
  username: string;
  password: string;
  role: DBRoles;
  access: AccessGrant[];
  firstLogin: boolean;
  shared?: boolean;
  assistantLimit?: AssistantLimit | null;
  preferences: DBUserPreferences;
  twoFactor?: DBUserTwoFactor;
}

export interface DBRole {
  readonly _id: string;
  name: string;
  rights: AccessRights;
}

export interface DBBackupSchedulerLastRun {
  timestamp: number;
  status: 'success' | 'error';
  message?: string;
  filename?: string;
  durationMs?: number;
}

export interface DBBackupSchedulerSettings {
  enabled: boolean;
  interval: 'daily' | 'weekly' | 'monthly';
  // "HH:mm" local time
  time: string;
  // 0 (Sunday) to 6
  weekday: number;
  // 1 to 28
  dayOfMonth: number;
  // archive count
  retention: number;
  // empty = <storage>/backups
  destinationPath: string;
  lastRun?: DBBackupSchedulerLastRun;
}

export interface DBTrainingSettings {
  enabled: boolean;
  secondLook: boolean;
  perCameraLimit: number;
  minIntervalSeconds: number;
  retentionDays: number;
}

export type TrainingBoxSource = 'object' | 'static' | 'extra' | 'face' | 'plate' | 'suggestion' | 'drawn' | 'copied';

export interface DBTrainingCandidateBox {
  label: string;
  // normalized top-left box
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  source: TrainingBoxSource;
  score?: number;
  proposal?: number;
}

export type TrainingSelection = 'scored' | 'random';

export interface TrainingSource {
  width: number;
  height: number;
  stream: 'main' | 'sub';
}

export interface DBTrainingCandidateMeta {
  appVersion: string;
  detector?: { plugin: string; pluginVersion?: string };
  selection?: TrainingSelection;
  selectionScore?: number;
  source?: TrainingSource;
  infrared?: boolean;
}

export interface DBTrainingCandidate {
  id: string;
  cameraId: string;
  eventId: string;
  createdAt: number;
  status: 'new' | 'verified';
  boxes: DBTrainingCandidateBox[];
  proposals?: DBTrainingCandidateBox[];
  meta?: DBTrainingCandidateMeta;
  reviewMs?: number;
  submittedAt?: number;
  upload?: 'queued' | 'uploading' | 'failed';
  uploadError?: string;
}

export interface DBAuditSettings {
  retentionDays: number;
}

export interface DBSettings {
  version: string;
  instanceId?: string;
  knownWorkers?: DBKnownWorker[];
  workerCredentials?: DBWorkerCredential[];
  workerPairings?: DBWorkerPairing[];
  workerLastShutdown?: DBWorkerLastShutdown;
  workerReleases?: Record<string, DBWorkerRelease>;
  workerUpdates?: Record<string, WorkerUpdate>;
  backupScheduler?: DBBackupSchedulerSettings;
  notificationsSuppressed?: boolean;
  notificationsMutedCameras?: string[];
  training?: DBTrainingSettings;
  audit?: DBAuditSettings;
  restoreGeneration?: string;
  backupKeyConfirmedAt?: number;
  lastBackupAt?: number;
  language?: LanguageAbbreviations;
  unitSystem?: UnitSystem;
  location?: DBLocation;
}

export interface DBLocation {
  latitude: number;
  longitude: number;
}

export interface DBKnownWorker {
  agentId: string;
  name: string;
  displayName?: string;
  serverAddresses?: string[];
  lastSeen: number;
  version?: string;
  protocol?: number;
}

export interface DBWorkerCredential {
  agentId: string;
  name: string;
  user: string;
  secret: string;
  createdAt: number;
}

export interface DBWorkerPairing {
  code: string;
  expiresAt: number;
  replaces?: string;
}

export interface DBWorkerLastShutdown {
  runId: string;
  at: number;
  upt: number;
  hostBootId?: string;
  reason: string;
  holds: Record<string, { until: number; untilUpt: number }>;
}

export interface DBWorkerRelease {
  from: string;
  at: number;
  runId: string;
}

export interface DBServer {
  serverAddresses: string[];
  localUrl?: string;
}

export type DBRemoteDirectMode = 'cloudflare' | 'customDomain';
export type DBCloudflareMode = 'quick' | 'token' | 'managed';

export interface DBRemote {
  enabled: boolean;
  directEnabled: boolean;
  relay: boolean;
  directMode: DBRemoteDirectMode;
  customDomain: {
    url: string | null;
  };
  cloudflare: {
    mode: DBCloudflareMode;
    hostname: string | null;
    token: string | null;
    tunnelId: string | null;
  };
}

export type DBMqttProtocol = 'mqtt' | 'mqtts';
export type DBMqttMode = 'external' | 'embedded';
export type DBMqttPlaintext = 'network' | 'local';

export interface DBLevel {
  id: string;
  name: string;
  order: number;
}

export interface DBRoom {
  id: string;
  name: string;
  levelId: string | null;
  outdoor: boolean;
  publicSpace: boolean;
  note: string;
}

export interface DBRoomCatalog {
  version: number;
  updatedAt: number;
  levels: DBLevel[];
  rooms: DBRoom[];
}

export interface DBFloorPlanRoom {
  id: string;
  roomId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DBFloorPlanCamera {
  cameraId: string;
  roomId: string;
  note: string;
  x: number;
  y: number;
  rotation: number;
  fov: number;
  range: number;
}

export type DBFloorPlanConnectionType = 'door' | 'opening' | 'stairs';

export interface DBFloorPlanConnection {
  id: string;
  fromRoomId: string;
  toRoomId: string;
  fromShapeId: string | null;
  toShapeId: string | null;
  offset: number | null;
  width: number;
  note: string;
  type: DBFloorPlanConnectionType;
}

export interface DBFloorPlanSensor {
  sensorId: string;
  sensorType: string;
  roomId: string;
  connectionId: string | null;
  note: string;
  x: number;
  y: number;
}

export interface DBFloorPlan {
  version: number;
  updatedAt: number;
  north: number | null;
  rooms: DBFloorPlanRoom[];
  connections: DBFloorPlanConnection[];
  cameras: DBFloorPlanCamera[];
  sensors: DBFloorPlanSensor[];
}

export interface DBMqtt {
  enabled: boolean;
  mode: DBMqttMode;
  broker: {
    port: number;
    username: string | null;
    password: string | null;
    plaintext: DBMqttPlaintext;
    tls: {
      enabled: boolean;
      port: number;
    };
  };
  host: string | null;
  port: number;
  protocol: DBMqttProtocol;
  username: string | null;
  password: string | null;
  clientId: string;
  topicPrefix: string;
  tls: {
    rejectUnauthorized: boolean;
    ca: string | null;
    cert: string | null;
    key: string | null;
  };
  haDiscovery: {
    enabled: boolean;
    prefix: string;
  };
}

export type DBAssistantBuiltinProvider = 'openai-compatible' | 'ollama' | 'openai' | 'anthropic' | 'gemini' | 'openrouter';

export type DBAssistantProvider = DBAssistantBuiltinProvider | (string & {});

export type DBAssistantReasoning = 'default' | 'off' | 'low' | 'high';

export interface DBAssistantSecret {
  encrypted: string;
  iv: string;
}

export interface DBAssistantMcpServer {
  id: string;
  name: string;
  url: string;
  token: DBAssistantSecret | null;
  enabled: boolean;
  insecure: boolean;
  userAccess: boolean;
  toolApproval: Record<string, boolean>;
}

export interface DBAssistantModelCapabilities {
  toolCalling: boolean;
  vision: boolean | null;
  testedAt: number;
  latencyMs: number;
  error: string | null;
}

export interface DBAssistantModelPrice {
  input: number;
  cachedInput: number | null;
  output: number;
}

export interface DBAssistantModel {
  readonly _id: string;
  name: string;
  provider: DBAssistantProvider;
  baseURL: string | null;
  apiKey: DBAssistantSecret | null;
  model: string;
  sendImages: boolean;
  userAccess: boolean;
  enabled: boolean;
  contextTokens: number | null;
  toolRouting: boolean | null;
  price: DBAssistantModelPrice | null;
  capabilities: DBAssistantModelCapabilities | null;
}

export interface DBAssistantPluginAccess {
  pluginId: string;
  modelId: string;
}

export interface DBAssistant {
  enabled: boolean;
  models: DBAssistantModel[];
  defaultModelId: string | null;
  plugins: DBAssistantPluginAccess[];
  language: LanguageAbbreviations | null;
  maxIterations: number;
  maxToolCalls: number;
  contextTokens: number;
  reasoning: DBAssistantReasoning;
  systemPromptExtra: string;
  mcpEnabled: boolean;
  mcpWrites: boolean;
  mcpServers: DBAssistantMcpServer[];
  memoryEnabled: boolean;
  historyThreads: number;
  historyImages: number;
  terminalEnabled: boolean;
  webSearchEnabled: boolean;
}

export type DBAssistantScheduleDelivery = 'push' | 'thread' | 'both';

export interface DBAssistantSchedule {
  readonly _id: string;
  userId: string;
  title: string;
  prompt: string;
  cron: string;
  timezone: string;
  profileId?: string | null;
  modelId?: string | null;
  deliver: DBAssistantScheduleDelivery;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
  lastRun?: { at: number; status: 'success' | 'error'; message?: string };
}

export interface DBAssistantMemoryFact {
  readonly _id: string;
  userId: string;
  text: string;
  source?: string;
  createdAt: number;
  updatedAt: number;
}

export interface DBAssistantUsageMonth {
  userId: string;
  month: string;
  provider: DBAssistantProvider;
  model: string;
  runs: number;
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  reasoningTokens: number;
  costUsd: number;
  updatedAt: number;
}

export interface DBAssistantSpending {
  day: string;
  dayUsd: number;
  month: string;
  monthUsd: number;
}

export interface DBAssistantProfile {
  readonly _id: string;
  userId: string;
  name: string;
  modelId: string;
  disabledGroups: string[];
  instructions: string;
  createdAt: number;
  updatedAt: number;
}

export interface DBAssistantAttachmentImage {
  data: string;
  mimeType: string;
  caption?: string;
}

export interface DBAssistantAttachmentReference {
  kind: 'event' | 'episode' | 'camera' | 'download';
  id: string;
  label?: string;
  cameraId?: string;
  timestamp?: number;
  url?: string;
}

export interface DBAssistantCardItem {
  label: string;
  value?: string;
  note?: string;
  severity?: 'ok' | 'warn' | 'error' | 'info';
  share?: number;
  episodeId?: string;
  eventId?: string;
}

export interface DBAssistantCard {
  kind: 'day_recap' | 'system_health' | 'list';
  title: string;
  subtitle?: string;
  items: DBAssistantCardItem[];
  footer?: string;
}

export interface DBAssistantAttachmentNotice {
  capability: 'vision' | 'tools';
  model: string;
}

export interface DBAssistantAttachment {
  images: DBAssistantAttachmentImage[];
  references: DBAssistantAttachmentReference[];
  cards?: DBAssistantCard[];
  settings?: string[];
  notices?: DBAssistantAttachmentNotice[];
}

export interface DBAssistantStoredImage {
  data: Uint8Array;
  mimeType: string;
  caption?: string;
}

export interface DBAssistantAttachmentRecord {
  toolCallId: string;
  images: DBAssistantStoredImage[];
  references: DBAssistantAttachmentReference[];
  cards?: DBAssistantCard[];
  settings?: string[];
  notices?: DBAssistantAttachmentNotice[];
}

export interface DBAssistantThreadMeta {
  readonly _id: string;
  userId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messageCount: number;
  imageCount: number;
  modelId?: string;
  pinned?: boolean;
  access?: string;
  browser?: string;
}

export interface DBAssistantThread extends DBAssistantThreadMeta {
  messages: unknown[];
  attachments: Record<string, DBAssistantAttachment>;
}

export interface ServerOAuthCredentials {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  scopes: string[];
  grant_id: string;
  server_id: string;
  needs_reauth?: boolean;
}

export interface DBCloud {
  name?: string;
  oauth?: ServerOAuthCredentials;
  pending_pair?: {
    device_code: string;
    user_code: string;
    interval: number;
    expires_at: number;
  };
  push?: Partial<Types.ClientConfig>;
  registrationId?: string;
}

export type DBRoles = 'master' | 'admin' | 'user';

export type ShortcutType = 'camera' | 'sensor';

export type SensorShortcutType = `${Extract<(typeof SENSOR_META)[number], { shortcutable: true }>['type']}`;

export interface DBShortcutBase {
  readonly _id: string;
  points: Point;
}

export interface DBCameraShortcut extends DBShortcutBase {
  type: 'camera';
  cameraId: string;
}

export interface DBSensorShortcut extends DBShortcutBase {
  type: 'sensor';
  sensorId: string;
  sensorType: SensorShortcutType;
}

export type DBShortcut = DBCameraShortcut | DBSensorShortcut;

export type EventTypesByCamera = Record<string, string[]>;

export type EventTypesField = 'hiddenEventTypes' | 'shownEventTypes';

// prettier-ignore
export type DBUserCameraPreferences = Record<
  string,
  | {
    shortcuts: DBShortcut[];
    hiddenEventTypes?: string[];
    shownEventTypes?: string[];
  }
  | undefined
>;

export interface DBRecordingsFilters {
  contentKind?: 'all' | 'events' | 'episodes';
  favoritesOnly?: boolean;
  filterLogicTriggers?: 'and' | 'or';
  filterLogicAttributes?: 'and' | 'or';
  rooms?: string[];
  cameraIds?: string[];
  eventTypes?: string[];
  audioLabels?: string[];
  hasAttributes?: string[];
  vehicleColors?: string[];
  vehicleTypes?: string[];
  sensorEvents?: string[];
  gridRegions?: { col: number; row: number; w: number; h: number }[];
  minConfidence?: number;
  onlyWithRecordings?: boolean;
}

export interface DBCameraRecordingsFilter {
  types?: string[];
  sensorEvents?: string[];
  audioLabels?: string[];
  vehicleColors?: string[];
  vehicleTypes?: string[];
  minConfidence?: number;
}

export interface DBTimelineFilter {
  hiddenTypes?: string[];
  scope?: 'camera' | 'all';
  onlyMatches?: boolean;
}

export interface DBTimelinePreferences extends DBTimelineFilter {
  cameras?: Record<string, DBTimelineFilter | undefined>;
}

export interface DBHiddenDevice {
  id: string;
  name: string;
  model?: string;
}

export interface DBHiddenSensor {
  pluginName: string;
  id: string;
}

export interface DBUserPreferences {
  language?: UserLanguage;
  navLayout?: NavLayoutSettings | null;
  camview: {
    views: DBCamviewLayout[];
  };
  cameras: DBUserCameraPreferences;
  discovery?: {
    hiddenDevices: DBHiddenDevice[];
    hiddenSensors: DBHiddenSensor[];
  };
  recordings?: {
    ungrouped?: boolean;
    filters?: DBRecordingsFilters;
    cameras?: Record<string, DBCameraRecordingsFilter | undefined>;
  };
  home?: {
    hiddenCameras?: string[];
    profiles?: DBHomeProfile[];
  };
  timeline?: DBTimelinePreferences;
}

export type DBHomeBreakpoint = (typeof HOME_BREAKPOINTS)[number];

export type DBHomeWidgetKind = (typeof HOME_WIDGET_KINDS)[number];
export type DBHomeAction = (typeof HOME_ACTIONS)[number];
export type DBHomeCameraFollow = (typeof HOME_CAMERA_FOLLOW)[number];

export type DBHomeDockKey = (typeof HOME_DOCK_KEYS)[number];

export type DBHomeOrientation = (typeof HOME_ORIENTATIONS)[number];

export interface DBHomeWidgetPosition {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DBHomeWidget {
  id: string;
  kind: DBHomeWidgetKind;
  ref?: string;
  layout?: DBHomeWidgetPosition;
  fit?: DBCamviewCardFit;
  cameras?: string[];
  rotate?: number;
  follow?: DBHomeCameraFollow;
  name?: string;
  sensors?: string[];
  room?: string;
  actions?: DBHomeAction[];
  minutes?: number;
}

export interface DBHomePage {
  id: string;
  size?: DBHomeBreakpoint;
  autoAdd: boolean;
  showDock?: boolean;
  widgets: DBHomeWidget[];
  hidden: string[];
}

export interface DBHomeProfileRule {
  orientation?: DBHomeOrientation;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
}

export interface DBHomeProfile {
  id: string;
  name?: string;
  rule?: DBHomeProfileRule;
  pages: DBHomePage[];
  dock?: DBHomeDockKey[];
  rooms?: string[];
  hiddenRooms?: string[];
}

export interface DBInstanceCredentials {
  username: string;
  encryptedPassword: string;
  iv: string;
}

export interface DBInstanceCachedUser {
  _id: string;
  username: string;
  role: DBRoles;
  avatar?: string;
}

export interface DBInstanceTokenCache {
  accessToken: string;
  refreshToken: string;
  cachedAt: number;
  user?: DBInstanceCachedUser;
}

export interface DBInstance {
  id: string;
  name: string;
  url: string;
  remoteHomeId?: string;
  certificateFingerprint?: string;
  credentials?: DBInstanceCredentials;
  tokenCache?: DBInstanceTokenCache;
  favorite?: boolean;
  addedAt: number;
  addedBy: string;
  pending2fa?: number;
}

export interface DBInstancesConfig {
  homeId: string;
}

export type DBCamviewViewSize = 1 | 4 | 6 | 7 | 9 | 10 | 12 | 13 | 15 | 16 | 20 | 26 | 32 | 40 | 46 | 52 | 58 | 64;

export type DBCamviewCardFit = 'aspect' | 'contain' | 'fill' | 'cover';

export type CamviewSettingsLayoutMode = 'view';

export interface DBCamviewLayout {
  readonly _id: string;
  name: string;
  viewSize: DBCamviewViewSize;
  cameras: DBCamviewLayoutCamera[];
  type: CamviewSettingsLayoutMode;
  cardFit?: DBCamviewCardFit;
  activityMode?: CameraActivityMode | null;
}

export interface DBCamviewLayoutCamera {
  index: number;
  cameraId: string;
  colSpan?: number;
  rowSpan?: number;
  x?: number;
  y?: number;
  activityMode?: CameraActivityMode;
  snapshotInterval?: number;
  group?: string[];
  rotate?: number;
  follow?: DBHomeCameraFollow;
}

export type DBPluginStorageValue = Record<string, any>;

export interface DBShare {
  readonly _id: string;
  code: string;
  cameraId: string;
  sourceId: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  maxViewers: number;
  currentViewers: number;
  totalViews: number;
  revoked: boolean;
  label?: string;
  turn?: boolean;
}

export interface PluginData {
  pluginName: string;
  id?: string;
  version?: string;
}

export interface DBAutomationNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: Record<string, unknown>;
}

export interface DBAutomationEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
}

export interface DBAutomation {
  readonly _id: string;
  name: string;
  enabled: boolean;
  nodes: DBAutomationNode[];
  edges: DBAutomationEdge[];
  suppressDuplicates: boolean;
  singleExecution: boolean;
  restartOnTrigger?: boolean;
  requiresUpdate?: boolean;
  lastRun?: {
    status: 'success' | 'error' | 'running' | 'idle';
    timestamp: number;
    error?: string;
  };
  createdAt: number;
  updatedAt: number;
}

export interface DBSensor {
  readonly _id: string;
  nativeId?: string;
  pluginInfo: { id: string; name: string };
  type: SensorType;
  name: string;
  displayName?: string;
  assignedCameraIds: string[];
  boundCameraId?: string;
  deviceId?: string;
  primary?: boolean;
  roomId?: string;
  exposed: boolean;
  origin?: string;
  address?: string;
  sourceState?: SensorSourceState;
  state?: Record<string, unknown>;
  capabilities?: string[];
  propertySpecs?: Record<string, PropertySpecOverride>;
  createdAt: number;
  updatedAt: number;
}

export interface DBSensorDevice {
  readonly _id: string;
  pluginInfo?: { id: string; name: string };
  nativeId?: string;
  name: string;
  displayName?: string;
  manufacturer?: string;
  model?: string;
  firmware?: string;
  serialNumber?: string;
  createdAt: number;
  updatedAt: number;
}

export interface DBSensorHistoryEntry {
  sensorId: string;
  property: string;
  value: string | number | boolean | null;
  timestamp: number;
}

export interface DBDownloadEntry {
  readonly _id: string;
  filePath: string;
  filename: string;
  mimeType: string;
  expiresAt: number;
  cleanup: 'never' | 'on-expiry' | 'on-download';
  streaming?: boolean;
  markerPath?: string;
}

export interface DBWorkerState {
  agentId: string;
  connection?: DBWorkerConnection;
  bootIds?: string[];
  unpaired?: { reason: string; at: number };
  usedCodes?: string[];
  refused?: { hash: string; reason: string };
}

export interface DBWorkerConnection {
  master: string;
  leafPort: number;
  user: string;
  secret: string;
  ca: string;
  pairingCode?: string;
  configuredMaster?: string;
  apiPort?: number;
}

export interface DBWebPushKeys {
  publicKey: string;
  privateKey: JsonWebKey;
  imageKey: string;
}

export interface DBWebPushDevice {
  readonly _id: string;
  ownerUserId: string;
  name: string;
  active: boolean;
  endpoint: string;
  p256dh: string;
  auth: string;
  createdAt: number;
  sessionDeviceId?: string;
}

export interface DBPrivacySpan {
  cameraId: string;
  from: number;
  to: number;
}

export interface DBPushSession {
  readonly _id: string;
  pluginName: string;
  ownerUserId: string;
  sessionDeviceId: string;
}

export interface DBNotificationSettings {
  readonly _id: string;
  enabled: boolean;
  // automation mute, separate from the user's own enabled toggle
  suppressed?: boolean;
  // null mutes until lifted by hand
  mutedUntil?: number | null;
  mutedCameras?: Record<string, number | null>;
  sources?: Record<string, boolean>;
  systemTypes?: Record<string, boolean>;
  sensors?: Record<string, boolean>;
  bell?: NotificationBellSettings;
  quietHours?: {
    from: string;
    to: string;
    timezone: string;
  };
}

export interface StoredNotification {
  id: string;
  createdAt: number;
  seenAt: number | null;
  title: string;
  subtitle?: string;
  body?: string;
  severity?: Severity;
  tag?: string;
  imageUrl?: string;
  videoUrl?: string;
  deepLink?: string;
  source: NotificationSource;
  data?: Record<string, unknown>;
  silent?: boolean;
  bucket?: string;
  listOnly?: boolean;
  log?: NotificationLogBurst;
  sourceName?: string;
  cameraName?: string;
  inBell?: boolean;
  muted?: boolean;
}

export interface NotificationLogMessage {
  text: string;
  count: number;
  lastAt: number;
}

export interface NotificationLogBurst {
  count: number;
  lastAt: number;
  messages: NotificationLogMessage[];
}

export interface DBNotificationEntry extends Omit<StoredNotification, 'seenAt' | 'bucket' | 'sourceName' | 'cameraName' | 'inBell' | 'muted'> {
  bucket: string;
  recipients: string[];
  seenBy: Record<string, number>;
}

export interface DBNotificationHistory {
  readonly _id: string; // userId
  items: StoredNotification[];
}
