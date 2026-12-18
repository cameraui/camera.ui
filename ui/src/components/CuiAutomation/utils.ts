import { uuidv4 } from '@camera.ui/common/utils';

import type { AutomationNodeData, SunEvent } from './types.js';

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

export interface NodeSummaryNames {
  t: (key: string) => string;
  cameraName?: (id: string) => string | undefined;
  sensorLabel?: (id: string) => string | undefined;
  automationName?: (id: string) => string | undefined;
}

export function formatDuration(ms: number | undefined): string {
  if (!ms) return '';
  if (ms % 3_600_000 === 0) return `${ms / 3_600_000} h`;
  if (ms % 60_000 === 0) return `${ms / 60_000} min`;
  return `${Math.round(ms / 1000)} s`;
}

export function getNodeSummary(data: AutomationNodeData | undefined, names: NodeSummaryNames): string | undefined {
  if (!data) return undefined;

  const { t } = names;
  const cam = (id: string | undefined) => (id ? (names.cameraName?.(id) ?? id) : undefined);
  const sensor = (id: string | undefined, type: string | undefined) => (id ? (names.sensorLabel?.(id) ?? type ?? id) : undefined);
  const sun = (event: SunEvent, offset = 0) => `${t(`components.automation_nodes.sun_${event}`)}${offset ? ` ${offset > 0 ? '+' : '-'}${Math.abs(offset)} min` : ''}`;
  const joined = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ') || undefined;

  switch (data.type) {
    case 'trigger-detection':
      return data.cameraIds.length > 0 ? data.cameraIds.map(cam).join(', ') : t('components.automation_nodes.cameras_all');
    case 'trigger-sensor':
      return joined(sensor(data.sensorId, data.sensorType), data.value ? `= ${data.value}` : undefined, formatDuration(data.forMs));
    case 'trigger-sun':
      return sun(data.event, data.offsetMinutes);
    case 'trigger-schedule':
      return data.cron || undefined;
    case 'trigger-webhook':
      return data.webhookId ? `...${data.webhookId.slice(-8)}` : undefined;
    case 'trigger-system':
      return data.eventType ? `${data.category}: ${data.eventType.split(':').pop()}` : undefined;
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
      const target =
        data.waitFor === 'sensor' ? sensor(data.sensorId, data.sensorType) : (data.cameraIds ?? []).map(cam).join(', ') || t('components.automation_nodes.cameras_all');
      return joined(target, formatDuration(data.timeoutMs));
    }
    case 'condition-cooldown':
      return joined(formatDuration(data.periodMs), data.key || undefined);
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
      return `${data.mode} · ${data.scope}`;
    case 'action-assistant':
      return data.prompt ? data.prompt.slice(0, 40) : undefined;
    case 'action-http':
      return data.url ? `${data.method} ${data.url}` : undefined;
    case 'action-mqtt':
      return data.topic || undefined;
    case 'action-delay':
      return `${data.duration} ${data.unit}`;
    case 'action-variable': {
      const prefix = data.scope === 'automation' ? 'state.' : data.scope === 'global' ? 'global.' : '';
      return data.variableName ? `${prefix}${data.variableName}` : undefined;
    }
    case 'action-automation':
      return joined(
        t(`components.automation_nodes.automation_mode_${data.mode}`),
        data.automationId ? (names.automationName?.(data.automationId) ?? data.automationId) : undefined,
      );
    case 'action-plugin':
      return [data.pluginName, data.method].filter(Boolean).join(': ') || undefined;
    default:
      return undefined;
  }
}
