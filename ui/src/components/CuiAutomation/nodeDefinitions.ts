import SensorIcon from '~icons/mdi/access-point';
import NotificationControlIcon from '~icons/mdi/bell-cog-outline';
import NotificationIcon from '~icons/mdi/bell-outline';
import AutomationIcon from '~icons/mdi/call-split';
import CameraIcon from '~icons/mdi/camera';
import CameraControlIcon from '~icons/mdi/camera-control';
import TimeRangeIcon from '~icons/mdi/clock-check-outline';
import WaitIcon from '~icons/mdi/clock-fast';
import ClockIcon from '~icons/mdi/clock-outline';
import CodeBracesIcon from '~icons/mdi/code-braces';
import CogIcon from '~icons/mdi/cog-outline';
import OutputIcon from '~icons/mdi/export-variant';
import FlashIcon from '~icons/mdi/flash';
import HandIcon from '~icons/mdi/gesture-tap';
import ImageIcon from '~icons/mdi/image-outline';
import CooldownIcon from '~icons/mdi/kettle-steam-outline';
import LightbulbIcon from '~icons/mdi/lightbulb-outline';
import MapPinIcon from '~icons/mdi/map-marker-radius';
import PluginIcon from '~icons/mdi/puzzle-outline';
import RecordIcon from '~icons/mdi/record-rec';
import AssistantIcon from '~icons/mdi/robot-outline';
import GitBranchIcon from '~icons/mdi/source-branch';
import SunIcon from '~icons/mdi/weather-sunset';
import TimerIcon from '~icons/mdi/timer-sand';
import MqttIcon from '~icons/mdi/transit-connection-variant';
import VariableIcon from '~icons/mdi/variable';
import HttpIcon from '~icons/mdi/web';
import WebhookIcon from '~icons/mdi/webhook';

import { DEFAULT_LOCK_DAYS, DEFAULT_RECORD_MINUTES } from '@/components/CuiDialog/templates/RecordOnRequest/types.js';

import type { NodeDefinition } from './types.js';

