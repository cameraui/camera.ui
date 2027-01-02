import { SensorCategory, sensorMeta } from '@camera.ui/sdk';
import { sensorAccess } from '@camera.ui/sdk/internal';

import type { ReactiveSensor } from '@camera.ui/browser';
import type { AccessRight } from '@camera.ui/sdk';
import type { AccessView } from '@shared/types';
import type { RouteLocationNormalizedLoaded, RouteRecordRaw } from 'vue-router';

const FULL_ACCESS: AccessView = { id: 'full', full: true, rights: {}, rooms: {} };

// what an account without admin rights may do on a server before 2.7
const FORMER_USER_ACCESS: AccessView = {
  id: 'former',
  full: false,
  rights: {
    'live:read': 'all',
    'talk:write': 'all',
    'controls:read': 'all',
    'locks:read': 'all',
    'events:read': 'all',
    'recordings:read': 'all',
    'export:write': 'all',
    'assistant:write': 'all',
  },
  rooms: {},
};

export function accessOfRole(role: string | undefined): AccessView {
  return role === 'admin' || role === 'master' ? FULL_ACCESS : FORMER_USER_ACCESS;
}

export function can(right: AccessRight, cameraId?: string): boolean {
  const { access } = useAuthStore();
  if (access.full) return true;

  const reach = access.rights[right];
  if (!reach) return false;
  return reach === 'all' || cameraId === undefined || reach.includes(cameraId);
}

export function canOneOf(rights: readonly AccessRight[], cameraId?: string): boolean {
  return rights.some((right) => can(right, cameraId));
}

export function canOnAll(right: AccessRight, cameraIds: readonly string[]): boolean {
  return cameraIds.every((cameraId) => can(right, cameraId));
}

export function canInRoom(right: AccessRight, roomId: string): boolean {
  const { access } = useAuthStore();
  return access.full || access.rights[right] === 'all' || !!access.rooms[right]?.includes(roomId);
}

export function canControl({ type, assignedCameraIds, roomId }: ReactiveSensor): boolean {
  const { access } = useAuthStore();
  if (access.full) return true;

  const { write } = sensorAccess(type);
  if (assignedCameraIds.value.length) return assignedCameraIds.value.some((cameraId) => can(write, cameraId));
  return roomId.value === undefined ? access.rights[write] === 'all' : canInRoom(write, roomId.value);
}

export function canOpenSettings(cameraId?: string): boolean {
  return canOneOf(['settings:read', 'sources:read'], cameraId);
}

export function canReadLog(cameraId: string): boolean {
  return canOneOf(['logs:read', 'settings:write'], cameraId);
}

export function canConfigure({ assignedCameraIds }: { assignedCameraIds: readonly string[] }): boolean {
  return assignedCameraIds.length ? canOnAll('settings:write', assignedCameraIds) : can('sensors:write');
}

export function canControlAll(sensors: readonly ReactiveSensor[]): boolean {
  return sensors.every((sensor) => sensorMeta(sensor.type)?.category !== SensorCategory.Control || canControl(sensor));
}

export function canOpen(route: RouteRecordRaw | RouteLocationNormalizedLoaded): boolean {
  const { right, ownAccount } = route.meta?.auth ?? {};
  if (ownAccount && isSharedAccount()) return false;
  if (!right || right === 'none') return true;
  return Array.isArray(right) ? canOneOf(right) : can(right as AccessRight);
}

export function hasFullAccess(): boolean {
  return useAuthStore().access.full;
}

export function isMasterAccount(): boolean {
  return hasFullAccess() && useAuthStore().user?.role === 'master';
}

export function isSharedAccount(): boolean {
  return useAuthStore().user?.shared === true;
}
