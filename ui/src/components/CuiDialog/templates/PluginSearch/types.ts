import type { CameraUiPlugin } from '@shared/types';

export interface PluginSearchProps {
  selected?: string[];
}

export interface PluginSearchEmits {
  select: [plugin: CameraUiPlugin];
}
