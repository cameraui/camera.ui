import { ACCESS_AREAS } from '@camera.ui/sdk/internal';
import * as zod from 'zod';

import type { AccessArea, AccessAreaInfo, AccessRights } from '@camera.ui/sdk/internal';
import type { AccessOverrides } from '../../access/grants.js';

const areas = Object.entries(ACCESS_AREAS) as [AccessArea, AccessAreaInfo][];

function byArea<T>(schemaFor: (levels: readonly string[]) => zod.ZodType): zod.ZodType<T> {
  return zod.object(Object.fromEntries(areas.map(([area, { levels }]) => [area, schemaFor(levels).optional()]))) as unknown as zod.ZodType<T>;
}

export const accessRightsSchema = byArea<AccessRights>((levels) => zod.enum(levels));

export const accessScopeSchema = zod.union([zod.literal('all'), zod.object({ rooms: zod.string().array(), cameras: zod.string().array() })]);

export const scopedRightsSchema = zod.object({ rights: accessRightsSchema, scope: accessScopeSchema });

export const accessGrantSchema = zod.object({
  roleId: zod.string(),
  scope: accessScopeSchema,
  overrides: byArea<AccessOverrides>((levels) => zod.enum(['none', ...levels])).default({}),
});

export const MAX_GRANTS = 50;
