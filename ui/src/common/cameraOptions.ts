import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { CameraActivityMode, CameraPlayerFormat, CameraRole, CameraType, RecordingMode } from '@camera.ui/sdk';
import type { CameraPresets } from '@shared/types';

type OptionText = { label: InterfaceKey } | { text: string };

export const CAMERA_TYPE_KEYS = {
  camera: { label: 'common.noun.camera' },
  doorbell: { label: 'camera_settings.general.type_doorbell' },
} as const satisfies Record<CameraType, { label: InterfaceKey }>;

export const SOURCE_ROLE_KEYS = {
  'high-resolution': { label: 'live.quality.high', sourceName: 'main' },
  'mid-resolution': { label: 'live.quality.mid', sourceName: 'mid' },
  'low-resolution': { label: 'live.quality.low', sourceName: 'sub' },
  snapshot: { label: 'live.quality.snapshot', sourceName: 'snapshot' },
} as const satisfies Record<CameraRole, { label: InterfaceKey; sourceName: string }>;

export const ACTIVITY_MODE_KEYS = {
  'always-on': { label: 'camera_settings.activity_mode.always-on', hint: 'camera_settings.activity_mode.always-on_hint' },
  activity: { label: 'camera_settings.activity_mode.activity', hint: 'camera_settings.activity_mode.activity_hint' },
  standby: { label: 'camera_settings.activity_mode.standby', hint: 'camera_settings.activity_mode.standby_hint' },
} as const satisfies Record<CameraActivityMode, { label: InterfaceKey; hint: InterfaceKey }>;

export const PLAYER_FORMAT_KEYS = {
  picture: { label: 'camera_settings.view.player_format_picture' },
  '16:9': { text: '16:9' },
  '4:3': { text: '4:3' },
} as const satisfies Record<CameraPlayerFormat, OptionText>;

export const SNAPSHOT_MODE_KEYS = {
  interval: { label: 'camera_settings.snapshot_mode.interval', hint: 'camera_settings.snapshot_mode.interval_hint' },
  onView: { label: 'camera_settings.snapshot_mode.onView', hint: 'camera_settings.snapshot_mode.onView_hint' },
  onDemand: { label: 'camera_settings.snapshot_mode.onDemand', hint: 'camera_settings.snapshot_mode.onDemand_hint' },
} as const satisfies Record<CameraPresets['snapshotMode'], { label: InterfaceKey; hint: InterfaceKey }>;

export const RECORDING_MODE_KEYS = {
  continuous: { label: 'camera_settings.recording_mode.continuous', hint: 'camera_settings.recording_mode.continuous_hint' },
  event: { label: 'camera_settings.recording_mode.event', hint: 'camera_settings.recording_mode.event_hint' },
  adhoc: { label: 'camera_settings.recording_mode.adhoc', hint: 'camera_settings.recording_mode.adhoc_hint' },
} as const satisfies Record<RecordingMode, { label: InterfaceKey; hint: InterfaceKey }>;

export function labeledOptions<K extends string>(options: Record<K, OptionText>, t: (key: string) => string): { label: string; value: K }[] {
  return (Object.keys(options) as K[]).map((value) => {
    const option: OptionText = options[value];
    return { label: 'text' in option ? option.text : t(option.label), value };
  });
}

export function playerFrame(format: CameraPlayerFormat = 'picture'): number | undefined {
  if (format === 'picture') return undefined;
  const [w, h] = format.split(':').map(Number);
  return w / h;
}
