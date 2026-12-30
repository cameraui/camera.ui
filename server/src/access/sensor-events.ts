import { readsSensor, shownSensor } from './visible.js';

import type { SensorAddedEvent, SensorEventMessage, StoredSensorData } from '../rpc/interfaces/sensor.js';
import type { Access } from './access.js';
import type { PlacedSensor } from './visible.js';

export function shownSensorEvent(access: Access, event: SensorEventMessage, sensor: StoredSensorData, before: PlacedSensor = sensor): SensorEventMessage | undefined {
  const known = readsSensor(access, before);
  if (!readsSensor(access, sensor)) {
    return known ? { type: 'sensor:deleted', data: { sensorId: sensor.id, sensorType: sensor.type } } : undefined;
  }
  if (!known || event.type === 'sensor:added') return { type: 'sensor:added', data: addedSensor(shownSensor(access, sensor)) };
  if (event.type === 'sensor:adopted') return undefined;
  if (event.type === 'sensor:assignment:changed' && !access.sees((event.data as { cameraId: string }).cameraId)) return undefined;
  return 'assignedCameraIds' in event.data ? { ...event, data: { ...event.data, assignedCameraIds: shownSensor(access, sensor).assignedCameraIds } } : event;
}

export function addedSensor(sensor: StoredSensorData): SensorAddedEvent {
  const { type, properties, capabilities, propertySpecs } = sensor;
  return { sensor, state: { type, properties, capabilities, propertySpecs } };
}
