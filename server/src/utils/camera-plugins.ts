import { checkProtocolCompat } from './engines.js';
import { getCatalog } from './plugin-registry/index.js';

import type { SetupPlugin } from '../api/types/index.js';
import type { CatalogEntry } from './plugin-registry/index.js';

const KNOWN_CAMERA_PLUGINS: SetupPlugin[] = [
  { pluginName: '@camera.ui/camera-ui-eufy', displayName: 'Eufy' },
  { pluginName: '@camera.ui/camera-ui-nest', displayName: 'Google Nest' },
  { pluginName: '@camera.ui/camera-ui-onvif', displayName: 'Onvif' },
  { pluginName: '@camera.ui/camera-ui-reolink', displayName: 'Reolink' },
  { pluginName: '@camera.ui/camera-ui-ring', displayName: 'Ring' },
  { pluginName: '@camera.ui/camera-ui-tuya', displayName: 'Tuya' },
  { pluginName: '@camera.ui/camera-ui-unifi-protect', displayName: 'UniFi Protect' },
  { pluginName: '@camera.ui/camera-ui-wyze', displayName: 'Wyze' },
];

export function cameraPluginsIn(catalog: Record<string, CatalogEntry>): SetupPlugin[] {
  const plugins = Object.entries(catalog)
    .filter(([name, entry]) => name.startsWith('@camera.ui/') && entry.category === 'camera-source' && checkProtocolCompat(entry.protocolLevel) !== 'serverTooOld')
    .map(([pluginName, entry]) => ({ pluginName, displayName: entry.displayName ?? pluginName }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
  return plugins.length ? plugins : KNOWN_CAMERA_PLUGINS;
}

export async function cameraPlugins(): Promise<SetupPlugin[]> {
  return cameraPluginsIn(await getCatalog());
}
