import { uuidv4 } from '@camera.ui/common/utils';

import type { AutomationNodeData } from './types.js';

const INHERITABLE_FIELDS = ['cameraId', 'sensorId', 'sensorType'] as const;

export const EVENT_CAMERA = '{{event.cameraId}}';

const EVENT_CAMERA_TARGETS = new Set(['action-snapshot', 'action-camera-control']);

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

export function getNodeSummary(
  data: AutomationNodeData | undefined,
  cameraName?: (id: string) => string | undefined,
  sensorLabel?: (id: string) => string | undefined,
  everyCamera?: string,
): string | undefined {
  if (!data) return undefined;

  const cam = (id: string | undefined) => (id ? (cameraName?.(id) ?? id) : undefined);
  const sensor = (id: string | undefined, type: string | undefined) => (id ? (sensorLabel?.(id) ?? type ?? id) : undefined);

  switch (data.type) {
    case 'trigger-detection':
      return data.cameraIds.length > 0 ? data.cameraIds.map(cam).join(', ') : everyCamera;
    case 'trigger-sensor':
      return sensor(data.sensorId, data.sensorType);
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
    case 'condition-time':
      return data.startTime && data.endTime ? `${data.startTime} - ${data.endTime}` : undefined;
    case 'action-snapshot':
      return cam(data.cameraId);
    case 'action-camera-control':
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
    case 'action-variable':
      return data.variableName || undefined;
    case 'action-plugin':
      return [data.pluginName, data.method].filter(Boolean).join(': ') || undefined;
    default:
      return undefined;
  }
}
