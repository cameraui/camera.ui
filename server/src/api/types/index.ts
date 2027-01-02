import { numberFromEnv } from '../utils/utils.js';

import type { UsableNetworkAddress } from '@camera.ui/common/network';
import type { AssignedPlugin, CameraZones, PluginAssignments, PluginContract, ProbeConfig, SchemaConfig, SensorType } from '@camera.ui/sdk';
import type { AccessRights } from '@camera.ui/sdk/internal';
import type { Readable } from 'node:stream';
import type { AccessView, ScopedRights } from '../../access/access.js';
import type { StepRefusal } from '../../access/automations.js';
import type { ApplicationResponse, DeviceSourceType } from '../../go2rtc/types.js';
import type { PLUGIN_STATUS } from '../../plugins/types.js';
import type { AuthConfig } from '../../rpc/interfaces/config.js';
import type { SensorTile } from '../../sensors/tiles.js';
import type { DBAutomation, DBCamera, DBCamviewLayout, DBNotificationSettings, DBRemote, DBRoles, DBServer, DBUser, StoredNotification } from '../database/types.js';
import type {
  AssistantChatCancelInput,
  AssistantChatResumeInput,
  AssistantMemoryParamsInput,
  AssistantProfileParamsInput,
  AssistantProfilesQueryInput,
  AssistantScheduleParamsInput,
  AssistantSearchInput,
  AssistantThreadParamsInput,
  BranchAssistantThreadInput,
  CreateAssistantProfileInput,
  CreateAssistantScheduleInput,
  PatchAssistantInput,
  PatchAssistantProfileInput,
  PatchAssistantScheduleInput,
  PatchAssistantThreadInput,
  ReplaceAssistantThreadMessagesInput,
  TestAssistantInput,
} from '../schemas/assistant.schema.js';
import type {
  Disable2FAInput,
  Enable2FAInput,
  OAuthTokenInput,
  PushTokenInput,
  RefreshTokenInput,
  RegenerateBackupCodesInput,
  Setup2FAInput,
  Verify2FAInput,
} from '../schemas/auth.schema.js';
import type {
  BulkDeleteAutomationsInput,
  BulkPatchAutomationsInput,
  ClearAutomationVariableInput,
  CreateAutomationInput,
  DraftAutomationInput,
  ImportBlueprintInput,
  PatchAutomationInput,
} from '../schemas/automations.schema.js';
import type {
  BackupKeyBodyInput,
  ConfirmRestoreInput,
  CreateMoveInput,
  CreateRestoreUploadInput,
  MovePeerInput,
  PatchBackupSchedulerSettingsInput,
  RestoreBackupInput,
  RestorePluginInput,
  RestoreUploadParamsInput,
  ScheduledBackupParamsInput,
  StartMovePullInput,
} from '../schemas/backup.schema.js';
import type {
  BulkDeleteCamerasInput,
  BulkPatchCamerasInput,
  CameraParamsInput,
  CreateCameraInput,
  PatchCameraInput,
  PreviewCameraInput,
  SnapshotQueryInput,
  StreamParamsInput,
  StreamQueryInput,
} from '../schemas/cameras.schema.js';
import type { PaginationQueryInput } from '../schemas/common.schema.js';
import type { ConfigQueryInput, PatchConfigInput } from '../schemas/config.schema.js';
import type { FilesParamsInput } from '../schemas/files.schema.js';
import type { FrameWorkerParamsInput } from '../schemas/frameWorkers.schema.js';
import type { PatchGo2RtcConfigInput } from '../schemas/go2rtc.schema.js';
import type { BulkDeleteInstancesInput, CreateInstanceInput, InstanceLoginInput, UpdateInstanceInput } from '../schemas/instances.schema.js';
import type { PatchMqttInput, TestMqttInput } from '../schemas/mqtt.schema.js';
import type {
  NotificationClearQueryInput,
  NotificationFilter,
  NotificationIdsInput,
  NotificationListQueryInput,
  NotificationMuteInput,
  NotificationSeenInput,
  NotificationTileChoicesQueryInput,
  NotificationTileCommandInput,
  NotificationTileParamsInput,
  NotificationTilesQueryInput,
  NotificationUnmuteQueryInput,
  UpdateDeviceInput,
} from '../schemas/notifications.schema.js';
import type { ActionPluginInput, BulkInstallPluginsInput, BulkPluginNamesInput, InstallPluginInput, RemoveStorageQueryInput } from '../schemas/plugins.schema.js';
import type { CloudflareManagedConnectInput, PairInitInput, PairPollInput, PatchRemoteInput, PutRelayInput, PutWebrtcInput } from '../schemas/remote.schema.js';
import type { CreateSensorDeviceInput, CreateVirtualSensorInput, PatchSensorDeviceInput, PatchSensorInput, SensorCommandInput } from '../schemas/sensors.schema.js';
import type {
  DiagnosticsQueryInput,
  PatchServerInput,
  ServerChangelogQueryInput,
  ServerLanguageInput,
  ServerLocationInput,
  ServerUnitSystemInput,
  UpdateServerInput,
} from '../schemas/server.schema.js';
import type { SettingsPatchInput } from '../schemas/settings.schema.js';
import type { PatchStorateInput, SetStorageInput, SubmitStorageInput } from '../schemas/storage.schema.js';
import type { RunUpdatesInput } from '../schemas/updates.schema.js';
import type {
  CreateShortcutInput,
  CreateUserInput,
  CreateViewInput,
  EventTypesByCameraInput,
  LanguageAbbreviations,
  LoginUserInput,
  PatchShortcutInput,
  PatchUserInput,
  PatchViewInput,
  UserLanguage,
  UsernameParamsInput,
} from '../schemas/users.schema.js';
import type { RegisterDeviceInput } from '../services/notifications.service.js';

