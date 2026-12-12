import { useAllSensors } from '@camera.ui/browser';

import { AutomationsQuery } from '@/api/routes/automations.js';

import { useCameraNames } from '../config/useCameraOptions.js';
import { getNodeSummary } from '../utils.js';

import type { AutomationNodeData } from '../types.js';

export function useNodeSummary(data: () => AutomationNodeData | undefined, type: string): ComputedRef<string | undefined> {
  const { t } = useI18n();
  const { cameraName } = useCameraNames();
  const { sensors } = useAllSensors({ sensorIds: [] });
  // the node type never changes, only automation nodes need the list
  const automations = type === 'action-automation' ? new AutomationsQuery().getAutomationsQuery().data : undefined;

  function sensorLabel(id: string): string | undefined {
    const sensor = sensors.value.find((s) => s.id === id);
    return sensor ? sensor.displayName.value || sensor.name : undefined;
  }

  function automationName(id: string): string | undefined {
    return automations?.value?.find((flow) => flow._id === id)?.name;
  }

  return computed(() => getNodeSummary(data(), { cameraName, sensorLabel, automationName, t }));
}
