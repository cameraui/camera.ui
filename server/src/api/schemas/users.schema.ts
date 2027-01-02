import { uuidv4 } from '@camera.ui/common/utils';
import { SENSOR_META } from '@camera.ui/sdk';
import * as zod from 'zod';

import type { SensorMeta } from '@camera.ui/sdk';
import type { SensorShortcutType } from '../database/types.js';

import { uploadSchema } from '../utils/upload.js';
import { isManagedDevice } from '../utils/managed-device.js';
import { accessGrantSchema, MAX_GRANTS } from './access.schema.js';
import { activityModeSchema, pointsSchema } from './cameras.schema.js';
import { setupPluginNamesSchema } from './plugins.schema.js';
import { validationError } from './validation.js';

export const LANGUAGES = [
  'ar',
  'bg',
  'bn',
  'ca',
  'cs',
  'da',
  'de',
  'el',
  'en',
  'es',
  'et',
  'fa',
  'fi',
  'fr',
  'he',
  'hi',
  'hr',
  'hu',
  'id',
  'it',
  'ja',
  'ko',
  'lt',
  'lv',
  'ms',
  'nb',
  'nl',
  'pl',
  'pt',
  'ro',
  'ru',
  'sk',
  'sl',
  'sr',
  'sv',
  'th',
  'tr',
  'uk',
  'ur',
  'vi',
  'zh',
] as const;

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
export const MAX_IMAGE_FILE_SIZE = 1024 * 1024 * 5;

export const HOME_CAMERA_FOLLOW = ['motion', 'detection'] as const;

export const userPreferencesCamviewViewsLayoutCameras = zod.object({
  index: zod.number(),
  cameraId: zod.string(),
  colSpan: zod.number().optional(),
  rowSpan: zod.number().optional(),
  x: zod.number().optional(),
  y: zod.number().optional(),
  activityMode: activityModeSchema.optional(),
  snapshotInterval: zod.number().int().min(1).max(3600).optional(),
  group: zod.string().trim().min(1).max(200).array().max(31).optional(),
  rotate: zod.number().int().min(5).max(3600).optional(),
  follow: zod.enum(HOME_CAMERA_FOLLOW).optional(),
});

export const camviewViewSizeSchema = zod.union([
  zod.literal(1),
  zod.literal(4),
  zod.literal(6),
  zod.literal(7),
  zod.literal(9),
  zod.literal(10),
  zod.literal(12),
  zod.literal(13),
  zod.literal(15),
  zod.literal(16),
  zod.literal(20),
  zod.literal(26),
  zod.literal(32),
  zod.literal(40),
  zod.literal(46),
  zod.literal(52),
  zod.literal(58),
  zod.literal(64),
]);

export const camviewViewTypeSchema = zod.literal('view');

export const camviewCardFitSchema = zod.enum(['aspect', 'contain', 'fill', 'cover']);

export const userPreferencesCamviewViewsLayout = zod.object({
  _id: zod
    .string()
    .default(uuidv4())
    .transform(() => uuidv4()),
  name: zod.string().trim().min(1),
  viewSize: camviewViewSizeSchema,
  cameras: userPreferencesCamviewViewsLayoutCameras.array(),
  type: camviewViewTypeSchema,
  cardFit: camviewCardFitSchema.optional(),
  activityMode: activityModeSchema.nullable().optional(),
});

export const patchPreferencesCamviewViewsLayout = zod
  .object({
    name: zod.string().trim().min(1),
    viewSize: camviewViewSizeSchema,
    cameras: userPreferencesCamviewViewsLayoutCameras.array(),
    cardFit: camviewCardFitSchema,
    activityMode: activityModeSchema.nullable(),
  })
  .partial()
  .optional();

export const userPreferencesCamview = zod.object({
  views: userPreferencesCamviewViewsLayout.array(),
});

const shortcutTypeValues = (SENSOR_META as readonly SensorMeta[]).filter((meta) => meta.shortcutable).map((meta) => String(meta.type));
export const sensorShortcutTypeSchema = zod.enum(shortcutTypeValues as [SensorShortcutType, ...SensorShortcutType[]]);

const cameraShortcutSchema = zod.object({
  _id: zod
    .string()
    .default(uuidv4())
    .transform(() => uuidv4()),
  type: zod.literal('camera'),
  cameraId: zod.string(),
  points: pointsSchema,
});