export type { BenchmarkHost, BenchmarkSystem, ObjectBenchmarkResult, ObjectBenchmarkRun } from '../../camera/decoder/types.js';

export interface BusboyFileStream extends Readable {
  truncated: boolean;
  bytesRead: number;
}

export type ClientKind = 'native' | 'web' | 'tv';

export interface DBTokenDevice {
  id: string;
  name: string;
  kind: ClientKind;
  user_agent: string;
  ip: string;
  created_at: number;
  last_seen_at: number;
}

export type DBTokenType = 'session' | 'api';

export type DBTokenScope = 'push';

export interface DBToken {
  readonly id: string;
  user_id: string;
  access_token: string;
  access_token_expires_at?: number;
  refresh_token: string;
  refresh_token_expires_at: number;
  persistent: boolean;
  device: DBTokenDevice;
  parent_token_id?: string;
  stream_scope?: string;
  type?: DBTokenType;
  scope?: DBTokenScope;
  limit?: ScopedRights;
  // the user whose access the session shows for now
  preview?: string;
  session_id?: string;
  name?: string;
  previous_access_token?: string;
  previous_refresh_token?: string;
  rotated_at?: number;
  hashed?: boolean;
  token_hint?: string;
  grace_pair?: string;
  pair_unused?: boolean;
}

export const API_TOKEN_PREFIX = 'cui_';
export const PUSH_TOKEN_PREFIX = 'cup_';
export const SHARE_USER_PREFIX = 'share_';
export const OAUTH_ACCESS_PREFIX = 'cuo_';
export const OAUTH_REFRESH_PREFIX = 'cur_';
export const OAUTH_SCOPE = 'mcp';

export type OAuthClientAuthMethod = 'none' | 'client_secret_post' | 'client_secret_basic';

export interface DBOAuthClient {
  readonly client_id: string;
  client_secret_hash?: string;
  client_name: string;
  redirect_uris: string[];
  token_endpoint_auth_method: OAuthClientAuthMethod;
  created_at: number;
  last_used_at: number;
  ip: string;
}

export interface DBOAuthGrant {
  readonly id: string;
  client_id: string;
  user_id: string;
  scope: string;
  access_hash: string;
  access_expires_at: number;
  refresh_hash: string;
  refresh_expires_at: number;
  previous_refresh_hash?: string;
  rotated_at?: number;
  created_at: number;
  last_used_at: number;
  ip: string;
}

export interface ApiTokenInfo {
  id: string;
  name: string;
  token_hint: string;
  limit?: ScopedRights;
  created_at: number;
  last_seen_at: number;
}

export interface ApiTokenCreatedResponse extends ApiTokenInfo {
  token: string;
}

export interface ConnectedAppInfo {
  id: string;
  name: string;
  redirect: OAuthRedirectTarget;
  created_at: number;
  last_used_at: number;
}

export interface AccountAppInfo extends ConnectedAppInfo {
  username: string;
}

export interface OAuthRedirectTarget {
  host: string;
  local: boolean;
}

export interface OAuthConsentRequest {
  client_name: string;
  redirect: OAuthRedirectTarget;
  writes: boolean;
}

export interface UserData {
  _id: string;
  username: string;
  avatar: string;
  role: DBRoles;
  firstLogin: boolean;
  shared?: boolean;
  language: UserLanguage;
  navLayout?: NavLayoutSettings | null;
  // missing from a server before 2.7
  access?: AccessView;
  previewOf?: string;
  access_token: string;
  refresh_token: string;
  token_type: string;
  access_token_expires_at: number;
  refresh_token_expires_at: number;
  internalAddresses: string[];
  externalAddresses: string[];
}

export interface JwtPayload {
  _id: string;
  username: string;
  device_id: string;
}

export interface JwtTokenDecoded extends JwtPayload {
  exp: Readonly<number>;
  iat: Readonly<number>;
}

export interface JwtTokenResponse {
  access_token: string;
  refresh_token: string;
  access_token_expires_at: number;
  refresh_token_expires_at: number;
}

export interface SessionInfo {
  id: string;
  device: DBTokenDevice;
  is_current: boolean;
  managed: boolean;
  persistent: boolean;
  refresh_token_expires_at: number;
}

export const TOKEN_LIFETIME = {
  ACCESS_SECONDS: numberFromEnv('JWT_ACCESS_TTL_SECONDS', 15 * 60),
  REFRESH_PERSISTENT_MS: numberFromEnv('JWT_REFRESH_PERSISTENT_TTL_MS', 90 * 24 * 60 * 60 * 1000),
  REFRESH_NON_PERSISTENT_MS: numberFromEnv('JWT_REFRESH_NON_PERSISTENT_TTL_MS', 24 * 60 * 60 * 1000),
  ROTATION_GRACE_MS: numberFromEnv('JWT_ROTATION_GRACE_MS', 30_000),
} as const;

export const OAUTH_LIFETIME = {
  ACCESS_SECONDS: 60 * 60,
  REFRESH_MS: 90 * 24 * 60 * 60 * 1000,
  CODE_MS: 5 * 60 * 1000,
  REQUEST_MS: 10 * 60 * 1000,
  ROTATION_GRACE_MS: 30_000,
  UNUSED_CLIENT_MS: 30 * 24 * 60 * 60 * 1000,
} as const;

export interface CameraCamviewSettings {
  enabled: boolean;
  mode: InterfaceStreamMode;
  imageRefreshTimer: number;
}

