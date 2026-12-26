import type { CameraActivityMode, CameraPlayerFormat, CameraRole, CameraType, RecordingMode } from '@camera.ui/sdk';
import type { CameraPresets } from '@shared/types';

export const CAMERA_TYPE_KEYS = {
  camera: { label: 'components.form.label.camera_type_camera' },
  doorbell: { label: 'components.form.label.camera_type_doorbell' },
} as const satisfies Record<CameraType, { label: string }>;

export const SOURCE_ROLE_KEYS = {
  'high-resolution': { label: 'components.player.source_role_high', sourceName: 'main' },
  'mid-resolution': { label: 'components.player.source_role_mid', sourceName: 'mid' },
  'low-resolution': { label: 'components.player.source_role_low', sourceName: 'sub' },
  snapshot: { label: 'components.player.source_role_snapshot', sourceName: 'snapshot' },
} as const satisfies Record<CameraRole, { label: string; sourceName: string }>;

export const ACTIVITY_MODE_KEYS = {
  'always-on': { label: 'components.player.activity_mode_always_on', hint: 'components.form.hint.activity_mode_always_on' },
  activity: { label: 'components.player.activity_mode_activity', hint: 'components.form.hint.activity_mode_activity' },
  standby: { label: 'components.player.activity_mode_standby', hint: 'components.form.hint.activity_mode_standby' },
} as const satisfies Record<CameraActivityMode, { label: string; hint: string }>;

export const PLAYER_FORMAT_KEYS = {
  picture: { label: 'components.form.label.player_format_picture' },
  '16:9': { label: 'components.form.label.player_format_16_9' },
  '4:3': { label: 'components.form.label.player_format_4_3' },
} as const satisfies Record<CameraPlayerFormat, { label: string }>;

export const SNAPSHOT_MODE_KEYS = {
  interval: { label: 'components.form.label.snapshot_mode_interval', hint: 'components.form.hint.snapshot_mode_interval' },
  onView: { label: 'components.form.label.snapshot_mode_on_view', hint: 'components.form.hint.snapshot_mode_on_view' },
  onDemand: { label: 'components.form.label.snapshot_mode_on_demand', hint: 'components.form.hint.snapshot_mode_on_demand' },
} as const satisfies Record<CameraPresets['snapshotMode'], { label: string; hint: string }>;

export const RECORDING_MODE_KEYS = {
  continuous: { label: 'components.form.label.recording_mode_continuous', hint: 'components.form.hint.recording_mode_continuous' },
  event: { label: 'components.form.label.recording_mode_event', hint: 'components.form.hint.recording_mode_event' },
  adhoc: { label: 'components.form.label.recording_mode_adhoc', hint: 'components.form.hint.recording_mode_adhoc' },
} as const satisfies Record<RecordingMode, { label: string; hint: string }>;

export function labeledOptions<K extends string>(keys: Record<K, { label: string }>, t: (key: string) => string): { label: string; value: K }[] {
  return (Object.keys(keys) as K[]).map((value) => ({ label: t(keys[value].label), value }));
}

export function playerFrame(format: CameraPlayerFormat = 'picture'): number | undefined {
  if (format === 'picture') return undefined;
  const [w, h] = format.split(':').map(Number);
  return w / h;
}
