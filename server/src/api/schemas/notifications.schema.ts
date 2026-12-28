import * as zod from 'zod';

export const NOTIFICATION_BELL_GROUPS = ['problems', 'cameras', 'plugins', 'system', 'automations', 'sensors'] as const;

export const WEB_PUSH_NOTIFIER = 'web-push';

export const notificationSettingsSchema = zod.object({
  enabled: zod.boolean(),
  sources: zod.record(zod.string(), zod.boolean()).optional(),
  systemTypes: zod.record(zod.string(), zod.boolean()).optional(),
  sensors: zod.record(zod.string(), zod.boolean()).optional(),
  bell: zod.partialRecord(zod.enum(NOTIFICATION_BELL_GROUPS), zod.boolean()).optional(),
  quietHours: zod
    .object({
      from: zod.string(),
      to: zod.string(),
      timezone: zod.string(),
    })
    .optional(),
});

export const notificationMuteSchema = zod.object({
  minutes: zod.number().int().min(1).max(10_080).optional(),
  cameraIds: zod.array(zod.string().min(1).max(100)).min(1).max(1000).optional(),
});

export const notificationUnmuteQuerySchema = zod.object({
  cameraIds: zod
    .string()
    .min(1)
    .max(100_000)
    .transform((value) => value.split(','))
    .optional(),
  scope: zod.enum(['everyone', 'user', 'cameras']).optional(),
});

export const registerDeviceSchema = zod.object({
  pluginName: zod.string().trim().min(1),
  input: zod.record(zod.string(), zod.unknown()),
});

export const updateDeviceSchema = zod.object({
  name: zod.string().trim().min(1).optional(),
  active: zod.boolean().optional(),
  muteActions: zod.boolean().optional(),
});

const cameraIdsSchema = zod
  .string()
  .min(1)
  .max(10_000)
  .transform((value) => value.split(','));

export const notificationTilesQuerySchema = zod.object({
  cameraIds: cameraIdsSchema,
  language: zod.string().max(35).optional(),
});

export const notificationTileChoicesQuerySchema = zod.object({
  cameraId: zod.string().min(1),
});

export const notificationTileParamsSchema = zod.object({
  id: zod.string().min(1),
});

export const notificationTileCommandSchema = zod
  .object({
    property: zod.string().trim().min(1).max(100),
    value: zod.union([zod.string().max(1000), zod.number(), zod.boolean()]),
  })
  .strict();

export const deviceParamsSchema = zod.object({
  id: zod.string().min(1),
});

export const webPushImageParamsSchema = zod.object({
  deviceId: zod.string().min(1),
  id: zod.string().min(1),
});

export const webPushImageQuerySchema = zod.object({
  sig: zod.string().min(1),
});

export const NOTIFICATION_FILTERS = ['all', 'unread', 'problems', 'cameras', 'plugins', 'system', 'automations', 'sensors'] as const;

export const notificationListQuerySchema = zod.object({
  cursor: zod.string().max(100).optional(),
  limit: zod.coerce.number().int().min(1).max(100).default(50),
  filter: zod.enum(NOTIFICATION_FILTERS).default('all'),
  q: zod.string().trim().max(200).optional(),
  source: zod.string().min(1).max(100).optional(),
  bell: zod.coerce.boolean().optional(),
});

export const notificationIdsSchema = zod.object({
  ids: zod.array(zod.string().min(1).max(100)).min(1).max(10_000),
});

export const notificationSeenSchema = notificationIdsSchema.extend({ bell: zod.boolean() }).partial();

export const notificationClearQuerySchema = zod.object({
  bell: zod.coerce.boolean().optional(),
});

export type NotificationSettingsInput = zod.output<typeof notificationSettingsSchema>;
export type NotificationMuteInput = zod.output<typeof notificationMuteSchema>;
export type NotificationUnmuteQueryInput = zod.output<typeof notificationUnmuteQuerySchema>;
export type NotificationMuteScope = NonNullable<NotificationUnmuteQueryInput['scope']>;
export type RegisterDeviceInput = zod.output<typeof registerDeviceSchema>;
export type UpdateDeviceInput = zod.output<typeof updateDeviceSchema>;
export type NotificationTilesQueryInput = zod.output<typeof notificationTilesQuerySchema>;
export type NotificationTileChoicesQueryInput = zod.output<typeof notificationTileChoicesQuerySchema>;
export type NotificationTileParamsInput = zod.output<typeof notificationTileParamsSchema>;
export type NotificationTileCommandInput = zod.output<typeof notificationTileCommandSchema>;
export type DeviceParamsInput = zod.output<typeof deviceParamsSchema>;
export type NotificationListQueryInput = zod.output<typeof notificationListQuerySchema>;
export type NotificationIdsInput = zod.output<typeof notificationIdsSchema>;
export type NotificationSeenInput = zod.output<typeof notificationSeenSchema>;
export type NotificationClearQueryInput = zod.output<typeof notificationClearQuerySchema>;
export type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number];
export type NotificationBellGroup = (typeof NOTIFICATION_BELL_GROUPS)[number];
export type NotificationBellSettings = Partial<Record<NotificationBellGroup, boolean>>;
