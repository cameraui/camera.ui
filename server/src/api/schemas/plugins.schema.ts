import * as zod from 'zod';

import { PLUGIN_IDENTIFIER_PATTERN } from '../../plugins/types.js';
import { resolvePluginName } from '../utils/plugin.js';
import { paginationQuerySchema } from './common.schema.js';

export const ACCEPTED_OBJECT_IMAGE_TYPES = ['image/jpeg', 'image/png'];

export const ACCEPTED_MOTION_VIDEO_TYPES = ['video/mp4', 'video/quicktime'];
export const MAX_MOTION_FILE_SIZE = 1024 * 1024 * 10;

export const ACCEPTED_AUDIO_TYPES = ['audio/mpeg', 'audio/wav', 'audio/ogg'];
export const MAX_AUDIO_FILE_SIZE = 1024 * 1024 * 2;

function isPluginName(params: { scope?: string; pluginname: string }): boolean {
  return PLUGIN_IDENTIFIER_PATTERN.test(resolvePluginName(params));
}

const pluginVersionSchema = zod
  .string()
  .trim()
  .refine(
    (version) => /^[a-z][\w-]*$/i.test(version) || /^v?\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/i.test(version),
    'Not a valid plugin version (expected a dist-tag or exact semver)',
  );

export const installPluginSchema = zod
  .object({
    pluginname: zod
      .string()
      .trim()
      .refine((pluginname) => PLUGIN_IDENTIFIER_PATTERN.test(pluginname), 'Not a valid plugin name'),
    pluginversion: pluginVersionSchema.optional().default('latest'),
    reinstall: zod.boolean().optional(),
  })
  .strict();

export const actionPluginSchema = zod
  .object({
    actionId: zod.string(),
    payload: zod.any(),
  })
  .strict();

export const patchPluginConfigJsonSchema = zod.record(zod.any(), zod.any());

export const pluginParamsSchema = zod
  .object({
    pluginname: zod.string(),
  })
  .refine(isPluginName, 'Not a valid plugin name');

export const pluginScopedParamsSchema = zod
  .object({
    scope: zod.string(),
    pluginname: zod.string(),
  })
  .refine(isPluginName, 'Not a valid plugin name');

export const searchQuerySchema = paginationQuerySchema.extend({
  pluginname: zod.string().trim().optional(),
  refresh: zod.coerce.boolean().optional(),
});

export const removeStorageQuerySchema = zod.object({
  removeStorage: zod.coerce.boolean().optional(),
});

export const pluginVersionQuerySchema = zod.object({
  pluginversion: pluginVersionSchema.optional(),
});

export const bulkPluginNamesSchema = zod.object({
  pluginNames: zod.array(zod.string().trim().min(1)).min(1).max(1000),
});

export const bulkInstallPluginsSchema = zod.object({
  plugins: zod.array(installPluginSchema).min(1).max(1000),
});

export const setupPluginNamesSchema = zod
  .array(
    zod
      .string()
      .trim()
      .refine((pluginname) => PLUGIN_IDENTIFIER_PATTERN.test(pluginname), 'Not a valid plugin name'),
  )
  .min(1)
  .max(50);

export const setupPluginsSchema = zod.object({ pluginNames: setupPluginNamesSchema });

export type BulkPluginNamesInput = zod.output<typeof bulkPluginNamesSchema>;
export type BulkInstallPluginsInput = zod.output<typeof bulkInstallPluginsSchema>;
export type InstallPluginInput = zod.output<typeof installPluginSchema>;
export type ActionPluginInput = zod.output<typeof actionPluginSchema>;
export type PatchPluginConfigJsonInput = zod.output<typeof patchPluginConfigJsonSchema>;
export type PluginParamsInput = zod.output<typeof pluginParamsSchema>;
export type PluginScopedParamsInput = zod.output<typeof pluginScopedParamsSchema>;
export type SearchQueryInput = zod.output<typeof searchQuerySchema>;
export type RemoveStorageQueryInput = zod.output<typeof removeStorageQuerySchema>;
export type PluginVersionQueryInput = zod.output<typeof pluginVersionQuerySchema>;
