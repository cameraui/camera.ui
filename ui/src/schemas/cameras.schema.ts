import {
  createCameraBaseSchema as _createCameraBaseSchema,
  createCameraSchema as _createCameraSchema,
  alertZoneSchema,
  allowedSourceProtocols,
  detectionLineSchema,
  inputRoleSchema,
  motionZoneSchema,
  objectZoneSchema,
  patchCameraSchema,
  privacyZoneSchema,
  refineSources,
  streamingSourceRole,
  validationError,
} from '@shared/types';
import * as zod from 'zod';

import type { patchStorageSchema, previewCameraSchema } from '@shared/types';

const protocolRegex = new RegExp(`^(${allowedSourceProtocols.join('|')})`);

export const inputSourceUrlSchema = zod.string().trim().min(1).regex(protocolRegex, validationError('source_url'));

export const inputSchema = zod
  .object({
    name: zod.string().trim().min(1),
    urls: inputSourceUrlSchema.array(),
    role: inputRoleSchema,
    useForSnapshot: zod.boolean().default(false),
    hotMode: zod.boolean().default(true),
    preload: zod.boolean().default(true),
    muted: zod.boolean().default(false),
    backchannelDisabled: zod.boolean().default(false),
    disabled: zod.boolean().optional(),
    timeout: zod.number().int().min(5).max(120).nullish(),
    handshakeTimeout: zod.number().int().min(1).max(60).nullish(),
    childSourceId: zod.string().trim().nullish(),
    childCameraId: zod.string().trim().nullish(),
    childCameraRole: streamingSourceRole.nullish(),
  })
  .strict()
  .transform((source) => (source.role === 'snapshot' ? { ...source, useForSnapshot: false, hotMode: false, preload: false } : source));

export const createCameraSchema = zod
  .object({
    ..._createCameraBaseSchema.shape,
    sources: inputSchema.array().superRefine(refineSources),
  })
  .strict();

export const cameraCreateSchema = createCameraSchema;
export const cameraPatchSchema = patchCameraSchema;
export const cameraCreatePatchMotionZones = motionZoneSchema;
export const cameraCreatePatchObjectZones = objectZoneSchema;
export const cameraCreatePatchPrivacyZones = privacyZoneSchema;
export const cameraCreatePatchAlertZones = alertZoneSchema;
export const cameraCreatePatchLines = detectionLineSchema;

export type CreateCameraInput = zod.output<typeof _createCameraSchema>;
export type PreviewCameraInput = zod.output<typeof previewCameraSchema>;
export type PatchCameraInput = zod.output<typeof patchCameraSchema>;
export type PatchExtensionsInput = zod.output<typeof patchStorageSchema>;
export type CreatePatchCameraObjectZone = zod.output<typeof objectZoneSchema>;
export type CreatePatchCameraAlertZone = zod.output<typeof alertZoneSchema>;
export type CreatePatchCameraLine = zod.output<typeof detectionLineSchema>;
