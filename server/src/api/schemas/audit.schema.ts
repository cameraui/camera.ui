import * as zod from 'zod';

import { ACCESS_AREA_NAMES } from '../../access/catalog.js';
import { AUDIT_RETENTION_DAYS } from '../../audit/log.js';

export const ACCOUNT_AREA = 'account';

export const auditQuerySchema = zod.object({
  user: zod.string().optional(),
  camera: zod.string().optional(),
  area: zod.enum([ACCOUNT_AREA, ...ACCESS_AREA_NAMES]).optional(),
  result: zod.enum(['done', 'refused', 'failed']).optional(),
  search: zod.string().trim().toLowerCase().max(200).optional(),
  from: zod.coerce.number().int().min(0).optional(),
  to: zod.coerce.number().int().min(0).optional(),
  cursor: zod
    .string()
    .regex(/^\d+-\d+$/)
    .optional(),
  limit: zod.coerce.number().int().min(1).max(500).default(100),
});

export const patchAuditSettingsSchema = zod
  .object({
    retentionDays: zod.number().int().min(AUDIT_RETENTION_DAYS.min).max(AUDIT_RETENTION_DAYS.max),
  })
  .strict();

export type AuditQuery = zod.output<typeof auditQuerySchema>;
export type PatchAuditSettingsInput = zod.output<typeof patchAuditSettingsSchema>;
