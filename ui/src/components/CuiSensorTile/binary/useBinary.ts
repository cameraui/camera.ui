import { ContactProperty, sensorMeta, SensorType } from '@camera.ui/sdk';

import { sensorStatus, sensorToneColor, toneColor } from '@/common/sensorDisplay.js';

import { BINARY_GROUPS } from './groups.js';

import type { ReactiveSensor } from '@camera.ui/browser';

const OWN_CALM_TEXT = new Set<string>([SensorType.Smoke, SensorType.Leak]);

export function useBinary(sensor: () => ReactiveSensor<object>) {
  const { t } = useI18n();

  const type = sensor().type;
  const property = sensorMeta(type)!.semantics!.stateProperty;
  const group = BINARY_GROUPS[type] ?? 'alarm';
  const alarm = group === 'alarm' || group === 'leak';

  const active = computed(() => sensor().getProperty(property) === true);
  const color = computed(() => sensorToneColor(type, true) ?? toneColor('warn'));
  const kind = computed(() => (type === SensorType.Contact ? sensor().getProperty<string>(ContactProperty.Kind) : undefined));

  const stateText = computed(() => {
    if (!sensor().online.value) return t('common.state.offline');
    if (alarm && !active.value && !OWN_CALM_TEXT.has(type)) return t('sensor_states.shared.all_clear');
    return sensorStatus(type, sensor(), t);
  });
  const headline = computed(() => {
    if (!sensor().online.value) return t('common.state.offline');
    return kind.value ? t(`sensor_types.kind.${kind.value}`) : t(`sensor_types.type.${type}`);
  });

  return { property, group, alarm, active, color, kind, stateText, headline };
}
