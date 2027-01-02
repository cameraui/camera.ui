import { randomBytes, randomUUID } from 'node:crypto';
import * as zod from 'zod';

import { defaultGrants } from '../../access/grants.js';
import { AUDIT_RETENTION_DAYS } from '../../audit/log.js';
import { accessGrantSchema } from '../schemas/access.schema.js';
import { assistantModelPriceSchema, assistantProviderSchema } from '../schemas/assistant.schema.js';
import { activityModeSchema, pointsSchema } from '../schemas/cameras.schema.js';
import {
  LANGUAGES,
  assistantLimitSchema,
  camviewCardFitSchema,
  camviewViewSizeSchema,
  camviewViewTypeSchema,
  homeProfileSchema,
  sensorShortcutTypeSchema,
  userLanguageSchema,
  userPreferencesCamviewViewsLayoutCameras,
  userPreferencesCameraRecordingsFilter,
  userPreferencesRecordingsFilters,
  userPreferencesTimeline,
} from '../schemas/users.schema.js';

const dbRolesSchema = zod.enum(['master', 'admin', 'user']);

const dbCamviewLayoutSchema = zod.object({
  _id: zod.string(),
  name: zod.string(),
  viewSize: camviewViewSizeSchema,
  cameras: userPreferencesCamviewViewsLayoutCameras.array().default([]),
  type: camviewViewTypeSchema,
  cardFit: camviewCardFitSchema.optional(),
  activityMode: activityModeSchema.nullable().optional(),
});

const dbCameraShortcutSchema = zod.object({
  _id: zod.string(),
  type: zod.literal('camera'),
  cameraId: zod.string(),
  points: pointsSchema,
});

const dbSensorShortcutSchema = zod.object({
  _id: zod.string(),
  type: zod.literal('sensor'),
  sensorId: zod.string(),
  sensorType: sensorShortcutTypeSchema,
  points: pointsSchema,
});

const dbShortcutSchema = zod.discriminatedUnion('type', [dbCameraShortcutSchema, dbSensorShortcutSchema]);

export const dbUserSchema = zod.object({
  _id: zod.string(),
  avatar: zod.string().optional(),
  username: zod.string(),
  password: zod.string(),
  role: dbRolesSchema,
  access: accessGrantSchema.array().default(defaultGrants),
  firstLogin: zod.boolean().default(false),
  shared: zod.boolean().optional(),
  assistantLimit: assistantLimitSchema.nullable().optional(),
  preferences: zod
    .object({
      language: userLanguageSchema.default('auto'),
      camview: zod.object({ views: dbCamviewLayoutSchema.array().default([]) }).default({ views: [] }),
      cameras: zod
        .record(
          zod.string(),
          zod.object({
            shortcuts: dbShortcutSchema.array().default([]),
            hiddenEventTypes: zod.string().array().optional(),
            shownEventTypes: zod.string().array().optional(),
          }),
        )
        .default({}),
      discovery: zod
        .object({
          hiddenDevices: zod.object({ id: zod.string(), name: zod.string(), model: zod.string().optional() }).array().default([]),
          hiddenSensors: zod.object({ pluginName: zod.string(), id: zod.string() }).array().default([]),
        })
        .optional(),
      recordings: zod
        .object({
          ungrouped: zod.boolean().optional(),
          filters: userPreferencesRecordingsFilters.optional(),
          cameras: zod.record(zod.string(), userPreferencesCameraRecordingsFilter).optional(),
        })
        .optional(),
      home: zod.object({ hiddenCameras: zod.string().array().default([]), profiles: homeProfileSchema.array().optional() }).optional(),
      timeline: userPreferencesTimeline.optional(),
    })
    .default({ language: 'auto', camview: { views: [] }, cameras: {} }),
  twoFactor: zod
    .object({
      enabled: zod.boolean(),
      secret: zod.string().optional(),
      backupCodes: zod.string().array().optional(),
      verifiedAt: zod.any().optional(),
    })
    .optional(),
});

export const dbInstanceSchema = zod.object({
  id: zod.string(),
  name: zod.string(),
  url: zod.string(),
  remoteHomeId: zod.string().optional(),
  certificateFingerprint: zod.string().optional(),
  credentials: zod
    .object({
      username: zod.string(),
      encryptedPassword: zod.string(),
      iv: zod.string(),
    })
    .optional(),
  tokenCache: zod
    .object({
      accessToken: zod.string(),
      refreshToken: zod.string(),
      cachedAt: zod.number(),
      user: zod
        .object({
          _id: zod.string(),
          username: zod.string(),
          role: dbRolesSchema,
          avatar: zod.string().optional(),
        })
        .optional(),
    })
    .optional(),
  favorite: zod.boolean().optional(),
  addedAt: zod.number(),
  addedBy: zod.string(),
  pending2fa: zod.number().optional(),
});

