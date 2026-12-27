import DetectionIcon from '~icons/mdi/motion-sensor';
import CameraSourceIcon from '~icons/mdi/cctv';
import NotificationIcon from '~icons/mdi/bell-ring';
import RecordingIcon from '~icons/mdi/record-rec';
import AutomationIcon from '~icons/mdi/robot';
import AiModelIcon from '~icons/mdi/brain';
import UtilityIcon from '~icons/mdi/tools';
import OtherIcon from '~icons/mdi/puzzle';

import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { Component } from 'vue';

export type PluginCategory = 'detection' | 'camera-source' | 'notification' | 'recording' | 'automation' | 'ai-model' | 'utility' | 'other';

export interface CuiPluginCategoryChipProps {
  category?: string;
}

export interface CategoryMeta {
  icon: Component;
  labelKey: InterfaceKey;
}

export const PLUGIN_CATEGORY_META: Record<PluginCategory, CategoryMeta> = {
  detection: { icon: DetectionIcon, labelKey: 'plugins.category.detection' },
  'camera-source': { icon: CameraSourceIcon, labelKey: 'plugins.category.camera-source' },
  notification: { icon: NotificationIcon, labelKey: 'plugins.category.notification' },
  recording: { icon: RecordingIcon, labelKey: 'plugins.category.recording' },
  automation: { icon: AutomationIcon, labelKey: 'plugins.category.automation' },
  'ai-model': { icon: AiModelIcon, labelKey: 'plugins.category.ai-model' },
  utility: { icon: UtilityIcon, labelKey: 'plugins.category.utility' },
  other: { icon: OtherIcon, labelKey: 'plugins.category.other' },
};

export const PLUGIN_CATEGORY_ORDER: PluginCategory[] = ['detection', 'camera-source', 'notification', 'recording', 'automation', 'ai-model', 'utility', 'other'];

export function getCategoryMeta(category?: string): CategoryMeta {
  if (category && category in PLUGIN_CATEGORY_META) {
    return PLUGIN_CATEGORY_META[category as PluginCategory];
  }
  return PLUGIN_CATEGORY_META.other;
}
