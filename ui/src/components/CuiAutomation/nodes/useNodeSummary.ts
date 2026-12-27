import { useAllSensors } from '@camera.ui/browser';
import { getSensorPropertySpec } from '@shared/types';

import { AutomationsQuery } from '@/api/routes/automations.js';
import { sensorValueLabel } from '@/common/sensorDisplay.js';

import { useCameraNames } from '../config/useCameraOptions.js';
import { getNodeSummary } from '../utils.js';

import type { SensorPropertySpec } from '@camera.ui/sdk';
import type { AutomationNodeData, TriggerSensorData } from '../types.js';

function fromText(text: string, spec: SensorPropertySpec | undefined): unknown {
  if (spec?.type === 'boolean') return text === 'true';
  if (spec?.type === 'number') return Number(text);
  const known = [...Object.values(spec?.values ?? {}), ...(spec?.choices ?? []).map((choice) => choice.value)];
  return known.find((value) => String(value) === text) ?? text;
}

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

  function sensorValue({ sensorId, sensorType, properties, value }: TriggerSensorData): string | undefined {
    if (properties?.length !== 1 || typeof value !== 'string' || value.includes('{{')) return undefined;
    const [property] = properties;
    const spec = sensors.value.find((s) => s.id === sensorId)?.propertySpecs.value?.[property] ?? getSensorPropertySpec(sensorType, property);
    if (spec?.type === 'object') return undefined;
    return sensorValueLabel(sensorType, property, fromText(value, spec), spec);
  }

  function automationName(id: string): string | undefined {
    return automations?.value?.find((flow) => flow._id === id)?.name;
  }

  return computed(() => getNodeSummary(data(), { cameraName, sensorLabel, sensorValue, automationName, t }));
}
