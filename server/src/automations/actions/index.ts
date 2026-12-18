import { actionAssistant } from './assistant.js';
import { actionAutomation } from './automation.js';
import { actionCameraControl } from './cameraControl.js';
import { actionDelay } from './delay.js';
import { actionHttp } from './http.js';
import { actionMqtt } from './mqtt.js';
import { actionNotification } from './notification.js';
import { actionNotificationControl } from './notificationControl.js';
import { actionPlugin } from './plugin.js';
import { actionRecord } from './record.js';
import { actionSensor } from './sensor.js';
import { actionSnapshot } from './snapshot.js';
import { actionVariable } from './variable.js';

import type { ActionHandler } from './types.js';

export const ACTION_HANDLERS: Record<string, ActionHandler> = {
  'action-snapshot': actionSnapshot,
  'action-sensor': actionSensor,
  'action-notification': actionNotification,
  'action-notification-control': actionNotificationControl,
  'action-http': actionHttp,
  'action-mqtt': actionMqtt,
  'action-delay': actionDelay,
  'action-variable': actionVariable,
  'action-plugin': actionPlugin,
  'action-camera-control': actionCameraControl,
  'action-record': actionRecord,
  'action-assistant': actionAssistant,
  'action-automation': actionAutomation,
};

export { clearCachedPluginCall } from './plugin.js';
export type { ActionContext, ActionHandler } from './types.js';
