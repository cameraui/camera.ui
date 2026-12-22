import { IS_DOCKER, IS_ELECTRON, IS_HA } from '@camera.ui/common/utils';
import { release } from 'node:os';

export type InstallKind = 'electron' | 'ha' | 'proxmox' | 'docker' | 'native';

export function installKind(): InstallKind {
  if (IS_ELECTRON) return 'electron';
  if (IS_HA || process.env.SUPERVISOR_TOKEN) return 'ha';
  if (!IS_DOCKER) return 'native';
  // a container shares the kernel of its host
  return release().includes('-pve') ? 'proxmox' : 'docker';
}