export const dbSettingsSchema = zod.object({
  version: zod.string(),
  instanceId: zod.string().default(() => randomUUID()),
  knownWorkers: zod.object({ agentId: zod.string(), name: zod.string(), lastSeen: zod.number() }).array().optional(),
  workerCredentials: zod.object({ agentId: zod.string(), name: zod.string(), user: zod.string(), secret: zod.string(), createdAt: zod.number() }).array().optional(),
  workerPairings: zod.object({ code: zod.string(), expiresAt: zod.number() }).array().optional(),
  training: zod
    .object({
      enabled: zod.boolean().default(true),
      secondLook: zod.boolean().default(true),
      perCameraLimit: zod.number().min(1).max(5000).default(200),
      minIntervalSeconds: zod.number().min(0).max(3600).default(10),
      retentionDays: zod.number().min(1).max(365).default(14),
    })
    .optional(),
  backupScheduler: zod
    .object({
      enabled: zod.boolean().default(false),
      interval: zod.enum(['daily', 'weekly', 'monthly']).default('daily'),
      time: zod.string().default('03:00'),
      weekday: zod.number().default(0),
      dayOfMonth: zod.number().default(1),
      retention: zod.number().default(5),
      destinationPath: zod.string().default(''),
      lastRun: zod
        .object({
          timestamp: zod.number(),
          status: zod.enum(['success', 'error']),
          message: zod.string().optional(),
          filename: zod.string().optional(),
          durationMs: zod.number().optional(),
        })
        .optional(),
    })
    .optional(),
  audit: zod.object({ retentionDays: zod.number().min(AUDIT_RETENTION_DAYS.min).max(AUDIT_RETENTION_DAYS.max) }).optional(),
  backupKeyConfirmedAt: zod.number().optional(),
  lastBackupAt: zod.number().optional(),
  language: zod.enum(LANGUAGES).default('en'),
});

export const dbServerSchema = zod.object({
  serverAddresses: zod.string().array().default([]),
  localUrl: zod.string().default(''),
});

export const dbRemoteSchema = zod.object({
  enabled: zod.boolean().default(false),
  directEnabled: zod.boolean().default(false),
  relay: zod.boolean().default(false),
  directMode: zod.enum(['cloudflare', 'customDomain']).default('cloudflare'),
  customDomain: zod.object({ url: zod.string().nullable().default(null) }).default({ url: null }),
  cloudflare: zod
    .object({
      mode: zod.enum(['quick', 'token', 'managed']).default('quick'),
      hostname: zod.string().nullable().default(null),
      token: zod.string().nullable().default(null),
      tunnelId: zod.string().nullable().default(null),
    })
    .default({ mode: 'quick', hostname: null, token: null, tunnelId: null }),
});

export const dbRoomCatalogSchema = zod.object({
  version: zod.number().default(0),
  updatedAt: zod.number().default(0),
  levels: zod
    .object({ id: zod.string(), name: zod.string(), order: zod.number().default(0) })
    .array()
    .default([]),
  rooms: zod
    .object({
      id: zod.string(),
      name: zod.string(),
      levelId: zod.string().nullable().default(null),
      outdoor: zod.boolean().default(false),
      publicSpace: zod.boolean().default(false),
      note: zod.string().default(''),
    })
    .array()
    .default([]),
});

export const dbFloorPlanSchema = zod.object({
  version: zod.number().default(0),
  updatedAt: zod.number().default(0),
  north: zod.number().nullable().default(null),
  rooms: zod
    .object({
      id: zod.string(),
      roomId: zod.string(),
      x: zod.number(),
      y: zod.number(),
      width: zod.number(),
      height: zod.number(),
    })
    .array()
    .default([]),
  connections: zod
    .object({
      id: zod.string(),
      fromRoomId: zod.string(),
      toRoomId: zod.string(),
      fromShapeId: zod.string().nullable().default(null),
      toShapeId: zod.string().nullable().default(null),
      offset: zod.number().nullable().default(null),
      width: zod.number().default(90),
      note: zod.string().default(''),
      type: zod.enum(['door', 'opening', 'stairs']).default('door'),
    })
    .array()
    .default([]),
  cameras: zod
    .object({
      cameraId: zod.string(),
      roomId: zod.string(),
      note: zod.string().default(''),
      x: zod.number(),
      y: zod.number(),
      rotation: zod.number(),
      fov: zod.number(),
      range: zod.number(),
    })
    .array()
    .default([]),
  sensors: zod
    .object({
      sensorId: zod.string(),
      sensorType: zod.string(),
      roomId: zod.string(),
      connectionId: zod.string().nullable().default(null),
      note: zod.string().default(''),
      x: zod.number(),
      y: zod.number(),
    })
    .array()
    .default([]),
});

