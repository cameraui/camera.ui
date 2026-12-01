import { cameraPresets, defaultCameraSettings, hasCloudProtocol } from '../api/schemas/cameras.schema.js';

import type { CameraConfig } from '@camera.ui/sdk';
import type * as zod from 'zod';
import type { createCameraSchema } from '../api/schemas/cameras.schema.js';

export function adoptedCameraInput(config: CameraConfig): zod.input<typeof createCameraSchema> {
  const { name, nativeId, disabled, info, type } = config;
  const sources = config.sources.map((source) => ({ ...source, urls: source.urls?.length ? source.urls : ['cui://127.0.0.1'] }));
  const isCloud = Boolean(config.isCloud) || hasCloudProtocol(sources.flatMap((source) => source.urls));
  const presets = cameraPresets(info?.power, isCloud);
  const defaults = defaultCameraSettings();

  return {
    name,
    nativeId,
    isCloud,
    disabled,
    info,
    type,
    sources: sources.map((source) => ({ ...source, hotMode: source.hotMode ?? presets.keepConnected, preload: source.preload ?? presets.keepConnected })),
    snapshotSettings: { ...defaults.snapshotSettings, mode: presets.snapshotMode },
    interfaceSettings: { ...defaults.interfaceSettings, activityMode: presets.activityMode },
    recordingSettings: { ...defaults.recordingSettings, mode: presets.recordingMode },
  };
}
