import CctvIcon from '~icons/bx/cctv';
import InstancesIcon from '~icons/bx/server';
import BackupIcon from '~icons/clarity/backup-restore-line';
import WorkersIcon from '~icons/icon-park-outline/circular-connection';
import LogsIcon from '~icons/icon-park-outline/log';
import TerminalIcon from '~icons/icon-park-outline/terminal';
import FloorplanIcon from '~icons/lucide-lab/floor-plan';
import AutomationsIcon from '~icons/material-symbols/automation-outline';
import RemoteIcon from '~icons/material-symbols/cloud-outline';
import UpdatesIcon from '~icons/material-symbols/deployed-code-update-outline';
import SensorsIcon from '~icons/material-symbols/home-iot-device-outline';
import TrainingIcon from '~icons/material-symbols/model-training';
import AccountIcon from '~icons/mdi/account-circle-outline';
import UserEditIcon from '~icons/mdi/account-edit-outline';
import UserAddIcon from '~icons/mdi/account-plus-outline';
import UserRemoveIcon from '~icons/mdi/account-remove-outline';
import MoveIcon from '~icons/mdi/arrow-all';
import SystemNotificationsIcon from '~icons/mdi/bell-cog-outline';
import AlertsIcon from '~icons/mdi/bell-alert-outline';
import EventsIcon from '~icons/mdi/calendar-text-outline';
import CastIcon from '~icons/mdi/cast';
import DeviceRemoveIcon from '~icons/mdi/cellphone-remove';
import AuditIcon from '~icons/mdi/clipboard-text-clock-outline';
import StorageIcon from '~icons/mdi/database-outline';
import DeleteIcon from '~icons/mdi/delete-outline';
import ConfigIcon from '~icons/mdi/file-cog-outline';
import LocksIcon from '~icons/mdi/door-closed-lock';
import DownloadIcon from '~icons/mdi/download';
import PrivacyIcon from '~icons/mdi/eye-off-outline';
import PreviewIcon from '~icons/mdi/eye-outline';
import FacesIcon from '~icons/mdi/face-recognition';
import RecordingsIcon from '~icons/mdi/filmstrip';
import ImageSearchIcon from '~icons/mdi/image-search-outline';
import KeyIcon from '~icons/mdi/key-outline';
import TokenIcon from '~icons/mdi/key-plus';
import ControlsIcon from '~icons/mdi/lightbulb-outline';
import LockIcon from '~icons/mdi/lock-outline';
import PasswordIcon from '~icons/mdi/lock-reset';
import SignInIcon from '~icons/mdi/login';
import SignOutIcon from '~icons/mdi/logout';
import TalkIcon from '~icons/mdi/microphone-outline';
import RunIcon from '~icons/mdi/play-circle-outline';
import RestartIcon from '~icons/mdi/restart';
import AssistantIcon from '~icons/mdi/robot-outline';
import ShareIcon from '~icons/mdi/share-variant-outline';
import RoleIcon from '~icons/mdi/shield-account-outline';
import SwitchIcon from '~icons/mdi/toggle-switch-outline';
import MqttIcon from '~icons/mdi/transit-connection-variant';
import CameraSettingsIcon from '~icons/mdi/tune-variant';
import UsersIcon from '~icons/mdi/users-outline';
import SourcesIcon from '~icons/mdi/video-input-component';
import StreamingIcon from '~icons/mdi/video-wireless-outline';
import WebIcon from '~icons/mdi/webhook';
import SystemIcon from '~icons/mingcute/settings-2-line';
import MetricsIcon from '~icons/solar/graph-outline';
import PluginsIcon from '~icons/tabler/puzzle';

import { auditKind } from './auditText.js';

import type { AccessArea } from '@camera.ui/sdk/internal';
import type { AuditItem } from '@shared/types';
import type { Component } from 'vue';
import type { AuditKind } from './auditText.js';

const KIND_ICONS: Partial<Record<AuditKind, Component>> = {
  sign_in: SignInIcon,
  sign_out: SignOutIcon,
  session_ended: DeviceRemoveIcon,
  password_reset: PasswordIcon,
  preview_started: PreviewIcon,
  token_created: TokenIcon,
  user_added: UserAddIcon,
  user_changed: UserEditIcon,
  user_removed: UserRemoveIcon,
  role_added: RoleIcon,
  role_changed: RoleIcon,
  role_removed: RoleIcon,
  sensor_switched: SwitchIcon,
  recordings_locked: LockIcon,
  backup_key_loaded: KeyIcon,
  backup_downloaded: DownloadIcon,
  server_restarted: RestartIcon,
};

const AREA_ICONS: Record<AccessArea, Component> = {
  live: CctvIcon,
  talk: TalkIcon,
  ptz: MoveIcon,
  controls: ControlsIcon,
  locks: LocksIcon,
  privacy: PrivacyIcon,
  events: EventsIcon,
  recordings: RecordingsIcon,
  export: DownloadIcon,
  delete: DeleteIcon,
  analysis: ImageSearchIcon,
  shares: ShareIcon,
  settings: CameraSettingsIcon,
  sources: SourcesIcon,
  cameras: CctvIcon,
  sensors: SensorsIcon,
  rooms: FloorplanIcon,
  faces: FacesIcon,
  alerts: AlertsIcon,
  automations: AutomationsIcon,
  automations_run: RunIcon,
  automations_web: WebIcon,
  assistant: AssistantIcon,
  assistant_settings: AssistantIcon,
  system_notifications: SystemNotificationsIcon,
  recording_settings: StorageIcon,
  cast: CastIcon,
  users: UsersIcon,
  audit: AuditIcon,
  metrics: MetricsIcon,
  logs: LogsIcon,
  training: TrainingIcon,
  mqtt: MqttIcon,
  instances: InstancesIcon,
  plugins: PluginsIcon,
  updates: UpdatesIcon,
  workers: WorkersIcon,
  remote: RemoteIcon,
  streaming: StreamingIcon,
  backup: BackupIcon,
  system: SystemIcon,
  plugins_install: PluginsIcon,
  workers_pair: WorkersIcon,
  backup_restore: BackupIcon,
  config: ConfigIcon,
  terminal: TerminalIcon,
};

export function auditIcon(entry: Pick<AuditItem, 'action' | 'right'>): Component {
  const kind = auditKind(entry);
  const area = entry.right?.split(':')[0] as AccessArea | undefined;
  return (kind && KIND_ICONS[kind]) ?? (area && AREA_ICONS[area]) ?? AccountIcon;
}

export function auditTone({ result }: Pick<AuditItem, 'result'>): string {
  if (result === 'refused') return 'bg-red-500/10 text-red-500';
  if (result === 'failed') return 'bg-orange-500/10 text-orange-500';
  return 'bg-surface-500/15 text-color';
}