export type InterfaceStreamMode = 'live' | 'snapshot';

export type LogoutResponse = 'OK';

export interface SessionResponse {
  status: 'OK';
  internalAddresses: string[];
  externalAddresses: string[];
  ca?: string;
}

export interface Pagination {
  pageSize: number;
  startIndex: number;
  endIndex: number;
  totalItems: number;
  currentPage: number;
  totalPages: number;
  nextPageQuery?: string | null;
  prevPageQuery?: string | null;
}

export interface PaginationResponse {
  pagination: Pagination;
  result: any[];
}

export interface UsersResponse {
  pagination: Pagination;
  result: DBUser[];
}

export interface ViewsResponse {
  pagination: Pagination;
  result: DBCamviewLayout[];
}

export interface CamerasResponse {
  pagination: Pagination;
  result: DBCamera[];
}

export interface HealthResponse {
  status: 'ok';
}

export interface PluginExtension {
  pluginName: string;
  displayName: string;
  contract: PluginContract;
}

export interface PluginExtensionConfig extends PluginExtension, SchemaConfig {}

export interface ExtensionsResponse {
  pagination: Pagination;
  result: PluginExtension[];
}

export interface PluginsProgress {
  pluginName: string;
  action: 'install' | 'update' | 'uninstall';
  version: string;
  status: 'queued' | 'running' | 'failed';
  info?: PluginInstallInfo;
  error?: string;
}

export interface PluginInstallInfo {
  displayName?: string;
  description?: string;
  version?: string;
  logo?: string;
  isPython?: boolean;
  isGo?: boolean;
}

export interface SetupPlugin {
  pluginName: string;
  displayName: string;
}

export interface PluginsSetup {
  available: boolean;
  objectPlugin: SetupPlugin;
  cameraPlugins: SetupPlugin[];
}

export interface PluginsResponse {
  pagination: Pagination;
  result: CameraUiPlugin[];
}

export interface PluginsProgressResponse {
  pagination: Pagination;
  result: PluginsProgress[];
}

export interface FrameWorkerResponse {
  pagination: Pagination;
  result: FrameWorker[];
}

export interface PluginContractCamera {
  id: string;
  name: string;
  plugins: AssignedPlugin[];
  assignments: PluginAssignments;
  pluginInfo?: { id: string; name: string };
}

export interface PluginContractResponse {
  contract: PluginContract;
  cameras: PluginContractCamera[];
}

export interface Go2RtcInfoAuth {
  username: string;
  password: string;
}

export interface Go2RtcInfo {
  url: string;
  wsURL: string;
  port: number;
  info: ApplicationResponse;
  auth: Partial<Go2RtcInfoAuth>;
}

export interface NatsInfo {
  auth: AuthConfig;
}

export interface SessionsResponse {
  pagination: Pagination;
  result: SessionInfo[];
}

export type PaginationQuery = PaginationQueryInput;

export interface PaginationRequest {
  Querystring: PaginationQuery;
}

export interface AuthParamsRequest {
  Params: { id: string; username?: string };
}

export interface RoleView {
  id: string;
  name: string;
  rights: AccessRights;
  builtin: boolean;
  users: number;
}

export interface AuditSettingsView {
  retentionDays: number;
  min: number;
  max: number;
}

export interface ApiTokenCreateRequest {
  Body: { name: string; limit?: ScopedRights };
}

export interface PushTokenRequest {
  Body: PushTokenInput;
}

export interface AuthLoginRequest {
  Querystring: { token?: string };
}

export interface AuthNewLoginRequest {
  Body: LoginUserInput;
}

export interface AuthOAuthTokenRequest {
  Body: OAuthTokenInput;
}

export interface AuthRefreshRequest {
  Body: RefreshTokenInput;
}

export interface Auth2FAVerifyRequest {
  Body: Verify2FAInput;
}

export interface Auth2FASetupRequest {
  Body: Setup2FAInput;
}

export interface Auth2FAEnableRequest {
  Body: Enable2FAInput;
}

export interface Auth2FADisableRequest {
  Body: Disable2FAInput;
}

export interface Auth2FARegenerateBackupCodesRequest {
  Body: RegenerateBackupCodesInput;
}

export interface TwoFactorPendingResponse {
  requires2fa: true;
  tempToken: string;
}

export interface StartPasswordResponse {
  startPassword: string;
}

export interface TwoFactorSetupResponse {
  secret: string;
}

export interface TwoFactorBackupCodesResponse {
  backupCodes: string[];
}

export interface TwoFactorStatusResponse {
  enabled: boolean;
  verifiedAt?: Date;
  backupCodesCount?: number;
}

export interface CamerasParamsRequest {
  Params: CameraParamsInput;
}

export interface CamerasStreamRequest {
  Params: StreamParamsInput;
  Querystring: StreamQueryInput;
}

export interface CameraSnapshotQueryRequest {
  Querystring: SnapshotQueryInput;
}

export interface CameraDiscoverQueryRequest {
  Querystring: { type?: DeviceSourceType; src?: string };
}

export interface CameraProbeSourceQueryRequest {
  Querystring: ProbeConfig & { refresh?: boolean };
}

export interface CameraSourceParamsRequest {
  Params: { sourcename: string };
}

export interface CamerasParamsIdRequest {
  Params: { cameraid: string };
}

export interface CamerasExtensionsParamsRequest {
  Params: { cameraname: string; pluginname: string; scope?: string };
}

export interface CamerasSensorStorageParamsRequest {
  Params: { cameraname: string; pluginname: string; sensorId: string; scope?: string };
}

