import * as zod from 'zod';

import { accessRightsSchema } from './access.schema.js';

export const createRoleSchema = zod
  .object({
    name: zod.string().trim().min(1).max(64),
    rights: accessRightsSchema,
  })
  .strict();

export const patchRoleSchema = createRoleSchema.partial();

export const roleParamsSchema = zod.object({
  roleid: zod.string().trim().min(1),
});

export type CreateRoleInput = zod.output<typeof createRoleSchema>;
export type PatchRoleInput = zod.output<typeof patchRoleSchema>;
