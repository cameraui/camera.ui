import { APP_SERVER_NAME } from '@camera.ui/common/utils';

import { inject } from '../../container.js';
import { ConfigService } from '../../services/config/index.js';
import { checkForUpdate } from '../../utils/npm/index.js';

import type { UpdateCheckResult } from '../../utils/npm/index.js';
import type { CameraUiPlugin } from '../types/index.js';

export function serverUpdateState(): Promise<UpdateCheckResult> {
  return checkForUpdate(APP_SERVER_NAME, ConfigService.VERSION, 'beta', inject('configService').config.betaUpdates ?? false);
}

export function pluginUpdateState({ pluginName, installedVersion }: Pick<CameraUiPlugin, 'pluginName' | 'installedVersion'>): Promise<UpdateCheckResult> {
  return checkForUpdate(pluginName, installedVersion ?? '0.0.0', 'beta', inject('configService').config.plugins.betaVersions ?? false);
}

export function isOffered({ updateAvailable, betaUpdateAvailable, latestVersion }: UpdateCheckResult, version: string): boolean {
  return version === latestVersion ? updateAvailable || betaUpdateAvailable : version === 'latest' && updateAvailable;
}