export interface CamerasExtensionsRequest {
  Querystring: { type: SensorType };
}

export interface CamerasSensorUseRequest {
  Params: { cameraname: string; sensorId: string };
  Body: { inUse: boolean };
}

export interface CameraZoneConfigPatchRequest {
  Body: CameraZones;
}

export interface CamerasInsertRequest {
  Body: CreateCameraInput;
}

export interface CamerasPreviewRequest {
  Body: PreviewCameraInput;
}

export interface CamerasPatchRequest {
  Body: PatchCameraInput;
}

export interface CamerasBulkPatchRequest {
  Body: BulkPatchCamerasInput;
}

export interface CamerasBulkDeleteRequest {
  Body: BulkDeleteCamerasInput | undefined;
}

export interface StoragePatchRequest {
  Body: PatchStorateInput;
}

export interface StorageSetRequest {
  Body: SetStorageInput;
}

export interface StorageSubmitRequest {
  Body: SubmitStorageInput;
}

export interface ConfigRequest {
  Querystring: ConfigQueryInput;
}

export interface ConfigPatchRequest {
  Body: PatchConfigInput;
}

export interface Go2RtcConfigPatchRequest {
  Body: PatchGo2RtcConfigInput;
}

export interface SettingsPatchRequest {
  Body: SettingsPatchInput;
}

export interface FilesParamsRequest {
  Params: FilesParamsInput;
}

export interface PluginsParamsIdRequest {
  Params: { pluginid: string };
}

export interface PluginsParamsNameRequest {
  Params: { scope?: string; pluginname: string };
}

export interface FrameWorkerParamsNameRequest {
  Params: FrameWorkerParamsInput;
}

export interface PluginsParamsRemoveRequest {
  Querystring: RemoveStorageQueryInput;
}

export interface PluginsQuery {
  pluginname?: string;
  pluginversion?: string;
  refresh?: boolean;
}

export interface PluginsQueryRequest {
  Querystring: PluginsQuery;
}

export interface PluginsInsertRequest {
  Body: InstallPluginInput;
}

export interface PluginsBulkInstallRequest {
  Body: BulkInstallPluginsInput;
}

export interface PluginsBulkNamesRequest {
  Body: BulkPluginNamesInput;
}

export interface PluginsBulkUninstallRequest {
  Body: BulkPluginNamesInput | undefined;
  Querystring: RemoveStorageQueryInput;
}

export interface PluginsConfigPatchRequest {
  Body: Record<string, any>;
}

export interface PluginsActionRequest {
  Body: ActionPluginInput;
}

export interface PluginsInterfaceQueryType {
  type: 'objectDetection' | 'motionDetection' | 'audioDetection' | 'faceDetection' | 'licensePlateDetection' | 'classifierDetection';
}

export interface UsersParamsRequest {
  Params: UsernameParamsInput;
}

export interface UsersInsertRequest {
  Body: CreateUserInput & { avatar: string };
}

export interface EventTypesPutRequest {
  Body: EventTypesByCameraInput;
}

export interface UsersPatchRequest {
  Body: PatchUserInput & { avatar: string };
}

export interface ServerPatchRequest {
  Body: PatchServerInput;
}

export interface ServerLanguageRequest {
  Body: ServerLanguageInput;
}

export interface ServerUnitSystemRequest {
  Body: ServerUnitSystemInput;
}

export interface ServerLocationRequest {
  Body: ServerLocationInput;
}

export interface ServerUpdateRequest {
  Body: UpdateServerInput;
}

export interface UpdatesRunRequest {
  Body?: RunUpdatesInput;
}

export interface DiagnosticsRequest {
  Querystring: DiagnosticsQueryInput;
}

export interface ServerChangelogRequest {
  Querystring: ServerChangelogQueryInput;
}

export interface AssistantPatchRequest {
  Body: PatchAssistantInput;
}

export interface AssistantTestRequest {
  Body: TestAssistantInput;
}

export interface AssistantChatRequest {
  Body: unknown;
}

export interface AssistantChatResumeRequest {
  Querystring: AssistantChatResumeInput;
}

export interface AssistantChatCancelRequest {
  Body: AssistantChatCancelInput;
}

export interface AssistantSearchRequest {
  Body: AssistantSearchInput;
}

export interface AssistantThreadRequest {
  Params: AssistantThreadParamsInput;
}

export interface AssistantThreadPatchRequest {
  Params: AssistantThreadParamsInput;
  Body: PatchAssistantThreadInput;
}

export interface AssistantThreadMessagesRequest {
  Params: AssistantThreadParamsInput;
  Body: ReplaceAssistantThreadMessagesInput;
}

export interface AssistantThreadBranchRequest {
  Params: AssistantThreadParamsInput;
  Body: BranchAssistantThreadInput;
}

export interface AssistantScheduleCreateRequest {
  Body: CreateAssistantScheduleInput;
}

export interface AssistantScheduleRequest {
  Params: AssistantScheduleParamsInput;
}

export interface AssistantSchedulePatchRequest {
  Params: AssistantScheduleParamsInput;
  Body: PatchAssistantScheduleInput;
}

export interface AssistantProfileCreateRequest {
  Body: CreateAssistantProfileInput;
}

export interface AssistantProfileRequest {
  Params: AssistantProfileParamsInput;
}

export interface AssistantProfilesListRequest {
  Querystring: AssistantProfilesQueryInput;
}

export interface AssistantMemoryRequest {
  Params: AssistantMemoryParamsInput;
}

export interface AssistantProfilePatchRequest {
  Params: AssistantProfileParamsInput;
  Body: PatchAssistantProfileInput;
}