export const dbMqttSchema = zod.object({
  enabled: zod.boolean().default(false),
  mode: zod.enum(['external', 'embedded']).default('external'),
  broker: zod
    .object({
      port: zod.number().default(1883),
      username: zod.string().nullable().default('cameraui'),
      password: zod
        .string()
        .nullable()
        .default(() => randomBytes(16).toString('hex')),
      plaintext: zod.enum(['network', 'local']).default('network'),
      tls: zod
        .object({
          enabled: zod.boolean().default(false),
          port: zod.number().default(8883),
        })
        .default({ enabled: false, port: 8883 }),
    })
    .default(() => ({
      port: 1883,
      username: 'cameraui',
      password: randomBytes(16).toString('hex'),
      plaintext: 'network' as const,
      tls: { enabled: false, port: 8883 },
    })),
  host: zod.string().nullable().default(null),
  port: zod.number().default(1883),
  protocol: zod.enum(['mqtt', 'mqtts']).default('mqtt'),
  username: zod.string().nullable().default(null),
  password: zod.string().nullable().default(null),
  clientId: zod.string().default('cameraui'),
  topicPrefix: zod.string().default('cameraui'),
  tls: zod
    .object({
      rejectUnauthorized: zod.boolean().default(true),
      ca: zod.string().nullable().default(null),
      cert: zod.string().nullable().default(null),
      key: zod.string().nullable().default(null),
    })
    .default({ rejectUnauthorized: true, ca: null, cert: null, key: null }),
  haDiscovery: zod
    .object({
      enabled: zod.boolean().default(false),
      prefix: zod.string().default('homeassistant'),
    })
    .default({ enabled: false, prefix: 'homeassistant' }),
});

export const dbCloudSchema = zod.object({
  name: zod.string().optional(),
  oauth: zod
    .object({
      access_token: zod.string(),
      refresh_token: zod.string(),
      expires_at: zod.number(),
      scopes: zod.string().array(),
      grant_id: zod.string(),
      server_id: zod.string(),
      needs_reauth: zod.boolean().optional(),
    })
    .optional(),
  pending_pair: zod
    .object({
      device_code: zod.string(),
      user_code: zod.string(),
      interval: zod.number(),
      expires_at: zod.number(),
    })
    .optional(),
  push: zod.record(zod.string(), zod.unknown()).optional(),
  registrationId: zod.string().optional(),
});

export const dbInstancesConfigSchema = zod.object({
  homeId: zod.string(),
});

export const dbAssistantSchema = zod.object({
  enabled: zod.boolean().default(false),
  models: zod
    .array(
      zod.object({
        _id: zod.string(),
        name: zod.string().default(''),
        provider: assistantProviderSchema.catch('ollama').default('ollama'),
        baseURL: zod.string().nullable().default(null),
        apiKey: zod.object({ encrypted: zod.string(), iv: zod.string() }).nullable().default(null),
        model: zod.string().default(''),
        sendImages: zod.boolean().default(false),
        userAccess: zod.boolean().default(true),
        enabled: zod.boolean().default(true),
        contextTokens: zod.number().int().min(1_000).max(400_000).nullable().default(null),
        toolRouting: zod.boolean().nullable().default(null),
        price: assistantModelPriceSchema.nullable().default(null),
        capabilities: zod
          .object({
            toolCalling: zod.boolean(),
            vision: zod.boolean().nullable().default(null),
            testedAt: zod.number().default(0),
            latencyMs: zod.number().default(0),
            error: zod.string().nullable().default(null),
          })
          .nullable()
          .default(null),
      }),
    )
    .default([]),
  defaultModelId: zod.string().nullable().default(null),
  plugins: zod.array(zod.object({ pluginId: zod.string(), modelId: zod.string() })).default([]),
  language: zod.enum(LANGUAGES).nullable().catch(null),
  maxIterations: zod.number().int().min(1).max(30).default(8),
  maxToolCalls: zod.number().int().min(1).max(100).default(25),
  contextTokens: zod.number().int().min(8_000).max(400_000).default(48_000),
  historyThreads: zod.number().int().min(5).max(500).default(50),
  historyImages: zod.number().int().min(0).max(200).default(24),
  terminalEnabled: zod.boolean().default(false),
  webSearchEnabled: zod.boolean().default(false),
  reasoning: zod.enum(['default', 'off', 'low', 'high']).default('default'),
  systemPromptExtra: zod.string().default(''),
  mcpEnabled: zod.boolean().default(false),
  mcpWrites: zod.boolean().default(false),
  mcpServers: zod
    .array(
      zod.object({
        id: zod.string(),
        name: zod.string(),
        url: zod.string(),
        token: zod.object({ encrypted: zod.string(), iv: zod.string() }).nullable().default(null),
        enabled: zod.boolean().default(true),
        insecure: zod.boolean().default(false),
        userAccess: zod.boolean().default(false),
        toolApproval: zod.record(zod.string(), zod.boolean()).default({}),
      }),
    )
    .default([]),
  memoryEnabled: zod.boolean().default(true),
});
