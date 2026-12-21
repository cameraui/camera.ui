import { inject } from '../container.js';
import { DETECTION_SENSOR_TYPES } from './types.js';

import type { SensorType } from '@camera.ui/sdk';

const DETECTION_PROPERTIES: ReadonlySet<string> = new Set(['detected', 'detections', 'staticDetections', 'labels', 'identities', 'plates', 'decibels']);

interface WatchingSensor {
  type: SensorType | string;
  assignedCameraIds: string[];
}

export function isDetectionProperty(property: string): boolean {
  return DETECTION_PROPERTIES.has(property);
}

export function privateSince(sensor: WatchingSensor): number | undefined {
  if (!DETECTION_SENSOR_TYPES.has(sensor.type as SensorType)) return undefined;
  const api = inject('api');
  let since: number | undefined;
  for (const cameraId of sensor.assignedCameraIds) {
    const privacy = api.getCamera(cameraId)?.privacy;
    if (privacy?.enabled) since = Math.min(since ?? Infinity, privacy.since ?? 0);
  }
  return since;
}

export function forViewer<T extends { properties: Record<string, unknown> }>(sensor: WatchingSensor, value: T): T {
  if (privateSince(sensor) === undefined) return value;
  const properties = Object.fromEntries(Object.entries(value.properties).filter(([property]) => !DETECTION_PROPERTIES.has(property)));
  return { ...value, properties: 'detected' in value.properties ? { ...properties, detected: false } : properties };
}
