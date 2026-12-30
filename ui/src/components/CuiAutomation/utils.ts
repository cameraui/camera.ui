import { uuidv4 } from '@camera.ui/common/utils';

import { formatDuration } from '@/common/format.js';
import { SYSTEM_EVENT_KEYS, UNIT_MS } from './types.js';

import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { AutomationNodeData, SunEvent, TriggerSensorData } from './types.js';

const INHERITABLE_FIELDS = ['cameraId', 'sensorId', 'sensorType'] as const;

export const EVENT_CAMERA = '{{event.cameraId}}';

const EVENT_CAMERA_TARGETS = new Set(['action-snapshot', 'action-camera-control', 'action-record']);

export function inheritFieldsFromSource(sourceData: AutomationNodeData | undefined, targetData: AutomationNodeData | undefined): Record<string, unknown> | null {
  if (!sourceData || !targetData) return null;

  const updates: Record<string, unknown> = {};
  const src = sourceData as unknown as Record<string, unknown>;
  const tgt = targetData as unknown as Record<string, unknown>;

  for (const field of INHERITABLE_FIELDS) {
    if (src[field] && field in tgt && !tgt[field]) {
      updates[field] = src[field];
    }
  }

  if (sourceData.type === 'trigger-detection' && 'cameraId' in tgt && !tgt.cameraId) {
    if (sourceData.cameraIds.length === 1) updates.cameraId = sourceData.cameraIds[0];
    else if (EVENT_CAMERA_TARGETS.has(targetData.type)) updates.cameraId = EVENT_CAMERA;
  }

  return Object.keys(updates).length > 0 ? updates : null;
}

export function initNodeData(data: AutomationNodeData): AutomationNodeData {
  if (data.type === 'trigger-webhook' && !data.webhookId) {
    return { ...data, webhookId: uuidv4() };
  }
  if (data.type === 'trigger-geofence' && !data.geofenceId) {
    return { ...data, geofenceId: uuidv4() };
  }
  return data;
}

export function ownDefaults(type: string): Record<string, unknown> {
  const { user } = useAuthStore();
  if (type === 'action-assistant' && !hasFullAccess()) return { user: user?.username };
  if (type === 'action-notification-control' && !can('users:write')) return { scope: 'user', userId: user?._id };
  return {};
}

export interface NodeSummaryNames {
  t: (key: InterfaceKey, named?: Record<string, unknown>) => string;
  cameraName?: (id: string) => string | undefined;
  sensorLabel?: (id: string) => string | undefined;
  sensorValue?: (data: TriggerSensorData) => string | undefined;
  automationName?: (id: string) => string | undefined;
}

export function getNodeSummary(data: AutomationNodeData | undefined, names: NodeSummaryNames): string | undefined {
  if (!data) return undefined;

  const { t } = names;
  const cam = (id: string | undefined) => (id ? (names.cameraName?.(id) ?? id) : undefined);
  const sensor = (id: string | undefined, type: string | undefined) => (id ? (names.sensorLabel?.(id) ?? type ?? id) : undefined);
  const sun = (event: SunEvent, offset = 0) =>
    offset
      ? t(`automation_triggers.sun.${event}_${offset > 0 ? 'after' : 'before'}`, { duration: formatDuration(Math.abs(offset) * 60_000) })
      : t(`automation_triggers.sun.${event}`);
  const lasting = (ms: number | undefined) => (ms ? formatDuration(ms) : undefined);
  const joined = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ') || undefined;

  switch (data.type) {
    case 'trigger-detection':
      return data.cameraIds.length > 0 ? data.cameraIds.map(cam).join(', ') : t('automations.step.all_cameras');
    case 'trigger-sensor':
      return joined(sensor(data.sensorId, data.sensorType), data.value ? `= ${names.sensorValue?.(data) ?? data.value}` : undefined, lasting(data.forMs));
    case 'trigger-sun':
      return sun(data.event, data.offsetMinutes);
    case 'trigger-schedule':
      return data.cron || undefined;
    case 'trigger-webhook':
      return data.webhookId ? `...${data.webhookId.slice(-8)}` : undefined;
    case 'trigger-system': {
      const key = SYSTEM_EVENT_KEYS[data.category]?.[data.eventType];
      return key ? t(key) : data.eventType || undefined;
    }
    case 'trigger-manual':
      return undefined;
    case 'trigger-geofence':
      return data.zoneName || undefined;
    case 'trigger-mqtt':
      return data.topic || undefined;
    case 'condition-ifelse':
      return data.leftOperand && data.operator ? `${data.leftOperand} ${data.operator} ${data.rightOperand}` : undefined;
    case 'condition-switch':
      return data.variable || undefined;
    case 'condition-sensorstate':
      return sensor(data.sensorId, data.sensorType);
    case 'condition-time': {
      const start = data.startSun ? sun(data.startSun, data.startOffset) : data.startTime;
      const end = data.endSun ? sun(data.endSun, data.endOffset) : data.endTime;
      return start && end ? `${start} - ${end}` : undefined;
    }
    case 'condition-wait': {
      const target = data.waitFor === 'sensor' ? sensor(data.sensorId, data.sensorType) : (data.cameraIds ?? []).map(cam).join(', ') || t('automations.step.all_cameras');
      return joined(target, lasting(data.timeoutMs));
    }
    case 'condition-cooldown':
      return joined(lasting(data.periodMs), data.key || undefined);
    case 'action-snapshot':
      return cam(data.cameraId);
    case 'action-camera-control':
    case 'action-record':
      return cam(data.cameraId);
    case 'action-sensor':
      return sensor(data.sensorId, data.sensorType);
    case 'action-notification':
      return data.title || undefined;
    case 'action-notification-control':
      return joined(t(`automation_actions.mute.mode_${data.mode}`), t(`automation_actions.mute.scope_${data.scope}`));
    case 'action-assistant':
      return data.prompt ? data.prompt.slice(0, 40) : undefined;
    case 'action-http':
      return data.url ? `${data.method ?? 'GET'} ${data.url}` : undefined;
    case 'action-mqtt':
      return data.topic || undefined;
    case 'action-delay':
      return formatDuration(data.duration * UNIT_MS[data.unit]);
    case 'action-variable': {
      const prefix = data.scope === 'automation' ? 'state.' : data.scope === 'global' ? 'global.' : '';
      return data.variableName ? `${prefix}${data.variableName}` : undefined;
    }
    case 'action-automation':
      return joined(
        t(`automation_actions.automation.mode_${data.mode ?? 'run'}`),
        data.automationId ? (names.automationName?.(data.automationId) ?? data.automationId) : undefined,
      );
    case 'action-plugin':
      return [data.pluginName, data.method].filter(Boolean).join(': ') || undefined;
    default:
      return undefined;
  }
}
