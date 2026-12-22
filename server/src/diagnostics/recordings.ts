import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { readPluginSetting } from '../plugins/store/setting.js';

export async function recordingsPath(dataPath: string, pluginName: string): Promise<string | undefined> {
  const storagePath = join(dataPath, 'plugins', 'storage', pluginName);
  if (!existsSync(storagePath)) return undefined;

  const chosen = [await readPluginSetting(storagePath, 'storagePath'), process.env.CAMERAUI_PLUGIN_NVR_STORAGE_PATH].find(Boolean);
  if (chosen) return chosen;
  const own = join(storagePath, 'recordings');
  return existsSync(own) ? own : undefined;
}
