import { caller, ERROR_CODES, RPCException } from '@camera.ui/rpc';

import { Access } from './access.js';
import { accessOfUser } from './grants.js';

const MAX_STAMPED = 1000;

const stamped = new Map<string, Access>();

export function stampAccess(userId: string, access: Access): string {
  const key = `${userId}:${access.id}`;
  stamped.delete(key);
  stamped.set(key, access);
  if (stamped.size > MAX_STAMPED) stamped.delete(stamped.keys().next().value!);
  return access.id;
}

export function stampedAccess(userId: string, accessId: string): Access | undefined {
  const known = stamped.get(`${userId}:${accessId}`);
  if (known) return known;
  const current = accessOfUser(userId);
  return current.id === accessId ? current : undefined;
}

export function callFor(userId: string, access: Access): { onBehalfOf?: { userId: string; access: string } } {
  return access.full ? {} : { onBehalfOf: { userId, access: stampAccess(userId, access) } };
}

export function callerAccess(): Access {
  const from = caller();
  if (!from?.viewer) return Access.FULL;
  return stampedAccess(from.userId ?? '', from.access ?? '') ?? Access.NONE;
}

export function requireOfCaller(allowed: (access: Access) => boolean): void {
  if (!allowed(callerAccess())) throw new RPCException(ERROR_CODES.FORBIDDEN, 'Permission denied');
}
