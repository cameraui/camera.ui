import ActivityModeActivityIcon from '~icons/fluent/pulse-24-filled';
import ActivityModeSleepIcon from '~icons/icon-park-solid/sleep';
import SnapshotIcon from '~icons/mdi/camera-timer';
import ActivityModePerCameraIcon from '~icons/mdi/cctv';
import LiveIcon from '~icons/mdi/video-outline';
import ActivityModeAlwaysOnIcon from '~icons/mdi/webcam';
import ActivityModeViewIcon from '~icons/mingcute/grid-fill';

import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { CameraActivityMode } from '@camera.ui/sdk';
import type { Component } from 'vue';

export const ACTIVITY_MODE_ITEMS: { mode: CameraActivityMode | undefined; key: string; icon: Component }[] = [
  { mode: undefined, key: 'per_camera', icon: ActivityModePerCameraIcon },
  { mode: 'always-on', key: 'always_on', icon: ActivityModeAlwaysOnIcon },
  { mode: 'standby', key: 'standby', icon: ActivityModeSleepIcon },
  { mode: 'activity', key: 'activity', icon: ActivityModeActivityIcon },
];

export const SNAPSHOT_INTERVALS = [2, 5, 10, 30, 60];

export function formatSnapshotInterval(seconds: number): string {
  return seconds < 60 ? `${seconds}s` : `${seconds / 60}min`;
}

export function useTileOptions() {
  const { t } = useI18n();

  function activityItems(current: CameraActivityMode | undefined | null, pick: (mode: CameraActivityMode | undefined) => void): MenuItem[] {
    const group = t('components.form.label.activity_mode');
    return [
      {
        group,
        label: t('views.camview.activity_mode_view'),
        description: t('views.camview.activity_mode_view_hint'),
        icon: ActivityModeViewIcon,
        active: current === undefined,
        onClick: () => pick(undefined),
      },
      ...ACTIVITY_MODE_ITEMS.filter((item) => item.mode).map((item) => ({
        group,
        label: t(`components.form.tooltip.activity_mode_${item.key}`),
        description: t(`components.form.hint.activity_mode_${item.key}`),
        icon: item.icon,
        active: item.mode === current,
        onClick: () => pick(item.mode),
      })),
    ];
  }

  function pictureItems(current: number | undefined | null, pick: (seconds: number | undefined) => void): MenuItem[] {
    const group = t('views.camview.picture');
    return [
      {
        group,
        label: t('views.camview.picture_live'),
        description: t('views.camview.picture_live_hint'),
        icon: LiveIcon,
        active: current === undefined,
        onClick: () => pick(undefined),
      },
      ...SNAPSHOT_INTERVALS.map((seconds) => ({
        group,
        label: t('views.camview.picture_snapshot', { time: formatSnapshotInterval(seconds) }),
        icon: SnapshotIcon,
        active: seconds === current,
        onClick: () => pick(seconds),
      })),
    ];
  }

  return { activityItems, pictureItems };
}
