import { UnitSystem } from '@camera.ui/sdk';
import * as zod from 'zod';

import { LANGUAGES } from './users.schema.js';

export const updateServerSchema = zod
  .object({
    version: zod.string().trim().optional().default('latest'),
    confirmWorkers: zod.boolean().optional(),
  })
  .strict();

export const patchServerSchema = zod
  .object({
    serverAddresses: zod.union([zod.ipv4().trim(), zod.ipv6().trim()]).array().default([]),
    localUrl: zod
      .union([zod.literal(''), zod.url({ protocol: /^https?$/ })])
      .default('')
      .transform((value) => value.replace(/\/+$/, '')),
  })
  .strict();

export const serverLanguageSchema = zod
  .object({
    language: zod.enum(LANGUAGES),
  })
  .strict();

export const serverUnitSystemSchema = zod
  .object({
    unitSystem: zod.enum(UnitSystem),
  })
  .strict();

export const serverLocationSchema = zod
  .object({
    location: zod
      .object({ latitude: zod.number().min(-90).max(90), longitude: zod.number().min(-180).max(180) })
      .strict()
      .nullable(),
  })
  .strict();

export const serverChangelogQuerySchema = zod
  .object({
    version: zod.string().trim(),
  })
  .strict();

export const diagnosticsQuerySchema = zod
  .object({
    language: zod.enum(LANGUAGES).optional().default('en'),
  })
  .strict();

export type DiagnosticsQueryInput = zod.output<typeof diagnosticsQuerySchema>;
export type PatchServerInput = zod.output<typeof patchServerSchema>;
export type UpdateServerInput = zod.output<typeof updateServerSchema>;
export type ServerLanguageInput = zod.output<typeof serverLanguageSchema>;
export type ServerUnitSystemInput = zod.output<typeof serverUnitSystemSchema>;
export type ServerLocationInput = zod.output<typeof serverLocationSchema>;
export type ServerChangelogQueryInput = zod.output<typeof serverChangelogQuerySchema>;
