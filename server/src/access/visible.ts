import { sensorAccess } from '@camera.ui/sdk/internal';

import { inject } from '../container.js';
import { forViewer } from '../sensors/privacy.js';
import { sensorRoomId } from '../sensors/room.js';
import { CAMERA_LOG_RIGHTS } from './catalog.js';

import type { CameraRight, SensorType } from '@camera.ui/sdk';
import type { DBFloorPlan, DBRoomCatalog } from '../api/database/types.js';
import type { PutFloorPlanInput } from '../api/schemas/floorplan.schema.js';
import type { SensorRefreshedState } from '../rpc/interfaces/sensor.js';
import type { ServerSensor } from '../sensors/sensor.js';
import type { Access } from './access.js';

export interface PlacedSensor {
  type: SensorType;
  assignedCameraIds: string[];
  boundCameraId?: string;
  roomId?: string;
}

const DETECTION_RIGHTS: CameraRight[] = ['live:read', 'events:read'];

export function readsCameraLog(access: Access, cameraId: string): boolean {
  return CAMERA_LOG_RIGHTS.some((right) => access.can(right, cameraId));
}

export function readsDetections(access: Access, cameraId: string): boolean {
  return DETECTION_RIGHTS.some((right) => access.can(right, cameraId));
}

export function seesRoom(access: Access, roomId: string): boolean {
  return access.can('rooms:write') || access.hasRoom(roomId) || visibleRoomIds(access).has(roomId);
}

export function readsSensor(access: Access, sensor: PlacedSensor): boolean {
  if (access.full) return true;
  const { type, assignedCameraIds } = sensor;
  if (!assignedCameraIds.length) {
    const roomId = sensorRoomId(sensor);
    return access.can('sensors:write') || (access.can('sensors:read') && (roomId === undefined ? access.seesEverything : seesRoom(access, roomId)));
  }

  const { read } = sensorAccess(type);
  return assignedCameraIds.some((cameraId) => access.sees(cameraId) && (!read || read.some((right) => access.can(right, cameraId))));
}

export function switchesSensor(access: Access, sensor: PlacedSensor): boolean {
  const { write } = sensorAccess(sensor.type);
  if (sensor.assignedCameraIds.length) return sensor.assignedCameraIds.some((cameraId) => access.can(write, cameraId));
  const roomId = sensorRoomId(sensor);
  return roomId === undefined ? access.cameras(write) === 'all' : access.canInRoom(write, roomId);
}

export function gainsSensor(access: Access, before: PlacedSensor, after: Partial<PlacedSensor>): boolean {
  const gains = !switchesSensor(access, before) && switchesSensor(access, { ...before, ...after });
  return gains || (!!access.account && gainsSensor(access.account, before, after));
}

export function configuresSensor(access: Access, { assignedCameraIds }: PlacedSensor): boolean {
  if (assignedCameraIds.length) return assignedCameraIds.every((cameraId) => access.can('settings:write', cameraId));
  return access.can('sensors:write');
}

export function shownSensor<T extends PlacedSensor & { room?: string; properties: Record<string, unknown> }>(access: Access, sensor: T): T {
  if (access.full) return sensor;
  const { boundCameraId, roomId, room, ...rest } = forViewer(sensor, sensor);
  return {
    ...rest,
    assignedCameraIds: sensor.assignedCameraIds.filter((cameraId) => access.sees(cameraId)),
    ...(boundCameraId !== undefined && access.sees(boundCameraId) && { boundCameraId }),
    ...(roomId !== undefined && seesRoom(access, roomId) && { roomId, room }),
  } as unknown as T;
}

export function shownStates(access: Access, sensors: Iterable<ServerSensor>): Record<string, SensorRefreshedState> {
  const states: Record<string, SensorRefreshedState> = {};
  for (const sensor of sensors) {
    if (readsSensor(access, sensor.data)) states[sensor.id] = access.full ? sensor.getState() : forViewer(sensor, sensor.getState());
  }
  return states;
}

export function addsCamera(access: Access, roomId?: string): boolean {
  return access.cameras('cameras:write') === 'all' || (roomId !== undefined && access.canInRoom('cameras:write', roomId));
}

export function movesCamera(access: Access, cameraId: string, roomId: string): boolean {
  return access.can('rooms:write') && access.sees(cameraId) && !access.gainsByMoving(cameraId, roomId);
}

export function dissolvesRoom(access: Access, roomId: string, fallbackId: string): boolean {
  if (access.full) return true;
  const cameras = [...inject('dbs').camerasDB.getRange()].filter(({ value }) => value.roomId === roomId);
  const sensors = inject('sensorRegistry')
    .getRecords()
    .filter((record) => record.boundCameraId === undefined && record.roomId === roomId);
  return cameras.every(({ key }) => movesCamera(access, key, fallbackId)) && !sensors.some((record) => gainsSensor(access, record, { roomId: fallbackId }));
}

export function visibleRooms(access: Access, catalog: DBRoomCatalog): DBRoomCatalog {
  if (access.can('rooms:write')) return catalog;
  const seen = visibleRoomIds(access);
  const rooms = catalog.rooms.filter((room) => access.hasRoom(room.id) || seen.has(room.id));
  const levelIds = new Set(rooms.map((room) => room.levelId));
  return { ...catalog, rooms, levels: catalog.levels.filter((level) => levelIds.has(level.id)) };
}

export function visibleFloorPlan(access: Access, plan: DBFloorPlan): DBFloorPlan {
  if (access.full) return plan;
  const registry = inject('sensorRegistry');
  const seen = visibleRoomIds(access);
  const shown = (roomId: string): boolean => access.can('rooms:write') || access.hasRoom(roomId) || seen.has(roomId);

  return {
    ...plan,
    rooms: plan.rooms.filter((room) => shown(room.roomId)),
    connections: plan.connections.filter((connection) => shown(connection.fromRoomId) && shown(connection.toRoomId)),
    cameras: plan.cameras.filter((camera) => access.sees(camera.cameraId)),
    sensors: plan.sensors.filter((sensor) => {
      const record = registry.getRecord(sensor.sensorId);
      return record && readsSensor(access, record);
    }),
  };
}

export function withHiddenPlacements(access: Access, stored: DBFloorPlan, sent: PutFloorPlanInput): PutFloorPlanInput {
  if (access.full) return sent;
  const shown = visibleFloorPlan(access, stored);
  const cameras = new Set(shown.cameras.map((camera) => camera.cameraId));
  const sensors = new Set(shown.sensors.map((sensor) => sensor.sensorId));
  const hiddenCameras = stored.cameras.filter((camera) => !cameras.has(camera.cameraId));
  const hiddenSensors = stored.sensors.filter((sensor) => !sensors.has(sensor.sensorId));
  const taken = new Set([...hiddenCameras.map((camera) => camera.cameraId), ...hiddenSensors.map((sensor) => sensor.sensorId)]);

  return {
    ...sent,
    cameras: [...sent.cameras.filter((camera) => !taken.has(camera.cameraId)), ...hiddenCameras],
    sensors: [...sent.sensors.filter((sensor) => !taken.has(sensor.sensorId)), ...hiddenSensors],
  };
}

function visibleRoomIds(access: Access): Set<string> {
  const rooms = new Set<string>();
  for (const { key, value } of inject('dbs').camerasDB.getRange()) {
    if (value.roomId && access.sees(key)) rooms.add(value.roomId);
  }
  return rooms;
}