const sensorShortcutSchema = zod.object({
  _id: zod
    .string()
    .default(uuidv4())
    .transform(() => uuidv4()),
  type: zod.literal('sensor'),
  sensorId: zod.string(),
  sensorType: sensorShortcutTypeSchema,
  points: pointsSchema,
});

export const userPreferencesCameraShortcutLayout = zod.discriminatedUnion('type', [cameraShortcutSchema, sensorShortcutSchema]);

const patchCameraShortcutSchema = zod
  .object({
    type: zod.literal('camera'),
    cameraId: zod.string(),
    points: pointsSchema,
  })
  .partial();

const patchSensorShortcutSchema = zod
  .object({
    type: zod.literal('sensor'),
    sensorId: zod.string(),
    sensorType: sensorShortcutTypeSchema,
    points: pointsSchema,
  })
  .partial();

export const patchPreferencesCameraShortcutLayout = zod.union([patchCameraShortcutSchema, patchSensorShortcutSchema]).optional();

export const userPreferencesCameras = zod.object({
  shortcuts: userPreferencesCameraShortcutLayout.array(),
  hiddenEventTypes: zod.string().array().optional(),
  shownEventTypes: zod.string().array().optional(),
});

const eventTypeList = zod.string().trim().min(1).max(64).array().max(64);

export const eventTypesByCameraSchema = zod.record(zod.string().trim().min(1), eventTypeList);

export const userLanguageSchema = zod.enum(['auto', ...LANGUAGES]);

const filterValues = zod.string().trim().min(1).max(128).array().max(1000);

export const userPreferencesRecordingsFilters = zod
  .object({
    contentKind: zod.enum(['all', 'events', 'episodes']),
    favoritesOnly: zod.boolean(),
    filterLogicTriggers: zod.enum(['and', 'or']),
    filterLogicAttributes: zod.enum(['and', 'or']),
    rooms: filterValues,
    cameraIds: filterValues,
    eventTypes: filterValues,
    audioLabels: filterValues,
    hasAttributes: filterValues,
    vehicleColors: filterValues,
    vehicleTypes: filterValues,
    sensorEvents: filterValues,
    gridRegions: zod.object({ col: zod.number(), row: zod.number(), w: zod.number(), h: zod.number() }).array().max(1000),
    minConfidence: zod.number().min(0).max(1),
    onlyWithRecordings: zod.boolean(),
  })
  .partial();

export const userPreferencesCameraRecordingsFilter = zod
  .object({
    types: filterValues,
    sensorEvents: filterValues,
    audioLabels: filterValues,
    vehicleColors: filterValues,
    vehicleTypes: filterValues,
    minConfidence: zod.number().min(0).max(1),
  })
  .partial();

export const userPreferencesRecordings = zod.object({
  ungrouped: zod.boolean().optional(),
  filters: userPreferencesRecordingsFilters.optional(),
  cameras: zod.record(zod.string().trim().min(1), userPreferencesCameraRecordingsFilter).optional(),
});

const timelineFilter = zod
  .object({
    hiddenTypes: eventTypeList,
    scope: zod.enum(['camera', 'all']),
    onlyMatches: zod.boolean(),
  })
  .partial();

export const userPreferencesTimeline = timelineFilter.extend({
  cameras: zod.record(zod.string().trim().min(1), timelineFilter).optional(),
});

export const HOME_BREAKPOINTS = ['9xl', '8xl', '7xl', '6xl', '5xl', '4xl', '3xl', '2xl', 'xl', 'lg', 'md', 'sm'] as const;

export const HOME_COLUMNS: Record<(typeof HOME_BREAKPOINTS)[number], number> = {
  '9xl': 48,
  '8xl': 44,
  '7xl': 40,
  '6xl': 36,
  '5xl': 32,
  '4xl': 28,
  '3xl': 24,
  '2xl': 20,
  xl: 16,
  lg: 12,
  md: 8,
  sm: 4,
};

export const HOME_WIDGET_KINDS = ['camera', 'sensor', 'notes', 'events', 'lights', 'automation', 'floorplan', 'group', 'clock', 'action'] as const;
export const HOME_ACTIONS = ['snooze', 'recording', 'mute', 'privacy'] as const;

export const HOME_DOCK_KEYS = ['light', 'climate', 'security', 'locks', 'openings', 'media', 'cameras'] as const;

