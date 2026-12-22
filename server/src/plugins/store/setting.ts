import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { decodeEnvelope } from './envelope.js';
import { STORE_FILE_NAME } from './pluginStoreFile.js';

export const CONFIG_STORE_DIR = 'volume';

export async function readPluginSetting(storagePath: string, key: string): Promise<string | undefined> {
  try {
    const value = decodeEnvelope(await readFile(join(storagePath, CONFIG_STORE_DIR, STORE_FILE_NAME))).plugin?.[key];
    return typeof value === 'string' ? value : undefined;
  } catch {
    return undefined;
  }
}
