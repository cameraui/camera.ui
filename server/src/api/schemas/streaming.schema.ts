import * as zod from 'zod';

import { validationError } from './validation.js';

export const listenPortSchema = zod.number().int().min(1).max(65535);

export const urlLoginSchema = zod
  .string()
  .trim()
  .min(1)
  .max(64)
  // apps put the login into the URL unencoded
  .regex(/^[A-Za-z0-9._~-]+$/, validationError('rtsp_login'));

const optionalUrlLoginSchema = urlLoginSchema.or(zod.literal(''));

export const streamingSettingsSchema = zod
  .object({
    rtsp: zod
      .object({
        port: listenPortSchema,
        username: urlLoginSchema,
        password: urlLoginSchema,
        defaultQuery: zod.string().trim().min(1),
      })
      .partial()
      .strict(),
    onvif: zod.object({ enabled: zod.boolean(), port: listenPortSchema }).partial().strict(),
    webrtc: zod
      .object({
        port: listenPortSchema,
        candidates: zod
          .string()
          .trim()
          .regex(/^\S+:\d+$/, validationError('host_port'))
          .array(),
      })
      .partial()
      .strict(),
    rtmp: zod.object({ enabled: zod.boolean(), port: listenPortSchema }).partial().strict(),
    api: zod.object({ network: zod.boolean(), username: optionalUrlLoginSchema, password: optionalUrlLoginSchema }).partial().strict(),
    srtpPort: listenPortSchema,
  })
  .partial()
  .strict();

export type StreamingSettingsInput = zod.output<typeof streamingSettingsSchema>;
