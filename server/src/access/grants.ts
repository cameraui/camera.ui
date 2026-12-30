import { inject } from '../container.js';
import { Access } from './access.js';
import { builtinRole } from './roles.js';

import type { AccessArea, AccessRights } from '@camera.ui/sdk/internal';
import type { DBShare, DBUser } from '../api/database/types.js';
import type { DBToken } from '../api/types/index.js';
import type { AccessScope, ScopedRights } from './access.js';

export type AccessOverrides = { [A in AccessArea]?: AccessRights[A] | 'none' };

export interface AccessGrant {
  roleId: string;
  scope: AccessScope;
  overrides: AccessOverrides;
}

export function defaultGrants(): AccessGrant[] {
  return [{ roleId: 'user', scope: 'all', overrides: {} }];
}

export function accessOf({ role, access }: Pick<DBUser, 'role' | 'access'>, token?: Pick<DBToken, 'limit' | 'preview'>, roleRights = rightsOfRole): Access {
  const grants = (access ?? []).map((grant) => rightsOfGrant(grant, roleRights(grant.roleId)));
  const own = role === 'user' ? Access.of(grants, roomCameras()) : Access.FULL;
  const previewed = token?.preview && inject('dbs').usersDB.get(token.preview);
  if (previewed) return own.limitedTo(accessOf(previewed));
  return token?.limit ? own.limitedTo(Access.of([token.limit], roomCameras())) : own;
}

export function accessOfUser(userId: string): Access {
  const user = inject('dbs').usersDB.get(userId);
  return user ? accessOf(user) : Access.NONE;
}

export function accessOfShare({ createdBy, cameraId }: Pick<DBShare, 'createdBy' | 'cameraId'>): Access | undefined {
  const access = accessOfUser(createdBy);
  return access.can('shares:write', cameraId) ? access : undefined;
}

export function accessOfToken(token: DBToken): Access | undefined {
  const user = inject('dbs').usersDB.get(token.user_id);
  return user && accessOf(user, token);
}

export function rightsOfRole(roleId: string): AccessRights | undefined {
  return builtinRole(roleId) ?? inject('dbs').rolesDB.get(roleId)?.rights;
}

function rightsOfGrant({ scope, overrides }: AccessGrant, role: AccessRights | undefined): ScopedRights {
  if (!role) return { rights: {}, scope };

  const rights = Object.fromEntries(Object.entries({ ...role, ...overrides }).filter(([, level]) => level !== 'none'));
  return { rights, scope };
}

function roomCameras(): (roomId: string) => string[] {
  let byRoom: Map<string | null, { key: string }[]> | undefined;

  return (roomId) => {
    byRoom ??= Map.groupBy(inject('dbs').camerasDB.getRange(), ({ value }) => value.roomId);
    return (byRoom.get(roomId) ?? []).map(({ key }) => key);
  };
}
