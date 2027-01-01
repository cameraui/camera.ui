import { uuidv4 } from '@camera.ui/common/utils';
import { BASE_AUDIO_LABELS } from '@camera.ui/sdk';
import * as zod from 'zod';

import { normalizeZones } from '../../camera/zones.js';
import { isActiveSource, normalizeCameraName } from '../../utils/camera.js';
import { cameraNameSchema, partialWithoutDefaults, shortName } from './common.schema.js';
import { validationError, validationText } from './validation.js';

import type { CameraActivityMode, CameraAspectRatio, CameraPower, DetectionLabel, RecordingMode, VideoStreamingMode, ZoneLabel } from '@camera.ui/sdk';
import type { SourceState } from '../../utils/camera.js';

export function hasCloudProtocol(urls: string[]): boolean {
  const cloudProtocols = ['kasa://', 'nest:', 'ring:', 'tapo://'];
  return urls.some((url) => cloudProtocols.some((protocol) => url.startsWith(protocol)));
}

export const recordingSettingsSchema = zod
  .object({
    enabled: zod.boolean().default(true),
    mode: zod.enum(['continuous', 'event', 'adhoc']).default('continuous'),
    preBuffer: zod.number().min(0).max(60).default(10),
    sources: zod.array(zod.enum(['high', 'mid', 'low'])).default(['high', 'mid', 'low']),
    paused: zod.boolean().optional(),
    pausedSince: zod.number().int().positive().optional(),
    pausedUntil: zod.number().int().positive().optional(),
  })
  .strict();

export const DEFAULT_RECORDING_SETTINGS: zod.infer<typeof recordingSettingsSchema> = {
  enabled: true,
  mode: 'continuous',
  preBuffer: 10,
  sources: ['high', 'mid', 'low'],
};

export const MAX_NOTIFICATION_TILES = 6;

export const notificationSettingsSchema = zod
  .object({
    enabled: zod.boolean().default(true),
    video: zod.boolean().default(false),
    audio: zod.string().trim().min(1).array().default([]),
    sensors: zod.string().trim().min(1).array().default([]),
    cooldown: zod.number().min(0).max(600).default(30),
    speed: zod.enum(['immediate', 'balanced', 'best']).default('balanced'),
    tiles: zod.string().trim().min(1).array().max(MAX_NOTIFICATION_TILES).nullable().default(null),
  })
  .strict();

export const DEFAULT_NOTIFICATION_SETTINGS: zod.infer<typeof notificationSettingsSchema> = {
  enabled: true,
  video: false,
  audio: ['glass_break', 'scream', 'gunshot', 'alarm', 'siren', 'smoke_alarm'],
  sensors: [
    'doorbell',
    'contact',
    'siren',
    'security_system',
    'smoke',
    'gas',
    'carbonMonoxide',
    'heat',
    'leak',
    'cold',
    'vibration',
    'tamper',
    'problem',
    'lock',
    'garage',
    'glassBreak',
    'access',
  ],
  cooldown: 30,
  speed: 'balanced',
  tiles: null,
};

export const detectionLabelSchema = zod.string().trim().min(1) as zod.ZodType<DetectionLabel>;

export const zoneLabelSchema = zod.string().trim().min(1) as zod.ZodType<ZoneLabel>;

export const pointsSchema = zod.tuple([zod.number(), zod.number()]);