export interface MqttPatchRequest {
  Body: PatchMqttInput;
}

export interface MqttTestRequest {
  Body: TestMqttInput;
}

export interface RemotePatchRequest {
  Body: PatchRemoteInput;
}

export interface RemoteRegisterRequest {
  Body: PairInitInput;
}

export interface RemotePairPollRequest {
  Body: PairPollInput;
}

export interface CloudflareManagedConnectRequest {
  Body: CloudflareManagedConnectInput;
}

export interface RemoteWebrtcPutRequest {
  Body: PutWebrtcInput;
}

export interface RemoteRelayPutRequest {
  Body: PutRelayInput;
}

export interface ViewsParamsRequest {
  Params: { viewid: string };
}

export interface ViewsInsertRequest {
  Body: CreateViewInput;
}

export interface ViewsPatchRequest {
  Body: PatchViewInput;
}

export interface ShortcutParamsRequest {
  Params: { shortcutid: string };
}

export interface ShortcutInsertRequest {
  Body: CreateShortcutInput;
}

export interface ShortcutPatchRequest {
  Body: PatchShortcutInput;
}

export interface BackupCreateRequest {
  Body: { localStorage: Partial<UiLocalStorage> };
}

export interface BackupSchedulerPatchRequest {
  Body: PatchBackupSchedulerSettingsInput;
}

export interface ScheduledBackupParamsRequest {
  Params: ScheduledBackupParamsInput;
}

export interface PluginBackupInfo {
  id: string;
  name: string;
  version: string;
  local?: boolean;
}

export interface BackupExcludedFolder {
  path: string;
  size?: number;
}

export interface BackupInfo {
  timestamp: number;
  platform: string;
  node: string;
  version: string;
  plugins: PluginBackupInfo[];
  localStorage: Partial<UiLocalStorage>;
  environment?: string[];
  ingress?: boolean;
  excluded?: BackupExcludedFolder[];
}

export type BackupJobSource = 'manual' | 'schedule' | 'move';

export type BackupJobState = 'running' | 'done' | 'failed';

export type BackupJobPhase = 'snapshot' | 'packing';

export interface BackupJob {
  id: string;
  source: BackupJobSource;
  state: BackupJobState;
  phase: BackupJobPhase;
  done: number;
  total: number;
  startedAt: number;
  finishedAt?: number;
  size?: number;
  error?: string;
  download?: BackupDownloadLink;
}

export interface BackupStorage {
  backupDirectory: string;
  backupFile: string;
  backupFileName: string;
}

export interface BackupDownloadLink {
  url: string;
  filename: string;
  expiresAt: number;
}

export type RestoreKind = 'upload' | 'archive' | 'move' | 'undo';

export type RestoreMode = 'move' | 'copy';

export type RestoreState = 'ready' | 'confirmed' | 'applied' | 'done' | 'done-with-problems' | 'failed' | 'rolled-back' | 'cancelled' | 'expired';

export type RestorePluginState = 'pending' | 'installed' | 'failed' | 'discarded';

export type RestorePluginNote = 'platform' | 'unavailable';

export type RestorePluginIssue =
  | { code: 'not-in-registry' }
  | { code: 'gone'; version: string }
  | { code: 'blocked'; version: string; detail: string }
  | { code: 'withdrawn'; version: string }
  | { code: 'needs-newer-server'; version: string }
  | { code: 'built-for-older-server'; version: string }
  | { code: 'engine'; version: string; engine: string; required: string }
  | { code: 'platform'; os?: string[]; cpu?: string[]; libc?: string[] }
  | { code: 'local' };

export interface RestorePluginResult {
  name: string;
  version: string;
  state: RestorePluginState;
  error?: string;
  installVersion?: string;
  note?: RestorePluginNote;
  issue?: RestorePluginIssue;
  reason?: string;
  worker?: string;
}

export interface RestoreAccount {
  username: string;
  role: string;
}

export interface RestorePlatformChange {
  setting: string;
  from: string;
  to?: string;
}

export interface RestoreSummary {
  version: string;
  platform: string;
  createdAt: number;
  cameras: number;
  accounts: RestoreAccount[];
  platformChanges?: RestorePlatformChange[];
  suggestedMode?: RestoreMode;
  sameServer?: boolean;
  certificate?: boolean;
  cloud?: boolean;
  workers?: number;
  sourceRunning?: string[];
  sourceUnchecked?: 'local-network' | 'network';
  excluded?: BackupExcludedFolder[];
  pluginsNotInBackup?: string[];
}

export interface RestoreStatus {
  id: string;
  kind: RestoreKind;
  state: RestoreState;
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
  summary?: RestoreSummary;
  mode?: RestoreMode;
  plugins: RestorePluginResult[];
  error?: string;
}

export type RestoreSwapStep = { from: string; to: string } | { remove: string };

export interface RestoreSwap {
  steps: RestoreSwapStep[];
  done: number;
  reverting?: boolean;
  error?: string;
}

export interface MovePeer {
  host: string;
  port: number;
  fingerprint: string;
  secret: string;
}

export interface RestoreJournal extends RestoreStatus {
  ticketHash: string;
  boots: number;
  lastBootError?: string;
  swap?: RestoreSwap;
  movePeer?: MovePeer;
}

export type RestoreNotice = Pick<RestoreStatus, 'id' | 'kind' | 'state' | 'updatedAt' | 'finishedAt'>;

export interface RestoreStarted {
  ticket: string;
  status: RestoreStatus;
  localStorage: Partial<UiLocalStorage>;
}

export interface RestorePrevious {
  createdAt: number;
  expiresAt: number;
}

