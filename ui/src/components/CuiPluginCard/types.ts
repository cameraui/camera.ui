import type { CameraUiPlugin, PluginsProgress } from '@shared/types';

export const PLUGIN_CARD_SIZE = {
  HEIGHT: 220,
};

export interface CuiPluginCardProps {
  plugin: CameraUiPlugin;
  selectionMode?: boolean;
  selected?: boolean;
}

export interface CuiPluginInstallProps {
  install: PluginsProgress;
}

export type PluginEntry = Partial<CameraUiPlugin> & { pluginName: string; install?: PluginsProgress };

export interface CuiPluginCardEmits {
  select: [];
  startSelection: [];
}

export interface CuiPluginOAuthButtonProps {
  pluginName: string;
  routeTo?: string;
}
