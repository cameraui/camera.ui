import * as zod from 'zod';

import { validationError } from './validation.js';

const TOPIC_PREFIX_REGEX = /^[\w-]+(\/[\w-]+)*$/;

export const patchMqttSchema = zod
  .object({
    enabled: zod.boolean().optional(),
    mode: zod.enum(['external', 'embedded']).optional(),
    broker: zod
      .object({
        port: zod.number().int().min(1).max(65535).optional(),
        username: zod.string().trim().max(200).nullable().optional(),
        password: zod.string().max(500).nullable().optional(),
        plaintext: zod.enum(['network', 'local']).optional(),
        tls: zod
          .object({
            enabled: zod.boolean().optional(),
            port: zod.number().int().min(1).max(65535).optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    host: zod.string().trim().min(1).max(253).nullable().optional(),
    port: zod.number().int().min(1).max(65535).optional(),
    protocol: zod.enum(['mqtt', 'mqtts']).optional(),
    username: zod.string().trim().max(200).nullable().optional(),
    password: zod.string().max(500).nullable().optional(),
    clientId: zod.string().trim().min(1).max(128).optional(),
    topicPrefix: zod.string().trim().min(1).max(128).regex(TOPIC_PREFIX_REGEX, validationError('topic_prefix')).optional(),
    tls: zod
      .object({
        rejectUnauthorized: zod.boolean().optional(),
        ca: zod.string().trim().nullable().optional(),
        cert: zod.string().trim().nullable().optional(),
        key: zod.string().trim().nullable().optional(),
      })
      .strict()
      .optional(),
    haDiscovery: zod
      .object({
        enabled: zod.boolean().optional(),
        prefix: zod.string().trim().min(1).max(128).regex(TOPIC_PREFIX_REGEX, validationError('topic_prefix')).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const testMqttSchema = patchMqttSchema;

export type PatchMqttInput = zod.output<typeof patchMqttSchema>;
export type TestMqttInput = zod.output<typeof testMqttSchema>;
