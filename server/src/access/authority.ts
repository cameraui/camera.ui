import { inject } from '../container.js';
import { ACCESS_AREA_NAMES, rightsOf } from './catalog.js';
import { accessOf, rightsOfRole } from './grants.js';

import type { AccessRights } from '@camera.ui/sdk/internal';
import type { DBUser } from '../api/database/types.js';
import type { Access } from './access.js';
import type { AccessGrant } from './grants.js';

export function managesUser(access: Access, user: Pick<DBUser, 'role' | 'access'>): boolean {
  return access.covers(accessOf(user));
}

export function managesAccount(access: Access, userId: string): boolean {
  const user = inject('dbs').usersDB.get(userId);
  return user ? managesUser(access, user) : access.full;
}

export function carriersOf(roleId: string): DBUser[] {
  const carriers: DBUser[] = [];
  for (const { value: user } of inject('dbs').usersDB.getRange()) {
    // an admin keeps the grants from before, they count for nothing
    if (user.role === 'user' && user.access?.some((grant) => grant.roleId === roleId)) carriers.push(user);
  }
  return carriers;
}

export function managesRole(access: Access, userId: string, roleId: string, versions: AccessRights[]): boolean {
  if (access.full) return true;
  if (!versions.every((rights) => holds(access, rights))) return false;

  return carriersOf(roleId).every((user) => {
    if (user._id === userId) return false;
    return versions.every((rights) => access.covers(accessOf(user, undefined, (id) => (id === roleId ? rights : rightsOfRole(id)))));
  });
}

export function holds(access: Access, rights: AccessRights): boolean {
  return ACCESS_AREA_NAMES.every((area) => {
    const level = rights[area];
    return !level || rightsOf(area, level).every((right) => access.canSomewhere(right));
  });
}

export function unknownInGrants(grants: AccessGrant[]): string | undefined {
  const { roomsDB, camerasDB } = inject('dbs');
  const rooms = new Set(roomsDB.get('rooms')?.rooms.map((room) => room.id));

  for (const { roleId, scope } of grants) {
    if (!rightsOfRole(roleId)) return 'Role not exists';
    if (scope === 'all') continue;
    if (scope.rooms.some((id) => !rooms.has(id))) return 'Room not exists';
    if (scope.cameras.some((id) => !camerasDB.get(id))) return 'Camera not exists';
  }
  return undefined;
}