const zoneColorSchema = zod
  .string()
  .trim()
  .regex(/^#([0-9A-Fa-f]{3}){1,2}$/, 'Must be a valid hex color (e.g. #FF0000 or #F00)')
  .default('#df2a4c');

export const motionZoneSchema = zod
  .object({
    name: zod.string().trim().min(1),
    points: pointsSchema.array().min(3),
    color: zoneColorSchema,
  })
  .array();

export const objectZoneSchema = zod
  .object({
    name: zod.string().trim().min(1),
    points: pointsSchema.array().min(3),
    type: zod.union([zod.literal('intersect'), zod.literal('contain')]).default('intersect'),
    labels: zoneLabelSchema.array(),
    color: zoneColorSchema,
  })
  .array();

export const privacyZoneSchema = zod
  .object({
    name: zod.string().trim().min(1),
    points: pointsSchema.array().min(3),
    dropDetections: zod.boolean().default(true),
  })
  .array();

export const alertZoneSchema = zod
  .object({
    name: zod.string().trim().min(1),
    points: pointsSchema.array().min(3),
    labels: detectionLabelSchema.array(),
    faces: zod.string().trim().min(1).array().optional(),
    plates: zod.string().trim().min(1).array().optional(),
    match: zod.union([zod.literal('anchor'), zod.literal('intersect'), zod.literal('contain')]).default('contain'),
    color: zod
      .string()
      .trim()
      .regex(/^#([0-9A-Fa-f]{3}){1,2}$/, 'Must be a valid hex color (e.g. #FF0000 or #F00)')
      .default('#df2a4c'),
  })
  .array();

export const autotrackZoneSchema = zod
  .object({
    name: zod.string().trim().min(1),
    points: pointsSchema.array().min(3),
    labels: detectionLabelSchema.array(),
    color: zoneColorSchema,
  })
  .array();

export const detectionLineSchema = zod
  .object({
    name: zod.string().trim().min(1),
    points: zod.tuple([pointsSchema, pointsSchema]),
    direction: zod.union([zod.literal('both'), zod.literal('a-to-b'), zod.literal('b-to-a')]),
    labels: detectionLabelSchema.array(),
    color: zod
      .string()
      .trim()
      .regex(/^#([0-9A-Fa-f]{3}){1,2}$/, 'Must be a valid hex color (e.g. #FF0000 or #F00)')
      .default('#df2a4c'),
  })
  .array();

export const zoneConfigSchema = zod
  .object({
    privacyFallback: zod.union([zod.literal('send'), zod.literal('drop')]).default('send'),
    motion: motionZoneSchema.default([]),
    object: objectZoneSchema.default([]),
    privacy: privacyZoneSchema.default([]),
    alert: alertZoneSchema.default([]),
    autotrack: autotrackZoneSchema.default([]),
    lines: detectionLineSchema.default([]),
  })
  .strict();

export const DEFAULT_AUDIO_LABELS = [...BASE_AUDIO_LABELS, 'other'] as const;

export const detectionSettingsSchema = zod.object({
  motion: zod.object({
    resolution: zod.union([zod.literal('low'), zod.literal('medium'), zod.literal('high')]),
    timeout: zod.number().min(10),
  }),
  object: zod.object({
    confidences: zod
      .object({
        person: zod.number().min(0.3).max(1).default(0.5),
        vehicle: zod.number().min(0.3).max(1).default(0.5),
        animal: zod.number().min(0.3).max(1).default(0.5),
      })
      .default({ person: 0.5, vehicle: 0.5, animal: 0.5 }),
    suppressStatic: zod.boolean().default(true),
    timeout: zod.number().min(10).default(15),
  }),
  audio: zod.object({
    minDecibels: zod.number().min(-100).max(0),
    timeout: zod.number().min(10),
    confidence: zod.number().min(0).max(1).default(0.7),
    labels: zod.array(zod.enum(DEFAULT_AUDIO_LABELS)).default(() => [...DEFAULT_AUDIO_LABELS]),
  }),
  face: zod
    .object({
      confidence: zod.number().min(0).max(1).default(0.5),
      matchSensitivity: zod.enum(['strict', 'balanced', 'relaxed']).default('balanced'),
    })
    .default({ confidence: 0.5, matchSensitivity: 'balanced' }),
  licensePlate: zod
    .object({
      confidence: zod.number().min(0).max(1).default(0.3),
      ocrConfidence: zod.number().min(0).max(1).default(0.9),
      minLength: zod.number().int().min(1).max(10).default(4),
    })
    .default({ confidence: 0.3, ocrConfidence: 0.9, minLength: 4 }),
  sensor: zod.object({
    timeout: zod.number().min(10),
    triggers: zod.array(zod.string().trim().min(1)).default([]),
  }),
  cascadeDetection: zod.boolean().default(true),
  cascadeTimeout: zod.number().min(1).max(300).default(10),
  snooze: zod.boolean().default(false),
  snoozeSince: zod.number().int().positive().optional(),
  snoozeUntil: zod.number().int().positive().optional(),
});

export const timeWindowSchema = zod.object({
  from: zod.string().regex(/^\d{1,2}:\d{2}$/, validationError('time_hhmm')),
  to: zod.string().regex(/^\d{1,2}:\d{2}$/, validationError('time_hhmm')),
  timezone: zod.string().trim().min(1),
});

export const DEFAULT_PTZ_AUTOTRACK_SETTINGS = {
  enabled: false,
  targetLabels: ['person'],
  triggerDeadZone: 0.05,
  trackingSpeed: 2,
  leadMs: 1500,
  panRate: 0.85,
  returnToHome: false,
  homeWaitMs: 10000,
};

export const ptzAutotrackSettingsSchema = zod.object({
  enabled: zod.boolean().default(false),
  targetLabels: zod.string().trim().min(1).array().default(['person']),
  triggerDeadZone: zod.number().min(0).max(0.3).default(0.05),
  trackingSpeed: zod.number().min(1).max(5).default(2),
  leadMs: zod.number().min(0).max(4000).default(1500),
  panRate: zod.number().min(0.1).max(3).default(0.85),
  returnToHome: zod.boolean().default(false),
  homeWaitMs: zod.number().min(1000).max(60000).default(10000),
  activeHours: timeWindowSchema.optional(),
});

export const inputRoleSchema = zod.union([zod.literal('high-resolution'), zod.literal('mid-resolution'), zod.literal('low-resolution'), zod.literal('snapshot')]);

export const streamingSourceRole = zod.union([zod.literal('high-resolution'), zod.literal('mid-resolution'), zod.literal('low-resolution')]);

export const streamingSourceSchema = zod.union([zod.literal('auto'), streamingSourceRole]);

export const inputProtocolSchema = zod.union([
  // no echo:, exec: or expr:, they run arbitrary commands
  zod.literal('bubble://'),
  zod.literal('cui://'),
  zod.literal('doorbird://'),
  zod.literal('dvrip://'),
  zod.literal('eseecloud://'),
  zod.literal('ffmpeg:'),
  zod.literal('flussonic://'),
  zod.literal('gopro://'),
  zod.literal('hass:'),
  zod.literal('homekit://'),
  zod.literal('http://'),
  zod.literal('https://'),
  zod.literal('httpx://'),
  zod.literal('isapi://'),
  zod.literal('ivideon:'),
  zod.literal('kasa://'),
  zod.literal('nest:'),
  zod.literal('onvif://'),
  zod.literal('ring:'),
  zod.literal('roborock://'),
  zod.literal('rtmp://'),
  zod.literal('rtsp://'),
  zod.literal('rtspx://'),
  zod.literal('tapo://'),
  zod.literal('tcp://'),
  zod.literal('tuya://'),
  zod.literal('xiaomi://'),
  zod.literal('yandex:'),
  zod.literal('webrtc:'),
  zod.literal('webtorrent:'),
  zod.literal('wyze://'),
]);

export const allowedSourceProtocols = inputProtocolSchema.options.map((option) => option.value);
const protocolRegex = new RegExp(`^(${allowedSourceProtocols.join('|')})`);

const urlSchema = zod.string().refine((val) => {
  if (!protocolRegex.test(val)) return false;

  try {
    new URL(val);
    return true;
  } catch {
    return false;
  }
}, validationError('source_url'));

const MAIN_ROLES = new Set(['high-resolution', 'mid-resolution', 'low-resolution']);

export function isMainSource(source: { role?: string | null }): boolean {
  return !!source.role && MAIN_ROLES.has(source.role);
}

export function refineSources(sources: ({ name: string; role?: string | null; useForSnapshot?: boolean | null } & SourceState)[], ctx: zod.RefinementCtx): void {
  const main = sources.filter(isMainSource);
  if (!main.length) {
    ctx.addIssue({ code: 'custom', message: validationText('source_main_role'), path: ['sources[].role'] });
  } else if (!main.some(isActiveSource)) {
    ctx.addIssue({ code: 'custom', message: validationText('source_main_on'), path: ['sources'] });
  }
  if (sources.filter((source) => source.useForSnapshot).length > 1) {
    ctx.addIssue({ code: 'custom', message: validationText('source_one_snapshot'), path: ['sources'] });
  }
  const roles = sources.map((source) => source.role).filter(Boolean);
  if (new Set(roles).size !== roles.length) {
    ctx.addIssue({ code: 'custom', message: validationText('source_role_once'), path: ['sources'] });
  }

  const seen = new Set<string>();
  sources.forEach((source, index) => {
    const key = normalizeCameraName(source.name);
    if (seen.has(key)) {
      ctx.addIssue({ code: 'custom', message: validationText('source_name_taken'), path: [index, 'name'] });
    }
    seen.add(key);
  });
}

export const inputSchema = zod
  .object({
    _id: zod
      .string()
      .default(uuidv4())
      .transform(() => uuidv4()),
    name: zod
      .string()
      .trim()
      .min(1)
      .transform((val) => shortName(200)(val).replace(/ /g, '_').toLowerCase()),
    role: inputRoleSchema,
    useForSnapshot: zod.boolean().default(false),
    hotMode: zod.boolean().default(true),
    preload: zod.boolean().default(true),
    muted: zod.boolean().default(false),
    backchannelDisabled: zod.boolean().default(false),
    // older app versions and plugins on an older sdk still send these, a source kept off rtmp keeps the camera off it
    onvifDisabled: zod.boolean().optional(),
    rtmpDisabled: zod.boolean().optional(),
    disabled: zod.boolean().optional(),
    unavailable: zod.boolean().optional(),
    timeout: zod.number().int().min(5).max(120).optional(),
    handshakeTimeout: zod.number().int().min(1).max(60).optional(),
    urls: urlSchema.array().min(1),
    childSourceId: zod
      .string()
      .trim()
      .min(1)
      .nullish()
      .transform((value) => value ?? undefined)
      .optional(),
    childCameraId: zod
      .string()
      .trim()
      .min(1)
      .nullish()
      .transform((value) => value ?? undefined)
      .optional(),
    childCameraRole: streamingSourceRole
      .nullish()
      .transform((value) => value ?? undefined)
      .optional(),
    pipDisabled: zod.boolean().optional(),
  })
  .strict()
  .transform(({ onvifDisabled: _onvifDisabled, ...source }) =>
    source.role === 'snapshot' ? { ...source, useForSnapshot: false, hotMode: false, preload: false } : source,
  );

export const patchInputSchema = zod
  .object({
    _id: zod
      .string()
      .default(uuidv4())
      .transform(() => uuidv4()),
    name: zod
      .string()
      .trim()
      .min(1)
      .transform((val) => shortName(200)(val).replace(/ /g, '_').toLowerCase()),
    role: inputRoleSchema,
    useForSnapshot: zod.boolean().default(false),
    hotMode: zod.boolean().default(true),
    preload: zod.boolean().default(true),
    muted: zod.boolean().default(false),
    backchannelDisabled: zod.boolean().default(false),
    // older app versions and plugins on an older sdk still send these, a source kept off rtmp keeps the camera off it
    onvifDisabled: zod.boolean().optional(),
    rtmpDisabled: zod.boolean().optional(),
    disabled: zod.boolean().optional(),
    unavailable: zod.boolean().optional(),
    timeout: zod.number().int().min(5).max(120).optional(),
    handshakeTimeout: zod.number().int().min(1).max(60).optional(),
    urls: urlSchema.array().min(1),
    childSourceId: zod
      .string()
      .trim()
      .min(1)
      .nullish()
      .transform((value) => value ?? undefined)
      .optional(),
    childCameraId: zod
      .string()
      .trim()
      .min(1)
      .nullish()
      .transform((value) => value ?? undefined)
      .optional(),
    childCameraRole: streamingSourceRole
      .nullish()
      .transform((value) => value ?? undefined)
      .optional(),
    pipDisabled: zod.boolean().optional(),
  })
  .strict()
  // only the plugin of the camera reports what it offers
  .transform(({ onvifDisabled: _onvifDisabled, unavailable: _unavailable, ...source }) =>
    source.role === 'snapshot' ? { ...source, useForSnapshot: false, hotMode: false, preload: false } : source,
  );

export const pluginInfo = zod.object({
  id: zod.string(),
  name: zod.string().trim(),
});

const assignedPlugin = pluginInfo.extend({
  sensorId: zod.string().optional(),
});

export const assignmentsSchema = zod
  .object({
    motion: assignedPlugin.optional(),
    object: assignedPlugin.optional(),
    objectAssist: pluginInfo.optional(),
    audio: assignedPlugin.optional(),
    face: assignedPlugin.optional(),
    licensePlate: assignedPlugin.optional(),

    ptz: assignedPlugin.optional(),
    battery: assignedPlugin.optional(),
    cameraController: pluginInfo.optional(),
    clip: assignedPlugin.optional(),
    faceEmbedder: assignedPlugin.optional(),
    personEmbedder: assignedPlugin.optional(),
    segmenter: assignedPlugin.optional(),

    classifier: assignedPlugin.array().optional(),

    light: assignedPlugin.array().optional(),
    siren: assignedPlugin.array().optional(),
    switch: assignedPlugin.array().optional(),
    outlet: assignedPlugin.array().optional(),
    securitySystem: assignedPlugin.array().optional(),
    contact: assignedPlugin.array().optional(),
    doorbell: assignedPlugin.array().optional(),
    lock: assignedPlugin.array().optional(),
    temperature: assignedPlugin.array().optional(),
    humidity: assignedPlugin.array().optional(),
    occupancy: assignedPlugin.array().optional(),
    smoke: assignedPlugin.array().optional(),
    leak: assignedPlugin.array().optional(),
    garage: assignedPlugin.array().optional(),
    cover: assignedPlugin.array().optional(),
    thermostat: assignedPlugin.array().optional(),
    fan: assignedPlugin.array().optional(),
    valve: assignedPlugin.array().optional(),
    scene: assignedPlugin.array().optional(),
    humidifier: assignedPlugin.array().optional(),
    airPurifier: assignedPlugin.array().optional(),
    waterHeater: assignedPlugin.array().optional(),
    vacuum: assignedPlugin.array().optional(),
    lawnMower: assignedPlugin.array().optional(),
    mediaPlayer: assignedPlugin.array().optional(),
    gas: assignedPlugin.array().optional(),
    carbonMonoxide: assignedPlugin.array().optional(),
    carbonDioxide: assignedPlugin.array().optional(),
    heat: assignedPlugin.array().optional(),
    cold: assignedPlugin.array().optional(),
    vibration: assignedPlugin.array().optional(),
    tamper: assignedPlugin.array().optional(),
    problem: assignedPlugin.array().optional(),
    power: assignedPlugin.array().optional(),
    illuminance: assignedPlugin.array().optional(),
    airQuality: assignedPlugin.array().optional(),
    presence: assignedPlugin.array().optional(),
    glassBreak: assignedPlugin.array().optional(),
    button: assignedPlugin.array().optional(),
    access: assignedPlugin.array().optional(),
    chime: assignedPlugin.array().optional(),
    display: assignedPlugin.array().optional(),

    hub: pluginInfo.array().optional(),
  })
  .strict();

export const streamingModeSchema: zod.ZodType<VideoStreamingMode> = zod.union([
  zod.literal('auto'),
  zod.literal('mse'),
  zod.literal('webrtc'),
  zod.literal('webrtc/tcp'),
]);

export const aspectRatioSchema: zod.ZodType<CameraAspectRatio> = zod
  .string()
  .regex(/^\d+(?:\.\d+)?:\d+(?:\.\d+)?$/, validationError('aspect_ratio'))
  .refine((value) => {
    const [w, h] = value.split(':').map(Number);
    return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0;
  }, validationError('aspect_ratio_positive'))
  .transform((value) => value as CameraAspectRatio);

export const frameWorkerDecoderSchema = zod
  .object({
    hardware: zod.enum(['auto', 'cpu', 'cuda', 'vaapi', 'qsv', 'videotoolbox', 'd3d11va', 'd3d12va', 'dxva2', 'vulkan', 'opencl', 'drm', 'rkmpp']).default('auto'),
    device: zod.string().trim().max(128).optional(),
  })
  .strict();

export const frameWorkerSettingsSchema = zod.object({
  mainStreamAnalysis: zod.boolean().default(false),
  decoder: frameWorkerDecoderSchema.optional(),
  workerDecoder: frameWorkerDecoderSchema
    .nullable()
    .transform((decoder) => decoder ?? undefined)
    .optional(),
});

export const cameraTypeSchema = zod.union([zod.literal('camera'), zod.literal('doorbell')]);

export const playbackSourceSchema = zod.union([zod.literal('auto'), zod.literal('high'), zod.literal('mid'), zod.literal('low')]);

export const playerFormatSchema = zod.union([zod.literal('picture'), zod.literal('16:9'), zod.literal('4:3')]);

export const activityModeSchema = zod.union([zod.literal('always-on'), zod.literal('activity'), zod.literal('standby')]);

export const interfaceSettingsSchema = zod.object({
  streamingMode: streamingModeSchema,
  streamingSource: streamingSourceSchema,
  playbackSource: playbackSourceSchema.default('auto'),
  activityMode: activityModeSchema.default('always-on'),
  aspectRatio: aspectRatioSchema,
  playerFormat: playerFormatSchema.optional(),
});

const cameraInfoText = zod.preprocess((value) => (typeof value === 'number' ? String(value) : value), zod.string().trim());

export const cameraInfoSchema = zod.object({
  model: cameraInfoText.optional(),
  manufacturer: cameraInfoText.optional(),
  hardware: cameraInfoText.optional(),
  serialNumber: cameraInfoText.optional(),
  firmwareVersion: cameraInfoText.optional(),
  supportUrl: cameraInfoText.optional(),
  power: zod.enum(['mains', 'battery']).optional(),
});

export const cameraPluginInfo = zod
  .object({
    id: zod.string(),
    name: zod.string().trim(),
  })
  .strict();

export const snapshotSettingsSchema = zod
  .object({
    mode: zod.enum(['interval', 'onView', 'onDemand']).default('interval'),
    interval: zod.number().min(10).max(3600).default(60),
    maxAge: zod.number().min(10).max(3600).default(60),
  })
  .strict();

export const exportSettingsSchema = zod
  .object({
    onvif: zod.boolean(),
    onvifPort: zod.number().int().min(1).max(65535).optional(),
    rtmp: zod.boolean(),
  })
  .strict();

export const DEFAULT_EXPORT_SETTINGS: zod.infer<typeof exportSettingsSchema> = { onvif: false, rtmp: true };

export const privacySchema = zod
  .object({
    enabled: zod.boolean(),
    pauseRecording: zod.boolean(),
    since: zod.number().int().positive().optional(),
    until: zod.number().int().positive().optional(),
  })
  .strict();

export const DEFAULT_PRIVACY: zod.infer<typeof privacySchema> = { enabled: false, pauseRecording: false };

const ONVIF_PORT_REQUIRED = { ...validationError('required'), path: ['onvifPort'] };

function hasOnvifPort(settings: { onvif?: boolean; onvifPort?: number }): boolean {
  return !settings.onvif || settings.onvifPort !== undefined;
}

export const createCameraBaseSchema = zod
  .object({
    _id: zod
      .string()
      .default(uuidv4())
      .transform(() => uuidv4()),
    nativeId: zod.string().trim().optional(),
    pluginInfo: cameraPluginInfo.optional(),
    disabled: zod.boolean().default(false),
    privacy: privacySchema.default(DEFAULT_PRIVACY),
    name: cameraNameSchema,
    room: zod.string().trim().min(1).default('Default'),
    roomId: zod.string().trim().min(1).nullable().default(null),
    type: cameraTypeSchema.default('camera'),
    isCloud: zod.boolean().default(false),
    snapshotSettings: snapshotSettingsSchema.default({
      mode: 'interval',
      interval: 60,
      maxAge: 60,
    }),
    info: cameraInfoSchema.default({
      model: 'IP Camera',
      manufacturer: 'camera.ui',
      hardware: 'Camera',
      serialNumber: 'Unknown',
      firmwareVersion: 'Unknown',
      supportUrl: 'Unknown',
    }),
    sources: inputSchema.array().superRefine(refineSources),
    plugins: pluginInfo.array().default([]),
    assignments: assignmentsSchema.default({}),
    interfaceSettings: interfaceSettingsSchema.default({
      streamingMode: 'auto',
      streamingSource: 'auto',
      playbackSource: 'auto',
      activityMode: 'always-on',
      aspectRatio: '16:9',
    }),
    zones: zoneConfigSchema.default(normalizeZones()),
    detectionSettings: detectionSettingsSchema.default({
      motion: {
        resolution: 'low',
        timeout: 30,
      },
      object: {
        confidences: {
          person: 0.5,
          vehicle: 0.5,
          animal: 0.5,
        },
        suppressStatic: true,
        timeout: 15,
      },
      audio: {
        minDecibels: -40,
        timeout: 30,
        confidence: 0.7,
        labels: [...DEFAULT_AUDIO_LABELS],
      },
      face: {
        confidence: 0.5,
        matchSensitivity: 'balanced',
      },
      licensePlate: {
        confidence: 0.3,
        ocrConfidence: 0.9,
        minLength: 4,
      },
      sensor: {
        timeout: 30,
        triggers: [],
      },
      cascadeDetection: true,
      cascadeTimeout: 10,
      snooze: false,
    }),
    ptzAutotrack: ptzAutotrackSettingsSchema.default(DEFAULT_PTZ_AUTOTRACK_SETTINGS),
    recordingSettings: recordingSettingsSchema.default(DEFAULT_RECORDING_SETTINGS),
    exportSettings: exportSettingsSchema.refine(hasOnvifPort, ONVIF_PORT_REQUIRED).default(DEFAULT_EXPORT_SETTINGS),
    notificationSettings: notificationSettingsSchema.default(DEFAULT_NOTIFICATION_SETTINGS),
    frameWorkerSettings: frameWorkerSettingsSchema.default({
      mainStreamAnalysis: false,
    }),
  })
  .strict();

export function defaultCameraSettings(): Omit<zod.output<typeof createCameraBaseSchema>, '_id' | 'name' | 'sources' | 'nativeId' | 'pluginInfo'> {
  const parsed = createCameraBaseSchema.parse({
    name: 'default',
    sources: [{ name: 'default', role: 'high-resolution', urls: ['rtsp://localhost'] }],
  });
  const { _id, name, sources, nativeId, pluginInfo, ...defaults } = parsed;
  return defaults;
}

export interface CameraPresets {
  activityMode: CameraActivityMode;
  snapshotMode: zod.output<typeof snapshotSettingsSchema>['mode'];
  recordingMode: RecordingMode;
  keepConnected: boolean;
}

export function cameraPresets(power: CameraPower | undefined, isCloud: boolean): CameraPresets {
  if (power === 'battery') {
    return { activityMode: 'standby', snapshotMode: 'onDemand', recordingMode: 'adhoc', keepConnected: false };
  }
  if (isCloud) {
    return { activityMode: 'standby', snapshotMode: 'onView', recordingMode: 'adhoc', keepConnected: false };
  }
  return { activityMode: 'always-on', snapshotMode: 'interval', recordingMode: 'continuous', keepConnected: true };
}

function keptOffRtmp(sources: { role: string; rtmpDisabled?: boolean }[]): boolean {
  return sources.some((source) => source.role !== 'snapshot' && source.rtmpDisabled === true);
}

function withoutRtmpFlag<T extends { rtmpDisabled?: boolean }>(sources: T[]): Omit<T, 'rtmpDisabled'>[] {
  return sources.map(({ rtmpDisabled: _rtmpDisabled, ...source }) => source);
}

export const createCameraSchema = createCameraBaseSchema.transform(({ sources, ...rest }) => {
  const data = { ...rest, sources: withoutRtmpFlag(sources), ...(keptOffRtmp(sources) && { exportSettings: { ...rest.exportSettings, rtmp: false } }) };
  const allUrls = data.sources.flatMap((source) => source.urls);

  if (data.isCloud || hasCloudProtocol(allUrls)) {
    return {
      ...data,
      isCloud: true,
    };
  }

  return {
    ...data,
  };
});

export const patchCameraSchema = zod
  .object({
    disabled: zod.boolean().optional(),
    privacy: privacySchema.partial().optional(),
    type: cameraTypeSchema.optional(),
    name: cameraNameSchema.optional(),
    room: zod.string().trim().min(1).optional(),
    roomId: zod.string().trim().min(1).nullable().optional(),
    isCloud: zod.boolean().optional(),
    snapshotSettings: partialWithoutDefaults(snapshotSettingsSchema).optional(),
    info: cameraInfoSchema.partial().optional(),
    sources: patchInputSchema.array().superRefine(refineSources).optional(),
    plugins: pluginInfo.array().optional(),
    assignments: assignmentsSchema.partial().optional(),
    interfaceSettings: partialWithoutDefaults(interfaceSettingsSchema).optional(),
    zones: zoneConfigSchema.optional(),
    detectionSettings: partialWithoutDefaults(detectionSettingsSchema).optional(),
    ptzAutotrack: partialWithoutDefaults(ptzAutotrackSettingsSchema).optional(),
    recordingSettings: partialWithoutDefaults(recordingSettingsSchema).optional(),
    exportSettings: exportSettingsSchema.partial().refine(hasOnvifPort, ONVIF_PORT_REQUIRED).optional(),
    notificationSettings: partialWithoutDefaults(notificationSettingsSchema).optional(),
    frameWorkerSettings: partialWithoutDefaults(frameWorkerSettingsSchema).optional(),
  })
  .strict()
  .transform(({ sources, ...data }) => {
    if (!sources) return data;

    const patch = { ...data, sources: withoutRtmpFlag(sources), ...(keptOffRtmp(sources) && { exportSettings: { ...data.exportSettings, rtmp: false } }) };
    const allUrls = patch.sources.flatMap((source) => source.urls);
    return data.isCloud === true || hasCloudProtocol(allUrls) ? { ...patch, isCloud: true } : patch;
  });

export const previewCameraSchema = zod
  .object({
    url: zod
      .string()
      .trim()
      .refine((v) => !/^\s*(exec|echo|expr):/i.test(v), 'Command-execution stream sources are not allowed'),
  })
  .strict();

export const cameraParamsSchema = zod.object({
  cameraname: zod.string(),
});

export const cameraSourceParamsSchema = zod.object({
  cameraname: zod.string(),
  sourcename: zod.string(),
});

export const streamParamsSchema = zod.object({
  cameraid: zod.string(),
  sourcename: zod.string(),
});

export const streamQuerySchema = zod.object({
  token: zod.string().optional(),
});

export const cameraPluginParamsSchema = zod.object({
  cameraname: zod.string(),
  pluginname: zod.string(),
});

export const scopedPluginParamsSchema = zod.object({
  cameraname: zod.string(),
  scope: zod.string(),
  pluginname: zod.string(),
});

export const cameraSensorConfigParamsSchema = zod.object({
  cameraname: zod.string(),
  pluginname: zod.string(),
  sensorId: zod.string(),
});

export const scopedSensorParamsSchema = zod.object({
  cameraname: zod.string(),
  scope: zod.string(),
  pluginname: zod.string(),
  sensorId: zod.string(),
});

export const extensionTypeQuerySchema = zod.object({
  type: zod.string().optional(),
});

export const cameraSensorUseParamsSchema = zod.object({
  cameraname: zod.string(),
  sensorId: zod.string(),
});

export const cameraSensorUseSchema = zod.object({
  inUse: zod.boolean(),
});

export const probeQuerySchema = zod.object({
  video: zod.coerce.boolean().optional(),
  audio: zod.coerce.boolean().optional(),
  microphone: zod.coerce.boolean().optional(),
  refresh: zod.coerce.boolean().optional(),
});

export const snapshotQuerySchema = zod.object({
  forceNew: zod.coerce.boolean().optional(),
  width: zod.coerce.number().int().min(16).max(8192).optional(),
  height: zod.coerce.number().int().min(16).max(8192).optional(),
});

export const bulkPatchCamerasSchema = zod.object({
  cameranames: zod.array(zod.string().min(1)).min(1).max(1000),
  cameraData: zod
    .object({
      disabled: zod.boolean().optional(),
      privacy: zod.object({ enabled: zod.boolean(), pauseRecording: zod.boolean().optional(), until: zod.number().int().positive().optional() }).optional(),
      detectionSettings: zod.object({ snooze: zod.boolean(), snoozeUntil: zod.number().int().positive().optional() }).optional(),
      recordingSettings: zod
        .object({ enabled: zod.boolean().optional(), paused: zod.boolean().optional(), pausedUntil: zod.number().int().positive().optional() })
        .refine((data) => data.enabled !== undefined || data.paused !== undefined, { error: 'Nothing to update' })
        .optional(),
    })
    .refine((data) => data.disabled !== undefined || data.privacy !== undefined || data.detectionSettings !== undefined || data.recordingSettings !== undefined, {
      error: 'Nothing to update',
    }),
});

export const bulkDeleteCamerasSchema = zod.object({
  cameranames: zod.array(zod.string().min(1)).min(1).max(1000),
});

export type PreviewCameraInput = zod.output<typeof previewCameraSchema>;
export type CreateCameraInput = zod.output<typeof createCameraSchema>;
export type PatchCameraInput = zod.output<typeof patchCameraSchema>;
export type BulkPatchCamerasInput = zod.output<typeof bulkPatchCamerasSchema>;
export type BulkDeleteCamerasInput = zod.output<typeof bulkDeleteCamerasSchema>;
export type SnapshotQueryInput = zod.output<typeof snapshotQuerySchema>;
export type ProbeQueryInput = zod.output<typeof probeQuerySchema>;
export type ExtensionTypeQueryInput = zod.output<typeof extensionTypeQuerySchema>;
export type ScopedSensorParamsInput = zod.output<typeof scopedSensorParamsSchema>;
export type SensorParamsInput = zod.output<typeof cameraSensorConfigParamsSchema>;
export type CameraPluginParamsInput = zod.output<typeof cameraPluginParamsSchema>;
export type ScopedPluginParamsInput = zod.output<typeof scopedPluginParamsSchema>;
export type StreamParamsInput = zod.output<typeof streamParamsSchema>;
export type StreamQueryInput = zod.output<typeof streamQuerySchema>;
export type CameraSourceParamsInput = zod.output<typeof cameraSourceParamsSchema>;
export type CameraParamsInput = zod.output<typeof cameraParamsSchema>;