export const HOME_ORIENTATIONS = ['portrait', 'landscape'] as const;

const homeWidgetPosition = zod.object({
  x: zod
    .number()
    .int()
    .min(0)
    .max(HOME_COLUMNS['9xl'] - 1),
  y: zod.number().int().min(0).max(10_000),
  w: zod.number().int().min(1).max(HOME_COLUMNS['9xl']),
  h: zod.number().int().min(1).max(48),
});

const homeWindowSize = zod.number().int().min(0).max(20_000);

export const homeProfileSchema = zod.object({
  id: zod.string().trim().min(1).max(100),
  name: zod.string().trim().min(1).max(60).optional(),
  rule: zod
    .object({
      orientation: zod.enum(HOME_ORIENTATIONS),
      minWidth: homeWindowSize,
      maxWidth: homeWindowSize,
      minHeight: homeWindowSize,
      maxHeight: homeWindowSize,
    })
    .partial()
    .optional(),
  pages: zod
    .object({
      id: zod.string().trim().min(1).max(200),
      size: zod.enum(HOME_BREAKPOINTS).optional(),
      autoAdd: zod.boolean(),
      showDock: zod.boolean().optional(),
      widgets: zod
        .object({
          id: zod.string().trim().min(1).max(300),
          kind: zod.enum(HOME_WIDGET_KINDS),
          ref: zod.string().trim().min(1).max(200).optional(),
          layout: homeWidgetPosition.optional(),
          fit: camviewCardFitSchema.optional(),
          cameras: zod.string().trim().min(1).max(200).array().max(32).optional(),
          rotate: zod.number().int().min(5).max(3600).optional(),
          follow: zod.enum(HOME_CAMERA_FOLLOW).optional(),
          name: zod.string().trim().min(1).max(60).optional(),
          sensors: zod.string().trim().min(1).max(200).array().max(64).optional(),
          room: zod.string().trim().min(1).max(200).optional(),
          actions: zod.enum(HOME_ACTIONS).array().min(1).max(HOME_ACTIONS.length).optional(),
          minutes: zod.number().int().min(0).max(10_080).optional(),
        })
        .array()
        .max(500),
      hidden: zod.string().trim().min(1).max(300).array().max(2000),
    })
    .array()
    .max(200),
  dock: zod.enum(HOME_DOCK_KEYS).array().max(HOME_DOCK_KEYS.length).optional(),
  rooms: zod.string().trim().min(1).max(200).array().max(500).optional(),
  hiddenRooms: zod.string().trim().min(1).max(200).array().max(500).optional(),
});

export const userPreferencesHome = zod
  .object({
    hiddenCameras: zod.string().trim().min(1).array().max(1000),
    profiles: homeProfileSchema.array().max(20),
  })
  .partial();

const navLayoutOrder = zod
  .object({
    main: zod.string().array(),
    manage: zod.string().array(),
    system: zod.string().array(),
    settings: zod.string().array(),
  })
  .partial();

const navLayoutCollapsible = zod
  .object({
    main: zod.boolean(),
    manage: zod.boolean(),
    system: zod.boolean(),
    settings: zod.boolean(),
  })
  .partial();

export const userPreferencesNavLayout = zod.object({
  order: navLayoutOrder.optional(),
  collapsible: navLayoutCollapsible.optional(),
  settingsInNav: zod.boolean().optional(),
  hidden: zod.string().array().optional(),
  bottomBar: zod.string().array().optional(),
});

export const userPreferences = zod.object({
  language: userLanguageSchema.optional(),
  camview: userPreferencesCamview,
  cameras: zod.record(zod.string().trim(), userPreferencesCameras),
  recordings: userPreferencesRecordings.optional(),
  home: userPreferencesHome.optional(),
  timeline: userPreferencesTimeline.optional(),
  navLayout: userPreferencesNavLayout.nullable().optional(),
});

export const passwordSchema = zod
  .string()
  .trim()
  .min(10)
  .regex(/[A-Z]/, validationError('password_uppercase'))
  .regex(/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/, validationError('password_special'))
  .max(32);

export const assistantLimitSchema = zod.object({
  usd: zod.number().min(0.01).max(100_000),
  period: zod.enum(['day', 'month']),
});

