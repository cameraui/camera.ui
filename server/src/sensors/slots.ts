import { SensorType } from '@camera.ui/sdk';

import { getAssignmentKey, MULTI_PROVIDER_TYPES } from './types.js';

import type { AssignedPlugin, PluginAssignments } from '@camera.ui/sdk';

export interface SlotSensor {
  id: string;
  type: SensorType;
  pluginId: string;
}

export type SlotEntry = Required<AssignedPlugin>;

type SlotMap = Record<string, AssignedPlugin | AssignedPlugin[] | undefined>;

export function sensorSlot(assignments: PluginAssignments | undefined, type: SensorType): AssignedPlugin | AssignedPlugin[] | undefined {
  return (assignments as SlotMap | undefined)?.[getAssignmentKey(type)];
}

export function chosenSensorId(assignments: PluginAssignments | undefined, type: SensorType): string | undefined {
  const slot = sensorSlot(assignments, type);
  return Array.isArray(slot) ? undefined : slot?.sensorId;
}

export function isSensorInUse(assignments: PluginAssignments | undefined, type: SensorType, sensorId: string): boolean {
  const slot = sensorSlot(assignments, type);
  if (Array.isArray(slot)) return slot.some((entry) => entry.sensorId === sensorId);
  return slot?.sensorId === sensorId;
}

export function isSourceFor(assignments: PluginAssignments | undefined, sensor: SlotSensor): boolean {
  if (isSensorInUse(assignments, sensor.type, sensor.id)) return true;
  return sensor.type === SensorType.Object && assignments?.objectAssist?.id === sensor.pluginId;
}

export function applySensorUse(assignments: PluginAssignments, type: SensorType, entry: SlotEntry, inUse: boolean): boolean {
  const slots = assignments as SlotMap;
  const key = getAssignmentKey(type);
  const slot = slots[key];

  if (MULTI_PROVIDER_TYPES.has(type)) {
    const entries = Array.isArray(slot) ? slot : [];
    if (entries.some((current) => current.sensorId === entry.sensorId) === inUse) return false;
    slots[key] = inUse ? [...entries, entry] : entries.filter((current) => current.sensorId !== entry.sensorId);
    return true;
  }

  const current = Array.isArray(slot) ? undefined : slot;
  if (inUse) {
    if (current?.sensorId === entry.sensorId) return false;
    slots[key] = entry;
    return true;
  }
  if (current?.sensorId !== entry.sensorId) return false;
  slots[key] = undefined;
  return true;
}
