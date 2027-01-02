import { CAMERA_LOG_RIGHTS } from '../../access/catalog.js';
import { recordAction } from '../../audit/calls.js';

import type { AccessRight } from '@camera.ui/sdk';
import type { Namespace, Socket } from 'socket.io';
import type { Access } from '../../access/access.js';
import type { AuditRecord } from '../../audit/types.js';
import type { SocketNsp } from './types.js';

export const INSTALL_LOG_RIGHTS: AccessRight[] = ['logs:read', 'plugins:write', 'plugins_install:write', 'updates:write'];
export const LIMITED_ROOM = 'limited';

export const CORE_STATUS_RIGHTS: AccessRight[] = ['system:read', 'metrics:read'];
export const PLUGIN_STATUS_RIGHTS: AccessRight[] = ['plugins:read', 'workers:read', 'metrics:read'];

// one of them opens the namespace, without an entry every account may connect
const NAMESPACE_RIGHTS: Partial<Record<SocketNsp, AccessRight[]>> = {
  '/logs': [...INSTALL_LOG_RIGHTS, ...CAMERA_LOG_RIGHTS],
  '/status': [...CORE_STATUS_RIGHTS, ...PLUGIN_STATUS_RIGHTS, 'settings:read'],
  '/metrics': ['metrics:read'],
  '/plugins': ['plugins:read'],
  '/server': ['updates:read', 'mqtt:read', 'backup:read'],
  '/cameras': ['cameras:read'],
  '/sensors': ['sensors:write'],
  '/workers': ['workers:read'],
  '/training': ['training:read'],
};

export function mayConnect(access: Access, nsp: SocketNsp): boolean {
  const rights = NAMESPACE_RIGHTS[nsp];
  return !rights || hasOneOf(access, rights);
}

export function socketAccess(socket: Socket): Access {
  return socket.data.access as Access;
}

export function recordOfSocket(socket: Socket, action: Omit<AuditRecord, 'cameras'>, cameraIds: string[] = []): void {
  recordAction(socket.data as { userId: string; tokenId: string }, action, cameraIds, action.result !== 'refused');
}

export function limitedSockets(nsp: Namespace): Socket[] {
  return [...(nsp.adapter.rooms.get(LIMITED_ROOM) ?? [])].map((id) => nsp.sockets.get(id)).filter((socket) => socket !== undefined);
}

// `shown` cuts the payload down for one access, without a result the socket gets nothing
export function emitShown<T>(nsp: Namespace, event: string, payload: T, shown: (payload: T, access: Access) => T | undefined, room?: string): void {
  (room ? nsp.to(room) : nsp).except(LIMITED_ROOM).emit(event, payload);

  for (const socket of limitedSockets(nsp)) {
    if (room && !socket.rooms.has(room)) continue;
    const visible = shown(payload, socketAccess(socket));
    if (visible !== undefined) socket.emit(event, visible);
  }
}

export function emitTo(nsp: Namespace, rights: AccessRight[], event: string, payload: unknown): void {
  emitShown(nsp, event, payload, (value, access) => (hasOneOf(access, rights) ? value : undefined));
}

export function hasOneOf(access: Access, rights: AccessRight[]): boolean {
  return rights.some((right) => access.canSomewhere(right));
}
