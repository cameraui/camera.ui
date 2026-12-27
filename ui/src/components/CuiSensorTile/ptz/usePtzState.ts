import { PTZProperty } from '@camera.ui/sdk';

import { toneColor } from '@/common/sensorDisplay.js';

import type { ReactiveSensor } from '@camera.ui/browser';

export const PRESET_CHIPS = 8;

export function usePtzState(sensor: () => ReactiveSensor<object>) {
  const { t } = useI18n();

  const moving = computed(() => sensor().getProperty(PTZProperty.Moving) === true);
  const color = toneColor('info');
  const stateText = computed(() => {
    if (!sensor().online.value) return t('common.state.offline');
    return t(moving.value ? 'sensor_states.ptz.moving' : 'sensor_states.ptz.ready');
  });

  return { moving, color, stateText };
}
