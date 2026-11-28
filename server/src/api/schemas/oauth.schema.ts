import * as zod from 'zod';

export const oauthRegisterSchema = zod.looseObject({
  redirect_uris: zod.array(zod.string().max(2000)).min(1).max(10),
  client_name: zod.string().optional(),
  token_endpoint_auth_method: zod.string().optional(),
  grant_types: zod.array(zod.string()).optional(),
  response_types: zod.array(zod.string()).optional(),
});

export const oauthAuthorizeQuerySchema = zod.object({
  response_type: zod.string().optional(),
  client_id: zod.string().optional(),
  redirect_uri: zod.string().optional(),
  state: zod.string().optional(),
  scope: zod.string().optional(),
  code_challenge: zod.string().optional(),
  code_challenge_method: zod.string().optional(),
  resource: zod.string().optional(),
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
