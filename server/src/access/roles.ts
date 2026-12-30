import { ACCESS_AREAS } from '@camera.ui/sdk/internal';

import { ACCESS_AREA_NAMES } from './catalog.js';

import type { AccessRights } from '@camera.ui/sdk/internal';

export type BuiltinRoleId = 'user' | 'viewer' | 'operator' | 'technician' | 'manager';

const USER: AccessRights = {
  live: 'read',
  talk: 'write',
  controls: 'read',
  locks: 'read',
  events: 'read',
  recordings: 'read',
  export: 'write',
  sensors: 'read',
  assistant: 'write',
};

export const BUILTIN_ROLES: Record<BuiltinRoleId, AccessRights> = {
  user: USER,
  viewer: { live: 'read', events: 'read', controls: 'read', locks: 'read' },
  operator: { ...USER, ptz: 'write', controls: 'write', privacy: 'write', events: 'write', recordings: 'write' },
  technician: { live: 'read', settings: 'write', sources: 'read', sensors: 'write', metrics: 'read', logs: 'read', plugins: 'read' },
  manager: { ...USER, ...everyCameraRight(), users: 'write', alerts: 'write' },
};

export function builtinRole(id: string): AccessRights | undefined {
  return Object.hasOwn(BUILTIN_ROLES, id) ? BUILTIN_ROLES[id as BuiltinRoleId] : undefined;
}

function everyCameraRight(): AccessRights {
  const areas = ACCESS_AREA_NAMES.filter((area) => ACCESS_AREAS[area].scope === 'camera');
  return Object.fromEntries(areas.map((area) => [area, ACCESS_AREAS[area].levels.at(-1)]));
}
