import { asyncComponent } from '@/common/asyncComponent.js';

import type { ReactiveSensor } from '@camera.ui/browser';
import type { SensorHistoryTarget } from './types.js';

const SensorHistoryDialog = asyncComponent(() => import('./SensorHistory.vue'));

export function liveHistoryTarget(sensor: ReactiveSensor<object>): SensorHistoryTarget {
  return { id: sensor.id, name: sensor.displayName.value, type: sensor.type, propertySpecs: sensor.propertySpecs.value };
}

export function useSensorHistoryDialog() {
  const { t } = useI18n();
  const dialog = useCuiDialog();

  return function openSensorHistory({ id, name, type, propertySpecs }: SensorHistoryTarget) {
    dialog.openComponentDialog(SensorHistoryDialog, {
      data: {
        title: `${name} · ${t('common.section.history')}`,
        hideConfirmButton: true,
        contentProps: { sensorId: id, sensorType: type, propertySpecs },
      },
      dialogSize: {
        desktop: { width: '720px' },
      },
    });
  };
}
