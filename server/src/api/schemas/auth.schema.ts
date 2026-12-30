import * as zod from 'zod';

import { scopedRightsSchema } from './access.schema.js';

export const verify2FASchema = zod
  .object({
    tempToken: zod.string().trim().min(1),
    code: zod.string().trim().min(1),
  })
  .strict();

export const setup2FASchema = zod
  .object({
    currentPassword: zod.string().optional(),
  })
  .strict();

export const enable2FASchema = zod
  .object({
    code: zod.string().trim().length(6),
  })
  .strict();

export const disable2FASchema = zod
  .object({
    code: zod.string().trim().min(1),
    currentPassword: zod.string().optional(),
  })
  .strict();

export const regenerateBackupCodesSchema = zod
  .object({
    code: zod.string().trim().min(1),
    currentPassword: zod.string().optional(),
  })
  .strict();

export const oauthTokenSchema = zod.object({
  grant_type: zod.string().optional(),
  username: zod.string().trim().min(1),
  password: zod.string().min(1),
  scope: zod.string().optional(),
  client_id: zod.string().optional(),
  client_secret: zod.string().optional(),
});

export const refreshTokenSchema = zod.object({
  refresh_token: zod.string().min(1),
});

export const previewSchema = zod.object({ username: zod.string().trim().min(1) }).strict();

export const sessionParamsSchema = zod.object({
  id: zod.string(),
});

export const createApiTokenSchema = zod
  .object({
    name: zod.string().trim().min(1).max(64),
    limit: scopedRightsSchema.optional(),
  })
  .strict();

export const pushTokenSchema = zod
  .object({
    current: zod.string().max(200).optional(),
  })
  .strict();

export const apiTokenParamsSchema = zod.object({
  id: zod.string(),
});

export type RefreshTokenInput = zod.output<typeof refreshTokenSchema>;
export type CreateApiTokenInput = zod.output<typeof createApiTokenSchema>;
export type PushTokenInput = zod.output<typeof pushTokenSchema>;
export type ApiTokenParamsInput = zod.output<typeof apiTokenParamsSchema>;
export type Verify2FAInput = zod.output<typeof verify2FASchema>;
export type Setup2FAInput = zod.output<typeof setup2FASchema>;
export type Enable2FAInput = zod.output<typeof enable2FASchema>;
export type Disable2FAInput = zod.output<typeof disable2FASchema>;
export type RegenerateBackupCodesInput = zod.output<typeof regenerateBackupCodesSchema>;
export type OAuthTokenInput = zod.output<typeof oauthTokenSchema>;
export type SessionParamsInput = zod.output<typeof sessionParamsSchema>;
