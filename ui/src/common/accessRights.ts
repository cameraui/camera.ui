import { ACCESS_AREAS } from '@camera.ui/sdk/internal';

import { i18n } from '@/i18n/index.js';

import type { AccessRight } from '@camera.ui/sdk';
import type { AccessArea, AccessAreaInfo, AccessRights } from '@camera.ui/sdk/internal';
import type { AccessGrant, AccessOverrides, RoleView } from '@shared/types';

export type AreaLevel = 'none' | 'read' | 'write';

const LEVELS: AreaLevel[] = ['none', 'read', 'write'];
const AREAS = Object.entries(ACCESS_AREAS) as [AccessArea, AccessAreaInfo][];

export const ACCESS_GROUPS = (['camera', 'server'] as const).map((scope) => ({
  scope,
  areas: AREAS.filter(([, info]) => info.scope === scope).map(([area]) => area),
}));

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
  else removeDependent(next, area);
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

// nobody gives away more than they have themselves
export function mayGrant(area: AccessArea, level: AreaLevel): boolean {
  return level === 'none' || can(`${area}:${level}` as AccessRight);
}

function addRequired(rights: Partial<Record<AccessArea, AreaLevel>>, area: AccessArea): void {
  const { requires } = ACCESS_AREAS[area];
  if (!requires) return;

  const [needed, level] = requires.split(':') as [AccessArea, AreaLevel];
  if (LEVELS.indexOf(rights[needed] ?? 'none') < LEVELS.indexOf(level)) rights[needed] = level;
  addRequired(rights, needed);
}

function removeDependent(rights: Partial<Record<AccessArea, AreaLevel>>, area: AccessArea): void {
  for (const [other, { requires }] of AREAS) {
    if (!rights[other] || requires?.split(':')[0] !== area) continue;
    delete rights[other];
    removeDependent(rights, other);
  }
}
