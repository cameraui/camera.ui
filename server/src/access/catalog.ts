import { ACCESS_AREAS } from '@camera.ui/sdk/internal';

import type { AccessRight } from '@camera.ui/sdk';
import type { AccessArea, AccessLevel } from '@camera.ui/sdk/internal';

export const ACCESS_AREA_NAMES = Object.keys(ACCESS_AREAS) as AccessArea[];
export const CAMERA_LOG_RIGHTS: AccessRight[] = ['logs:read', 'settings:write'];

export function rightsOf(area: AccessArea, level: AccessLevel): AccessRight[] {
  const { levels } = ACCESS_AREAS[area];
  if (!levels.includes(level)) return [];
  const granted: AccessLevel[] = level === 'write' ? levels : ['read'];
  return granted.map((entry) => `${area}:${entry}` as AccessRight);
}
