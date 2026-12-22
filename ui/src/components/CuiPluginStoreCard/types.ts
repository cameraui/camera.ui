import type { CameraUiPlugin } from '@shared/types';

export interface CuiPluginStoreCardProps {
  plugin: CameraUiPlugin;
  inProgress?: boolean;
  selectable?: boolean;
  selected?: boolean;
}

export interface CuiPluginStoreCardEmits {
  open: [plugin: CameraUiPlugin];
  install: [plugin: CameraUiPlugin];
  select: [plugin: CameraUiPlugin];
}
