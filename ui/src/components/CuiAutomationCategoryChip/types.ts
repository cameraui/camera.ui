import NotificationIcon from '~icons/mdi/bell-ring';
import RecordingIcon from '~icons/mdi/record-rec';
import PresenceIcon from '~icons/mdi/map-marker-radius';
import DetectionIcon from '~icons/mdi/motion-sensor';
import ScheduleIcon from '~icons/mdi/calendar-clock';
import WebhookIcon from '~icons/mdi/webhook';
import MqttIcon from '~icons/mdi/transit-connection-variant';
import SceneIcon from '~icons/mdi/movie-open';
import UtilityIcon from '~icons/mdi/tools';
import OtherIcon from '~icons/mdi/puzzle';

import type { Component } from 'vue';

export type AutomationCategory = 'notification' | 'recording' | 'presence' | 'detection' | 'schedule' | 'webhook' | 'mqtt' | 'scene' | 'utility' | 'other';

export interface CuiAutomationCategoryChipProps {
  category?: string;
}

export const AUTOMATION_CATEGORY_ICONS: Record<AutomationCategory, Component> = {
  notification: NotificationIcon,
  recording: RecordingIcon,
  presence: PresenceIcon,
  detection: DetectionIcon,
  schedule: ScheduleIcon,
  webhook: WebhookIcon,
  mqtt: MqttIcon,
  scene: SceneIcon,
  utility: UtilityIcon,
  other: OtherIcon,
};

export const AUTOMATION_CATEGORY_ORDER: AutomationCategory[] = [
  'notification',
  'recording',
  'presence',
  'detection',
  'schedule',
  'webhook',
  'mqtt',
  'scene',
  'utility',
  'other',
];

export function knownCategory(category?: string): AutomationCategory {
  return category && category in AUTOMATION_CATEGORY_ICONS ? (category as AutomationCategory) : 'other';
}
