import { AccessProperty, AccessResult, DoorbellProperty, SceneProperty, sensorMeta, SensorType } from '@camera.ui/sdk';

import { sensorToneColor, toneColor } from '@/common/sensorDisplay.js';

import { useRelativeTime } from '../useRelativeTime.js';
import { useSensorMoments } from '../useSensorMoments.js';
import { useSensorSettings } from '../useSensorSettings.js';

import type { ReactiveSensor } from '@camera.ui/browser';
import type { TileMomentRow } from '../frame/types.js';
import type { SensorMoment } from '../useSensorMoments.js';

const DETAILS: Partial<Record<string, string[]>> = {
  [SensorType.Access]: [AccessProperty.Method, AccessProperty.User],
};

export function useEventSensor(sensor: () => ReactiveSensor<object>) {
  const { t } = useI18n();
  const { timeAgo } = useRelativeTime();
  const { send } = useSensorSettings(sensor);

  const type = sensor().type;
  const property = sensorMeta(type)!.semantics!.stateProperty;
  const { moments, loaded, active } = useSensorMoments(sensor, [property], DETAILS[type]);

  const runnable = type === SensorType.Scene;
  const last = computed(() => moments.value[0]);
  const color = computed(() => (last.value ? describe(last.value).color : undefined) ?? baseColor());

  const stateText = computed(() => {
    if (!sensor().online.value) return t('common.state.offline');
    const moment = last.value;
    if (active.value && moment) return momentText(moment);
    if (!moment) return t(`sensor_states.${type}.${runnable ? 'ready' : 'idle'}`);
    if (type === SensorType.Scene) return t('sensor_states.scene.ran_ago', { ago: timeAgo(moment.timestamp) });
    if (type === SensorType.Doorbell) return t('sensors.history.last_time', { ago: timeAgo(moment.timestamp) });
    return [momentText(moment), timeAgo(moment.timestamp)].join(' · ');
  });

  function describe(moment: SensorMoment): TileMomentRow {
    if (type === SensorType.Scene) return { label: t('sensor_states.scene.ran') };
    if (type === SensorType.Doorbell) return { label: t('sensor_states.doorbell.rang') };
    if (type !== SensorType.Access) return { label: t(`sensor_states.${type}.${String(moment.value)}`) };
    const method = moment.details[AccessProperty.Method];
    const user = moment.details[AccessProperty.User];
    return {
      label: t(`sensor_states.${type}.${String(moment.value)}`),
      detail: [user, method && t(`sensor_states.access.${String(method)}`)].filter(Boolean).join(' · ') || undefined,
      color: toneColor(moment.value === AccessResult.Granted ? 'ok' : 'alarm'),
    };
  }

  function momentText(moment: SensorMoment): string {
    if (type === SensorType.Scene) return t('sensor_states.scene.running');
    if (type === SensorType.Doorbell) return t('sensor_states.doorbell.ringing');
    if (type !== SensorType.Access) return describe(moment).label;
    // who and how say more than the result, the color shows that already
    return describe(moment).detail ?? describe(moment).label;
  }

  function baseColor(): string {
    return sensorToneColor(type, true) ?? toneColor('info');
  }

  function run() {
    send(SceneProperty.Active, true);
  }

  function ring() {
    send(DoorbellProperty.Ring, true);
  }

  return { runnable, moments, loaded, active, last, color, stateText, describe, run, ring };
}
