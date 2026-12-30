import { isOutdatedNvr, NVR_PLUGIN_NAMES } from '../plugins/nvrNames.js';

import type { ServerRight } from '@camera.ui/sdk';
import type { Plugin } from '../plugins/plugin.js';

export function pluginSettingsRight(pluginName: string | undefined, level: 'read' | 'write'): ServerRight {
  return pluginName !== undefined && NVR_PLUGIN_NAMES.includes(pluginName) ? `recording_settings:${level}` : `plugins:${level}`;
}

export function nvrNamesRights({ worker, info }: Pick<Plugin, 'worker' | 'info'>): boolean {
  if (worker.methodAccess) return true;
  return !worker.isRunning() && !isOutdatedNvr(info.installedVersion);
}