export interface RestoreOverview {
  status: RestoreStatus | null;
  previous: RestorePrevious | null;
}

export interface RestoreUpload {
  id: string;
  size: number;
  received: number;
  chunkSize: number;
}

export type MoveState = 'offered' | 'preparing' | 'packing' | 'ready' | 'sent' | 'failed';

export interface MoveStatus {
  state: MoveState;
  createdAt: number;
  expiresAt: number;
  readyUntil?: number;
  size?: number;
  transferred?: number;
  target?: string;
  sentAt?: number;
  error?: string;
}

export interface MoveOffer {
  code: string;
  status: MoveStatus;
}

export interface MovePeerStatus {
  state: MoveState;
  version: string;
  size?: number;
  error?: string;
}

export type MovePullState = 'connecting' | 'stopping' | 'packing' | 'receiving' | 'checking' | 'staged' | 'failed' | 'cancelled';

export interface MovePullStatus {
  state: MovePullState;
  source?: string;
  received: number;
  size?: number;
  error?: string;
  started?: RestoreStarted;
  updatedAt: number;
}

export type SupportedThemes = 'light' | 'dark';

export interface ConfigSettings {
  zoom: number; // 8 to 20
}

export interface ConsoleSettings {
  zoom: number; // 8 to 20
}

export type SettingsViews = 'account' | 'appearance' | 'user' | 'notifications' | 'permissions' | 'recordings' | 'remote' | 'backup' | 'system';

