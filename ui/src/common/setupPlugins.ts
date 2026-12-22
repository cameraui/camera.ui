import type { SetupPlugin } from '@shared/types';

export const ONVIF_PLUGIN: SetupPlugin = { pluginName: '@camera.ui/camera-ui-onvif', displayName: 'Onvif' };
export const MOTION_PLUGIN: SetupPlugin = { pluginName: '@camera.ui/camera-ui-rust-motion', displayName: 'Rust Motion' };
export const AUDIO_PLUGIN: SetupPlugin = { pluginName: '@camera.ui/camera-ui-audio-yamnet', displayName: 'YAMNet' };
export const HOMEKIT_PLUGIN: SetupPlugin = { pluginName: '@camera.ui/camera-ui-homekit', displayName: 'HomeKit' };
export const HOME_ASSISTANT_PLUGIN: SetupPlugin = { pluginName: '@camera.ui/camera-ui-homeassistant', displayName: 'Home Assistant' };

export function hasPlugin(plugins: SetupPlugin[], pluginName: string): boolean {
  return plugins.some((plugin) => plugin.pluginName === pluginName);
}

export function togglePlugin(plugins: SetupPlugin[], { pluginName, displayName }: SetupPlugin): SetupPlugin[] {
  return hasPlugin(plugins, pluginName) ? plugins.filter((plugin) => plugin.pluginName !== pluginName) : [...plugins, { pluginName, displayName }];
}
