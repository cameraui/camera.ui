import { canCreateCameras, canProvideSensorsToAnyCameras, isHub, PluginRole, SensorType } from '@camera.ui/sdk';

import type { PluginContract } from '@camera.ui/sdk';
import type { CameraUiPlugin } from '@shared/types';

const BASE_DETECTION_TYPES = [SensorType.Motion, SensorType.Object, SensorType.Audio];

export function canJoinCamera(contract: PluginContract): boolean {
  if (canCreateCameras(contract) && !canProvideSensorsToAnyCameras(contract)) return false;
  return contract.provides.length > 0 || contract.consumes.length > 0 || isHub(contract);
}

export function suggestedPlugins(plugins: CameraUiPlugin[], owner: CameraUiPlugin | undefined, cameraCount: (pluginId: string) => number): CameraUiPlugin[] {
  const covered = new Set<SensorType>(owner?.contract.provides);
  const suggested: CameraUiPlugin[] = [];

  for (const plugin of plugins.toSorted((a, b) => cameraCount(b.id) - cameraCount(a.id))) {
    if (plugin.contract.role !== PluginRole.SensorProvider) continue;
    if (!BASE_DETECTION_TYPES.some((type) => plugin.contract.provides.includes(type) && !covered.has(type))) continue;

    suggested.push(plugin);
    plugin.contract.provides.forEach((type) => covered.add(type));
  }

  return suggested;
}
