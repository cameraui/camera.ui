import * as zod from 'zod';

const instanceUrlSchema = zod
  .url({ protocol: /^https?$/ })
  .trim()
  .max(2048);

export const createInstanceSchema = zod.object({
  name: zod.string().trim().min(1).max(100),
  url: instanceUrlSchema,
  credentials: zod.object({
    username: zod.string().trim().min(1).max(1000),
    password: zod.string().min(1).max(1000),
  }),
  certificateFingerprint: zod.string().max(100).optional(),
});

export const updateInstanceSchema = zod.object({
  name: zod.string().trim().min(1).max(100).optional(),
  url: instanceUrlSchema.optional(),
  credentials: zod
    .object({
      username: zod.string().trim().min(1).max(1000),
      password: zod.string().min(1).max(1000),
    })
    .nullable()
    .optional(),
  certificateFingerprint: zod.string().max(100).optional(),
});

export const instanceParamsSchema = zod.object({
  id: zod.string().min(1),
});

export const instanceLoginSchema = zod
  .object({
    code: zod.string().trim().min(1).optional(),
  })
  .optional();

export const bulkDeleteInstancesSchema = zod.object({
  ids: zod.array(zod.string().min(1)).min(1).max(1000),
});

export type BulkDeleteInstancesInput = zod.output<typeof bulkDeleteInstancesSchema>;
export type CreateInstanceInput = zod.output<typeof createInstanceSchema>;
export type UpdateInstanceInput = zod.output<typeof updateInstanceSchema>;
export type InstanceParamsInput = zod.output<typeof instanceParamsSchema>;
export type InstanceLoginInput = zod.output<typeof instanceLoginSchema>;