export interface CamviewLayoutOverride {
  index: number;
  cameraId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CamviewTileFrame {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CamviewSettings {
  dragDisabled?: boolean;
  detections?: boolean;
  viewid?: string;
  layouts?: Record<string, CamviewLayoutOverride[]>;
  tiles?: Record<string, CamviewTileFrame[]>;
}

export type NavGroup = 'main' | 'manage' | 'system';

export interface NavLayoutSettings {
  order?: Partial<Record<NavGroup | 'settings', string[]>>;
  collapsible?: Partial<Record<NavGroup | 'settings', boolean>>;
  settingsInNav?: boolean;
  hidden?: string[];
  bottomBar?: string[];
}

export interface InterfaceSettinges {
  showBottomBarOnMobile: boolean;
  selectedSettingsView: SettingsViews;
  navbarStayCollapsed: boolean;
  landingPage: string;
  tableRows: number;
}

export interface SensorsSettings {
  hideAllCameraBound: boolean;
  onlyEnabledCameraBound: boolean;
  hiddenTypes: SensorType[];
}

export interface PluginsViewSettings {
  view: 'cards' | 'table';
}

export interface HomeSettings {
  deviceProfiles: Record<string, string>;
  startPages: Record<string, string>;
}

export interface PipSettings {
  live: boolean;
  recordings: boolean;
  privacyZones: boolean;
  appLock: boolean;
}

export interface UiSettingsLocalStorage {
  camview: CamviewSettings;
  config: ConfigSettings;
  console: ConsoleSettings;
  interface: InterfaceSettinges;
  sensors: SensorsSettings;
  plugins: PluginsViewSettings;
  home: HomeSettings;
  pip: PipSettings;
}

export interface ThemeLocalStorage {
  theme: SupportedThemes;
  autoMode: boolean;
}

export interface UiLocalStorage {
  ui: UiSettingsLocalStorage;
  theme: ThemeLocalStorage;
  language: UserLanguage;
}

export interface BackupRestoreRequest {
  Body: RestoreBackupInput;
}

export interface RestoreUploadCreateRequest {
  Body: CreateRestoreUploadInput;
}

export interface RestoreUploadRequest {
  Params: RestoreUploadParamsInput;
}

export interface RestoreUploadChunkRequest {
  Params: RestoreUploadParamsInput;
  Body: Buffer;
  Headers: { 'upload-offset'?: string };
}

export interface RestorePluginRequest {
  Body: RestorePluginInput;
}

export interface BackupKeyBodyRequest {
  Body: BackupKeyBodyInput;
}

export interface BackupKeyInfo {
  key: string;
  confirmedAt?: number;
}

export interface ConfirmRestoreRequest {
  Body: ConfirmRestoreInput;
}

export interface MoveCreateRequest {
  Body: CreateMoveInput;
}

export interface MovePeerRequest {
  Body: MovePeerInput;
}

export interface MovePullRequest {
  Body: StartMovePullInput;
}

export interface INpmPluginState {
  updateAvailable: boolean;
  betaUpdateAvailable: boolean;
  lastUpdated?: string;
  latestVersion?: string;
  pluginName?: string;
  installedVersion?: string;
}

export interface INpmPerson {
  name?: string;
  email?: string;
  homepage?: string;
  username?: string;
  url?: string;
}

export interface IPackageJson {
  name: string;
  displayName?: string;
  version: string;
  description?: string;
  keywords?: string[];
  homepage?: string;
  bugs?: string | { email?: string; url?: string };
  license?: string;
  author?: string | INpmPerson;
  maintainers?: INpmPerson[];
  contributors?: string[] | INpmPerson[];
  files?: string[];
  main?: string;
  bin?: string | Record<string, string>;
  repository?: string | { type: string; url: string };
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  bundledDependencies?: string[];
  engines?: Record<string, string>;
  os?: string[];
  cpu?: string[];
  preferGlobal?: boolean;
  private?: boolean;
  publishConfig?: { registry?: string };
  exports?: Record<string, any>;
  type?: 'module';
  cameraui?: { protocolLevel?: number; libc?: string[] };
}

export interface INpmRegistryModule {
  _id: string;
  _rev: string;
  name: string;
  'dist-tags': {
    latest: string;
    [key: string]: string;
  };
  versions: Record<string, IPackageJson>;
  time: {
    created: string;
    modified: string;
    [key: string]: string;
  };
  maintainers: INpmPerson[];
  description: string;
  homepage: string;
  keywords: string[];
  repository: { type: string; url: string };
  author: INpmPerson;
  bugs: { email?: string; url?: string };
  license: string;
  readme: string;
  readmeFilename: string;
}

export interface INpmSearchResults {
  objects: INpmSearchResultItem[];
}

export interface INpmSearchResultItem {
  package: {
    name: string;
    scoped: string;
    version: string;
    description: string;
    keywords: string[];
    date: string;
    links: {
      npm: string;
      repository?: string;
      bugs?: string;
    };
    author: INpmPerson;
    publisher: INpmPerson;
    maintainers: INpmPerson[];
  };
  flags: {
    unstable: boolean;
  };
  score: {
    final: number;
    detail: {
      quality: number;
      popularity: number;
      maintenance: number;
    };
  };
  searchScore: number;
}

export interface PluginLinks {
  npm: string;
  homepage: string;
}

export interface PluginEngines {
  node: string;
  'camera.ui': string;
}

export interface EngineIssue {
  engine: 'camera.ui' | 'node';
  required: string;
  current: string;
}

export type ProtocolCompat = 'compatible' | 'unknown' | 'pluginTooOld' | 'serverTooOld';

export interface EngineCompatResult {
  compatible: boolean;
  issues: EngineIssue[];
  os?: string[];
  cpu?: string[];
  libc?: string[];
  platformCompatible?: boolean;
  protocolCompat?: ProtocolCompat;
}

export interface CameraUiPlugin {
  id: string;
  pluginName: string;
  private: boolean;
  local?: boolean;
  reinstallable?: boolean;
  displayName: string;
  description?: string;
  publicPackage?: boolean;
  installedVersion?: string;
  latestVersion?: string;
  lastUpdated?: string;
  availableVersions?: string[];
  installPath?: string;
  globalInstall?: boolean;
  disabled?: boolean;
  restartRequired?: boolean;
  namesRights?: boolean;
  links?: {
    npm?: string;
    homepage?: string;
    bugs?: string;
    repository?: string;
  };
  author?: string;
  engines?: {
    'camera.ui'?: string;
    node?: string;
  };
  trust?: 'official' | 'verified' | 'community';
  blocked?: { reason: string; ref?: string };
  category?: string;
  featured?: boolean;
  tagline?: string;
  logo?: string;
  screenshots?: string[];
  keywords?: string[];
  downloads?: { weekly?: number };
  license?: string;
  contract: PluginContract;
  isPython: boolean;
  isGo: boolean;
  isNode: boolean;
  os?: string[];
  cpu?: string[];
  libc?: string[];
  compatible: boolean;
  engineIssues?: EngineIssue[];
  protocolLevel?: number;
  protocolCompat?: ProtocolCompat;
  workerAgentId?: string;
  workerOnly?: boolean;
}

export interface FrameWorker {
  name: string;
  status: PLUGIN_STATUS;
}

export interface ServerInfo extends DBServer {
  availableAddresses: UsableNetworkAddress[];
  language: LanguageAbbreviations;
}

export interface RemoteInfo {
  remoteSettings: DBRemote;
  externalUrl: string | null;
  cloudflareTokenSet: boolean;
  cloudflareError: string | null;
  directOverride: { active: boolean; fallback: boolean };
}

export interface WebrtcSettings {
  stun: string[];
  turn: { urls: string[]; username: string; credentialSet: boolean }[];
  defaultStun: string[];
}

export type RelayStatus = 'off' | 'unlinked' | 'checking' | 'ready' | 'unavailable';

export interface RelayInfo {
  enabled: boolean;
  status: RelayStatus;
}

export interface RemoteRegistrationStatus {
  isRegistered: boolean;
  needsReauth: boolean;
  serverName?: string;
}

export interface RemoteUpdateServerNameRequest {
  Body: { name: string };
}

export interface RemoteTestRequest {
  Params: { mode: 'cloudflare' | 'customDomain' };
}

export interface DiscoveryPluginParamsRequest {
  Params: { pluginid: string };
}

export interface DiscoveryCameraParamsRequest {
  Params: { pluginid: string; discoveredid: string };
}

export interface InstanceParamsRequest {
  Params: { id: string };
}

export interface InstancesBulkDeleteRequest {
  Body: BulkDeleteInstancesInput;
}

export interface CreateInstanceRequest {
  Body: CreateInstanceInput;
}

export interface UpdateInstanceRequest {
  Body: UpdateInstanceInput;
}

export interface InstanceLoginRequest {
  Body: InstanceLoginInput;
}

export interface CreateShareBody {
  cameraId: string;
  sourceId: string;
  ttlHours: number;
  maxViewers: number;
  label?: string;
  turn?: boolean;
}

export interface ShareTokenParams {
  token: string;
}

export interface ValidateQuery {
  code: string;
}

export interface ListSharesQuery {
  camera?: string;
}

export interface CreateShareRequest {
  Body: CreateShareBody;
}

export interface ListShareRequest {
  Querystring: ListSharesQuery;
}

export interface ShareParamsRequest {
  Params: ShareTokenParams;
}

export interface ValidateShareRequest {
  Params: ShareTokenParams;
  Querystring: ValidateQuery;
}

export interface WorkersConfigResponse {
  enabled: boolean;
  address: string;
  port: number;
  suggestedAddresses: string[];
  pairedWorkers: number;
  acceptorError?: string;
}

export interface WorkerPairingResponse {
  code: string;
  expiresAt: number;
  address: string | null;
  leafPort: number;
  apiPort: number;
  caFingerprint: string;
}

export interface WorkerRestartRequest {
  Params: { agentId: string };
}

export interface WorkerUpdateRequest {
  Params: { agentId: string };
  Body?: { version?: string };
}

export interface WorkerPatchRequest {
  Params: { agentId: string };
  Body: { name?: string; serverAddresses?: string[] };
}

export interface WorkerAssignRequest {
  Body: { cameraId: string; agentId: string; workerOnly?: boolean };
}

export interface WorkerUnassignRequest {
  Body: { cameraId: string };
}

export interface WorkerPairingCreateRequest {
  Body?: { replaces?: string };
}

export interface WorkerPairRequest {
  Body: { code: string; agentId: string; name: string };
}

export interface WorkerAssignPluginRequest {
  Body: { pluginName: string; agentId: string; workerOnly?: boolean };
}

export interface WorkerUnassignPluginRequest {
  Body: { pluginName: string };
}

export interface WorkerConfigPatchRequest {
  Body: { enabled?: boolean; address?: string; port?: number };
}

export interface WorkerRemoveRequest {
  Params: { agentId: string };
}

export interface ShownAutomation extends DBAutomation {
  lockedBy?: StepRefusal;
}

export interface AutomationsParamsRequest {
  Params: { id: string };
}

export interface AutomationsDraftRequest {
  Body: DraftAutomationInput;
}

export interface AutomationsClearVariableRequest {
  Body: ClearAutomationVariableInput;
}

export interface AutomationsParamsWebhookRequest {
  Params: { webhookId: string };
}

export interface AutomationsParamsGeofenceRequest {
  Params: { geofenceId: string };
}

export interface AutomationsCreateRequest {
  Body: CreateAutomationInput;
}

export interface AutomationsPatchRequest {
  Body: PatchAutomationInput;
}

export interface AutomationsBulkPatchRequest {
  Body: BulkPatchAutomationsInput;
}

export interface AutomationsBulkDeleteRequest {
  Body: BulkDeleteAutomationsInput;
}

export interface AutomationsImportRequest {
  Body: ImportBlueprintInput;
}

export interface AutomationsStoreQueryRequest {
  Querystring: { refresh?: boolean };
}

export interface AutomationsStoreParamsRequest {
  Params: { id: string };
}

export interface SensorsParamsRequest {
  Params: { id: string };
}

export interface SensorsListRequest {
  Querystring: { camera?: string };
}

export interface SensorsCreateVirtualRequest {
  Body: CreateVirtualSensorInput;
}

export interface SensorsPatchRequest {
  Body: PatchSensorInput;
}

export interface SensorDevicesCreateRequest {
  Body: CreateSensorDeviceInput;
}

export interface SensorDevicesPatchRequest {
  Body: PatchSensorDeviceInput;
}

export interface SensorsBulkDeleteRequest {
  Body: {
    ids: string[];
  };
}

export interface SensorsCommandRequest {
  Body: SensorCommandInput;
}

export interface SensorsHistoryRequest {
  Querystring: { limit?: number };
}

export interface DownloadParamsRequest {
  Params: { token: string };
}

export interface NotificationsSettingsRequest {
  Body: DBNotificationSettings;
}

export interface NotificationsRegisterDeviceRequest {
  Body: RegisterDeviceInput;
}

export interface NotificationsRevokeDeviceRequest {
  Params: { id: string };
}

export interface NotificationsWebPushImageRequest {
  Params: { deviceId: string; id: string };
  Querystring: { sig: string };
}

export interface NotificationsTilesRequest {
  Querystring: NotificationTilesQueryInput;
}

export interface NotificationsTileChoicesRequest {
  Querystring: NotificationTileChoicesQueryInput;
}

export interface NotificationsTileCommandRequest {
  Params: NotificationTileParamsInput;
  Body: NotificationTileCommandInput;
}

export interface NotificationsUpdateDeviceRequest {
  Params: { id: string };
  Body: UpdateDeviceInput;
}

export interface NotificationsListRequest {
  Querystring: NotificationListQueryInput;
}

export interface NotificationsEntryRequest {
  Params: { id: string };
}

export interface NotificationsIdsRequest {
  Body?: NotificationIdsInput;
}

export interface NotificationsSeenRequest {
  Body?: NotificationSeenInput;
}

export interface NotificationsClearRequest {
  Querystring: NotificationClearQueryInput;
}

export interface NotificationsMuteRequest {
  Body: NotificationMuteInput;
}

export interface NotificationsUnmuteRequest {
  Querystring: NotificationUnmuteQueryInput;
}

export interface NotificationMuteState {
  everyone: boolean;
  user: boolean;
  cameras: string[];
}

export interface NotificationTileCamera {
  id: string;
  name: string;
  aspectRatio: string;
  live?: string;
  talk?: boolean;
}

export interface NotificationTiles {
  cameras: NotificationTileCamera[];
  tiles: SensorTile[];
}

export interface NotificationTileChoices {
  automatic: string[];
  sensorIds: string[];
}

export interface NotificationPage {
  items: StoredNotification[];
  cursor?: string;
  counts?: Record<NotificationFilter, number>;
  sources?: NotificationSourceCount[];
  unread: number;
  bellUnread: number;
}

export interface NotificationSourceCount {
  id: string;
  name: string;
  count: number;
}

export interface RemotePairPollRequest {
  Body: PairPollInput;
}