export const createUserSchema = zod
  .object({
    _id: zod
      .string()
      .default(uuidv4())
      .transform(() => uuidv4()),
    username: zod.string().trim().min(1),
    password: passwordSchema.optional(),
    passwordConfirm: zod.string().trim().optional(),
    role: zod.union([zod.literal('admin'), zod.literal('user')]),
    access: accessGrantSchema.array().max(MAX_GRANTS).optional(),
    firstLogin: zod.boolean().default(true),
    shared: zod.boolean().optional(),
    assistantLimit: assistantLimitSchema.nullable().optional(),
    preferences: userPreferences.default({
      language: 'auto',
      camview: {
        views: [],
      },
      cameras: {},
    }),
  })
  .strict()
  .refine((data) => data.password === data.passwordConfirm, {
    path: ['passwordConfirm'],
    ...validationError('passwords_mismatch'),
  });

export const loginUserSchema = zod
  .object({
    username: zod.string().trim().min(1),
    password: zod.string().min(1),
    kind: zod.enum(['native', 'web', 'tv']),
    persistent: zod.boolean().default(false),
    device: zod.object({
      id: zod
        .string()
        .min(1)
        .max(128)
        .refine((id) => !isManagedDevice(id), validationError('format')),
      name: zod
        .string()
        .transform((name) => name.replace(/\p{Cc}/gu, ' ').trim())
        .pipe(zod.string().min(1).max(100)),
    }),
  })
  .strict();

export const patchUserSchema = zod
  .object({
    username: zod.string().trim().min(1).optional(),
    password: passwordSchema.optional(),
    passwordConfirm: zod.string().trim().optional(),
    currentPassword: zod.string().optional(),
    role: zod.union([zod.literal('admin'), zod.literal('user')]).optional(),
    access: accessGrantSchema.array().max(MAX_GRANTS).optional(),
    upload: zod.optional(uploadSchema(MAX_IMAGE_FILE_SIZE, ACCEPTED_IMAGE_TYPES, 'Max file size is 5MB.', '.jpg, .jpeg, .png files are accepted.')),
    firstLogin: zod.boolean().optional(),
    setupPlugins: setupPluginNamesSchema.optional(),
    shared: zod.boolean().optional(),
    assistantLimit: assistantLimitSchema.nullable().optional(),
    preferences: userPreferences.partial().optional(),
  })
  .strict()
  .refine((data) => data.password === data.passwordConfirm, {
    path: ['passwordConfirm'],
    ...validationError('passwords_mismatch'),
  });

export const usernameParamsSchema = zod.object({
  username: zod.string(),
});

export const cameraShortcutParamsSchema = zod.object({
  username: zod.string(),
  cameraname: zod.string(),
});

export const cameraShortcutByIdParamsSchema = zod.object({
  username: zod.string(),
  cameraname: zod.string(),
  shortcutid: zod.string(),
});

export const viewParamsSchema = zod.object({
  username: zod.string(),
  viewid: zod.string(),
});

export const viewsListParamsSchema = zod.object({
  username: zod.string(),
});

export type AssistantLimit = zod.output<typeof assistantLimitSchema>;
export type CreateUserInput = zod.output<typeof createUserSchema>;
export type LoginUserInput = zod.output<typeof loginUserSchema>;
export type PatchUserInput = zod.output<typeof patchUserSchema>;
export type CreateViewInput = zod.output<typeof userPreferencesCamviewViewsLayout>;
export type PatchViewInput = zod.output<typeof patchPreferencesCamviewViewsLayout>;
export type CreateShortcutInput = zod.output<typeof userPreferencesCameraShortcutLayout>;
export type PatchShortcutInput = zod.output<typeof patchPreferencesCameraShortcutLayout>;
export type UsernameParamsInput = zod.output<typeof usernameParamsSchema>;
export type EventTypesByCameraInput = zod.output<typeof eventTypesByCameraSchema>;
export type CameraShortcutParamsInput = zod.output<typeof cameraShortcutParamsSchema>;
export type CameraShortcutByIdParamsInput = zod.output<typeof cameraShortcutByIdParamsSchema>;
export type ViewParamsInput = zod.output<typeof viewParamsSchema>;
export type ViewsListParamsInput = zod.output<typeof viewsListParamsSchema>;
export type LanguageAbbreviations = (typeof LANGUAGES)[number];
export type UserLanguage = zod.output<typeof userLanguageSchema>;
