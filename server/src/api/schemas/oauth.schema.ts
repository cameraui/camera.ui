import * as zod from 'zod';

export const oauthRegisterSchema = zod.looseObject({
  redirect_uris: zod.array(zod.string().max(2000)).min(1).max(10),
  client_name: zod.string().optional(),
  token_endpoint_auth_method: zod.string().max(50).optional(),
  grant_types: zod.array(zod.string().max(50)).max(10).optional(),
  response_types: zod.array(zod.string().max(50)).max(10).optional(),
});

export const oauthAuthorizeQuerySchema = zod.object({
  response_type: zod.string().max(50).optional(),
  client_id: zod.string().max(100).optional(),
  redirect_uri: zod.string().max(2000).optional(),
  state: zod.string().max(500).optional(),
  scope: zod.string().max(500).optional(),
  code_challenge: zod.string().max(200).optional(),
  code_challenge_method: zod.string().max(20).optional(),
  resource: zod.string().max(2000).optional(),
});

export const oauthRequestParamsSchema = zod.object({
  id: zod.string().min(1).max(100),
});

export const oauthAnswerSchema = zod.object({
  approve: zod.boolean(),
});

export const oauthAppParamsSchema = zod.object({
  id: zod.uuid(),
});

export type OAuthRegisterInput = zod.output<typeof oauthRegisterSchema>;
export type OAuthAuthorizeInput = zod.output<typeof oauthAuthorizeQuerySchema>;
export type OAuthRequestParamsInput = zod.output<typeof oauthRequestParamsSchema>;
export type OAuthAnswerInput = zod.output<typeof oauthAnswerSchema>;
export type OAuthAppParamsInput = zod.output<typeof oauthAppParamsSchema>;
