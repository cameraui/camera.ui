import { ACCESS_AREAS } from '@camera.ui/sdk/internal';

import { i18n } from '@/i18n/index.js';

import type { AccessRight } from '@camera.ui/sdk';
import type { AccessArea, AccessAreaInfo, AccessRights } from '@camera.ui/sdk/internal';
import type { AccessGrant, AccessOverrides, RoleView } from '@shared/types';

export type AreaLevel = 'none' | 'read' | 'write';

export const ROLE_NAME_LENGTH = 64;

const LEVELS: AreaLevel[] = ['none', 'read', 'write'];
const AREAS = Object.entries(ACCESS_AREAS) as [AccessArea, AccessAreaInfo][];

export const ACCESS_GROUPS = [
  { name: 'cameras', areas: ['live', 'talk', 'ptz', 'controls', 'locks', 'privacy', 'cast', 'shares'] },
  { name: 'recordings', areas: ['events', 'recordings', 'export', 'delete', 'analysis', 'faces', 'recording_settings'] },
  { name: 'setup', areas: ['cameras', 'settings', 'sources', 'sensors', 'rooms', 'training'] },
  { name: 'automations', areas: ['automations', 'automations_run', 'automations_web', 'alerts', 'assistant', 'assistant_settings'] },
  { name: 'server', areas: ['users', 'audit', 'system', 'system_notifications', 'updates', 'backup', 'plugins', 'workers', 'metrics', 'logs'] },
  { name: 'connections', areas: ['remote', 'streaming', 'mqtt', 'instances'] },
  { name: 'full_control', areas: ['plugins_install', 'workers_pair', 'backup_restore', 'config', 'terminal'] },
] as const satisfies { name: string; areas: AccessArea[] }[];

export function areaLevel(rights: AccessRights, area: AccessArea): AreaLevel {
  return rights[area] ?? 'none';
}

export function areaLevels(area: AccessArea): AreaLevel[] {
  return ['none', ...ACCESS_AREAS[area].levels];
}

export function withLevel(rights: AccessRights, area: AccessArea, level: AreaLevel): AccessRights {
  const next: Partial<Record<AccessArea, AreaLevel>> = { ...rights };
  if (level === 'none') delete next[area];
  else next[area] = level;

  if (level !== 'none') addRequired(next, area);
  removeDependent(next, area);
  return next as AccessRights;
}

export function rightsOfGrant({ overrides }: Pick<AccessGrant, 'overrides'>, role: AccessRights): AccessRights {
  return Object.fromEntries(Object.entries({ ...role, ...overrides }).filter(([, level]) => level !== 'none'));
}

export function overridesOf(role: AccessRights, rights: AccessRights): AccessOverrides {
  const changed = AREAS.filter(([area]) => areaLevel(role, area) !== areaLevel(rights, area));
  return Object.fromEntries(changed.map(([area]) => [area, areaLevel(rights, area)]));
}

export function roleName({ id, name, builtin }: Pick<RoleView, 'id' | 'name' | 'builtin'>): string {
  return builtin ? i18n.global.t(`access.role.${id as 'user'}`) : name;
}

export function rightName(right: AccessRight): string {
  return i18n.global.t(`access.area.${right.split(':')[0] as AccessArea}`);
}

export function readRoleFile(text: string): Pick<RoleView, 'name' | 'rights'> {
  const { name, rights } = JSON.parse(text) as { name?: unknown; rights?: Partial<Record<AccessArea, AreaLevel>> };
  if (typeof name !== 'string' || typeof rights !== 'object') throw new Error('Not a role file');

  // another version may know other areas
  const known = AREAS.filter(([area, { levels }]) => levels.some((level) => level === rights[area]));
  return { name: name.trim().slice(0, ROLE_NAME_LENGTH), rights: Object.fromEntries(known.map(([area]) => [area, rights[area]])) };
}

// nobody gives away more than they have themselves
export function mayGrant(area: AccessArea, level: AreaLevel): boolean {
  return level === 'none' || can(`${area}:${level}` as AccessRight);
}

function addRequired(rights: Partial<Record<AccessArea, AreaLevel>>, area: AccessArea): void {
  const { requires } = ACCESS_AREAS[area];
  if (!requires) return;

  const [needed, level] = requires.split(':') as [AccessArea, AreaLevel];
  if (!reaches(rights[needed], level)) rights[needed] = level;
  addRequired(rights, needed);
}

function removeDependent(rights: Partial<Record<AccessArea, AreaLevel>>, area: AccessArea): void {
  for (const [other, { requires }] of AREAS) {
    if (!rights[other] || !requires) continue;
    const [needed, level] = requires.split(':') as [AccessArea, AreaLevel];
    if (needed !== area || reaches(rights[area], level)) continue;
    delete rights[other];
    removeDependent(rights, other);
  }
}

function reaches(level: AreaLevel | undefined, needed: AreaLevel): boolean {
  return LEVELS.indexOf(level ?? 'none') >= LEVELS.indexOf(needed);
}
