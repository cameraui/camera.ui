import { DETECTION_SENSOR_TYPES, isSourceFor } from '@shared/types';

import type { PluginAssignments, SensorType } from '@camera.ui/sdk';

export interface SlotSensor {
  id: string;
  type: SensorType;
  pluginId: string;
  requiresFrames: boolean;
}

export interface SlotCamera {
  assignments?: PluginAssignments;
}

export function sensorProvidedForCamera(sensor: SlotSensor, camera: SlotCamera | undefined): boolean {
  if (!camera || isSourceFor(camera.assignments, sensor)) return true;
  // a detector without frames keeps its own state beside the source
  return DETECTION_SENSOR_TYPES.has(sensor.type) && !sensor.requiresFrames;
}
