import { inject } from '../container.js';
import { DETECTION_SENSOR_TYPES } from './types.js';

import type { SensorType } from '@camera.ui/sdk';

const DETECTION_PROPERTIES: ReadonlySet<string> = new Set(['detected', 'detections', 'staticDetections', 'labels', 'identities', 'plates', 'decibels']);
const MAX_SPANS_PER_CAMERA = 1000;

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

export async function recordPrivacySpan(cameraId: string, from: number, to: number): Promise<void> {
  const db = inject('dbs').privacySpansDB;
  await db.put(spanKey(cameraId, from), { cameraId, from, to });
  const keys = [...db.getKeys({ start: spanKey(cameraId, 0), end: `${cameraId};` })];
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_SPANS_PER_CAMERA))) await db.remove(key);
}

export async function forgetPrivacySpans(cameraId: string): Promise<void> {
  const db = inject('dbs').privacySpansDB;
  for (const key of [...db.getKeys({ start: spanKey(cameraId, 0), end: `${cameraId};` })]) await db.remove(key);
}

export function hiddenFromViewer(sensor: WatchingSensor): (timestamp: number) => boolean {
  if (!DETECTION_SENSOR_TYPES.has(sensor.type as SensorType)) return () => false;
  const since = privateSince(sensor);
  const db = inject('dbs').privacySpansDB;
  const spans = sensor.assignedCameraIds.flatMap((cameraId) => [...db.getRange({ start: spanKey(cameraId, 0), end: `${cameraId};` })].map(({ value }) => value));
  return (timestamp) => (since !== undefined && timestamp >= since) || spans.some((span) => timestamp >= span.from && timestamp <= span.to);
}

export function forViewer<T extends { properties: Record<string, unknown> }>(sensor: WatchingSensor, value: T): T {
  if (privateSince(sensor) === undefined) return value;
  const properties = Object.fromEntries(Object.entries(value.properties).filter(([property]) => !DETECTION_PROPERTIES.has(property)));
  return { ...value, properties: 'detected' in value.properties ? { ...properties, detected: false } : properties };
}

function spanKey(cameraId: string, from: number): string {
  return `${cameraId}:${String(from).padStart(15, '0')}`;
}