export const NODE_DEFINITIONS: NodeDefinition[] = [
  {
    type: 'trigger-detection',
    category: 'trigger',
    labelKey: 'automation_triggers.detection.title',
    descriptionKey: 'automation_triggers.detection.description',
    icon: FlashIcon,
    color: '#22c55e',
    rights: ['events:read', 'live:read'],
    defaults: {
      type: 'trigger-detection',
      cameraIds: [],
      eventPhase: ['start'],
      detectionLabels: [],
      confidenceThreshold: 0,
      audioLabels: [],
      faceFilter: [],
      licensePlateFilter: [],
      classifierFilter: [],
    },
  },
  {
    type: 'trigger-sensor',
    category: 'trigger',
    labelKey: 'automation_triggers.sensor.title',
    descriptionKey: 'automation_triggers.sensor.description',
    icon: SensorIcon,
    color: '#22c55e',
    defaults: { type: 'trigger-sensor', sensorId: '', sensorType: '', properties: [] },
  },
  {
    type: 'trigger-schedule',
    category: 'trigger',
    labelKey: 'automation_triggers.schedule.title',
    descriptionKey: 'automation_triggers.schedule.description',
    icon: ClockIcon,
    color: '#22c55e',
    defaults: { type: 'trigger-schedule', cron: '0 * * * *' },
  },
  {
    type: 'trigger-webhook',
    category: 'trigger',
    labelKey: 'automation_triggers.webhook.title',
    descriptionKey: 'automation_triggers.webhook.description',
    icon: WebhookIcon,
    color: '#22c55e',
    rights: ['automations_web:write'],
    defaults: { type: 'trigger-webhook', webhookId: '' },
  },
  {
    type: 'trigger-mqtt',
    category: 'trigger',
    labelKey: 'automation_triggers.mqtt.title',
    descriptionKey: 'automation_triggers.mqtt.description',
    icon: MqttIcon,
    color: '#22c55e',
    rights: ['mqtt:read'],
    defaults: { type: 'trigger-mqtt', topic: '', matchMode: 'any', payloadFilter: '', jsonPath: '', jsonValue: '' },
  },
  {
    type: 'trigger-system',
    category: 'trigger',
    labelKey: 'automation_triggers.system.title',
    descriptionKey: 'automation_triggers.system.description',
    icon: CogIcon,
    color: '#22c55e',
    defaults: { type: 'trigger-system', category: 'system', eventType: '', targetId: '' },
  },
  {
    type: 'trigger-manual',
    category: 'trigger',
    labelKey: 'automation_triggers.manual.title',
    descriptionKey: 'automation_triggers.manual.description',
    icon: HandIcon,
    color: '#22c55e',
    defaults: { type: 'trigger-manual' },
  },
  {
    type: 'trigger-geofence',
    category: 'trigger',
    labelKey: 'automation_triggers.geofence.title',
    descriptionKey: 'automation_triggers.geofence.description',
    icon: MapPinIcon,
    color: '#22c55e',
    defaults: { type: 'trigger-geofence', geofenceId: '', zoneName: '', latitude: 0, longitude: 0, radius: 200, event: 'both', users: [] },
  },
  {
    type: 'trigger-sun',
    category: 'trigger',
    labelKey: 'automation_triggers.sun.title',
    descriptionKey: 'automation_triggers.sun.description',
    icon: SunIcon,
    color: '#22c55e',
    defaults: { type: 'trigger-sun', event: 'sunset', offsetMinutes: 0 },
  },
  {
    type: 'condition-ifelse',
    category: 'condition',
    labelKey: 'automation_conditions.if_else.title',
    descriptionKey: 'automation_conditions.if_else.description',
    icon: GitBranchIcon,
    color: '#f59e0b',
    defaults: { type: 'condition-ifelse', leftOperand: '', operator: '==', rightOperand: '' },
  },
  {
    type: 'condition-switch',
    category: 'condition',
    labelKey: 'automation_conditions.switch.title',
    descriptionKey: 'automation_conditions.switch.description',
    icon: CodeBracesIcon,
    color: '#f59e0b',
    defaults: { type: 'condition-switch', variable: '', cases: [] },
  },
  {
    type: 'condition-sensorstate',
    category: 'condition',
    labelKey: 'automation_conditions.sensor.title',
    descriptionKey: 'automation_conditions.sensor.description',
    icon: SensorIcon,
    color: '#f59e0b',
    defaults: { type: 'condition-sensorstate', sensorId: '', sensorType: '', conditions: [], logic: 'AND' },
  },
  {
    type: 'condition-time',
    category: 'condition',
    labelKey: 'automation_conditions.time.title',
    descriptionKey: 'automation_conditions.time.description',
    icon: TimeRangeIcon,
    color: '#f59e0b',
    defaults: { type: 'condition-time', startTime: '08:00', endTime: '18:00', days: [] },
  },
  {
    type: 'condition-wait',
    category: 'condition',
    labelKey: 'automation_conditions.wait.title',
    descriptionKey: 'automation_conditions.wait.description',
    icon: WaitIcon,
    color: '#f59e0b',
    defaults: {
      type: 'condition-wait',
      waitFor: 'sensor',
      timeoutMs: 300_000,
      sensorId: '',
      sensorType: '',
      property: '',
      value: '',
      cameraIds: [],
      detectionLabels: [],
      confidenceThreshold: 0,
      faceFilter: [],
      licensePlateFilter: [],
      audioLabels: [],
    },
  },
  {
    type: 'condition-cooldown',
    category: 'condition',
    labelKey: 'automation_conditions.cooldown.title',
    descriptionKey: 'automation_conditions.cooldown.description',
    icon: CooldownIcon,
    color: '#f59e0b',
    defaults: { type: 'condition-cooldown', periodMs: 900_000, key: '' },
  },
  {
    type: 'action-snapshot',
    category: 'action',
    labelKey: 'automation_actions.snapshot.title',
    descriptionKey: 'automation_actions.snapshot.description',
    icon: CameraIcon,
    color: '#3b82f6',
    rights: ['live:read'],
    defaults: { type: 'action-snapshot', cameraId: '', forceNew: true },
    supportsRepeat: true,
  },
  {
    type: 'action-sensor',
    category: 'action',
    labelKey: 'automation_actions.sensor.title',
    descriptionKey: 'automation_actions.sensor.description',
    icon: LightbulbIcon,
    color: '#3b82f6',
    defaults: { type: 'action-sensor', sensorId: '', sensorType: '', properties: [] },
  },
  {
    type: 'action-notification',
    category: 'action',
    labelKey: 'automation_actions.notification.title',
    descriptionKey: 'automation_actions.notification.description',
    icon: NotificationIcon,
    color: '#3b82f6',
    defaults: { type: 'action-notification', title: '', body: '', severity: 'info', deepLink: '', targets: [] },
  },
  {
    type: 'action-assistant',
    category: 'action',
    labelKey: 'automation_actions.assistant.title',
    descriptionKey: 'automation_actions.assistant.description',
    icon: AssistantIcon,
    color: '#3b82f6',
    rights: ['assistant:write'],
    defaults: { type: 'action-assistant', user: '', prompt: '', image: '', deliver: 'push', title: '' },
  },
  {
    type: 'action-notification-control',
    category: 'action',
    labelKey: 'automation_actions.mute.title',
    descriptionKey: 'automation_actions.mute.description',
    icon: NotificationControlIcon,
    color: '#3b82f6',
    defaults: { type: 'action-notification-control', mode: 'disable', scope: 'global', userId: '', cameraId: '' },
  },
  {
    type: 'action-http',
    category: 'action',
    labelKey: 'automation_actions.http.title',
    descriptionKey: 'automation_actions.http.description',
    icon: HttpIcon,
    color: '#3b82f6',
    rights: ['automations_web:write'],
    defaults: { type: 'action-http', url: '', method: 'POST', headers: {}, body: '' },
    supportsRepeat: true,
  },
  {
    type: 'action-mqtt',
    category: 'action',
    labelKey: 'automation_actions.mqtt.title',
    descriptionKey: 'automation_actions.mqtt.description',
    icon: MqttIcon,
    color: '#3b82f6',
    rights: ['mqtt:write'],
    defaults: { type: 'action-mqtt', topic: '', payload: '', retain: false },
    supportsRepeat: true,
  },
  {
    type: 'action-delay',
    category: 'action',
    labelKey: 'automation_actions.delay.title',
    descriptionKey: 'automation_actions.delay.description',
    icon: TimerIcon,
    color: '#3b82f6',
    defaults: { type: 'action-delay', duration: 5, unit: 'seconds' },
  },
  {
    type: 'action-variable',
    category: 'action',
    labelKey: 'automation_actions.variable.title',
    descriptionKey: 'automation_actions.variable.description',
    icon: VariableIcon,
    color: '#3b82f6',
    defaults: { type: 'action-variable', variableName: '', operator: '=', value: '', scope: 'run' },
  },
  {
    type: 'action-automation',
    category: 'action',
    labelKey: 'automation_actions.automation.title',
    descriptionKey: 'automation_actions.automation.description',
    icon: AutomationIcon,
    color: '#3b82f6',
    defaults: { type: 'action-automation', automationId: '', mode: 'run', wait: false, inputs: [] },
  },
  {
    type: 'action-plugin',
    category: 'action',
    labelKey: 'automation_actions.plugin.title',
    descriptionKey: 'automation_actions.plugin.description',
    icon: PluginIcon,
    color: '#3b82f6',
    rights: ['analysis:read'],
    defaults: { type: 'action-plugin', pluginName: '', pluginInterface: '', method: '', params: {}, config: {} },
    supportsRepeat: true,
  },
  {
    type: 'action-camera-control',
    category: 'action',
    labelKey: 'automation_actions.camera.title',
    descriptionKey: 'automation_actions.camera.description',
    icon: CameraControlIcon,
    color: '#3b82f6',
    rights: ['settings:write', 'privacy:write'],
    defaults: { type: 'action-camera-control', cameraId: '', properties: [] },
  },
  {
    type: 'action-record',
    category: 'action',
    labelKey: 'automation_actions.record.title',
    descriptionKey: 'automation_actions.record.description',
    icon: RecordIcon,
    color: '#3b82f6',
    rights: ['recordings:write'],
    defaults: { type: 'action-record', cameraId: '', minutes: { high: DEFAULT_RECORD_MINUTES }, lock: false, lockDays: DEFAULT_LOCK_DAYS },
  },
  {
    type: 'action-image-input',
    category: 'utility',
    labelKey: 'automation_actions.image.title',
    descriptionKey: 'automation_actions.image.description',
    icon: ImageIcon,
    color: '#8b5cf6',
    defaults: { type: 'action-image-input', source: '', variableName: 'image' },
  },
  {
    type: 'action-output',
    category: 'utility',
    labelKey: 'automation_actions.output.title',
    descriptionKey: 'automation_actions.output.description',
    icon: OutputIcon,
    color: '#8b5cf6',
    defaults: { type: 'action-output', variables: [] },
  },
];

export function getNodeDefinition(type: string): NodeDefinition | undefined {
  return NODE_DEFINITIONS.find((d) => d.type === type);
}

export function getNodesByCategory(category: string): NodeDefinition[] {
  return NODE_DEFINITIONS.filter((d) => d.category === category && (!d.rights || canOneOf(d.rights)));
}
