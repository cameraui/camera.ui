import { sensorAccess } from '@camera.ui/sdk/internal';

import { inject } from '../container.js';
import { readsDetections, readsSensor, switchesSensor } from './visible.js';

import type { AccessRight, CameraRight } from '@camera.ui/sdk';
import type { DBAutomationNode } from '../api/database/types.js';
import type { Access } from './access.js';

export interface AutomationEditor {
  access: Access;
  userId: string;
}

export type StepRefusal = AccessRight | 'other_user';

interface CheckedStep extends AutomationEditor {
  data: DBAutomationNode['data'];
  nodes: DBAutomationNode[];
  seen: Set<string>;
}

type StepRule = (step: CheckedStep) => StepRefusal | undefined;

const CAMERA_FIELD_RIGHTS: Record<string, CameraRight> = {
  privacy: 'privacy:write',
  disabled: 'settings:write',
  detectionSettings: 'settings:write',
  frameWorkerSettings: 'settings:write',
  ptzAutotrack: 'settings:write',
  recordingSettings: 'settings:write',
  snapshotSettings: 'settings:write',
};

const SNAPSHOT_VARIABLE = /^snapshot(?:\.base64)?$/;

const STEP_RULES: Partial<Record<string, StepRule>> = {
  'trigger-detection': watchesCameras,
  'trigger-sensor': readsSensorStep,
  'trigger-webhook': ({ access }) => missing(access, 'automations_web:write'),
  'trigger-mqtt': ({ access }) => missing(access, 'mqtt:read'),
  'trigger-system': hearsEventStep,
  'trigger-geofence': locatesUsersStep,
  'condition-sensorstate': readsSensorStep,
  'condition-wait': (step) => (step.data.waitFor === 'detection' ? watchesCameras(step) : readsSensorStep(step)),
  'action-snapshot': ({ access, data }) => missingOnCamera(access, 'live:read', data.cameraId),
  'action-sensor': switchesSensorStep,
  'action-notification': ({ access, data, nodes }) => (loadsPicture(data.image, nodes) ? missing(access, 'automations_web:write') : undefined),
  'action-notification-control': mutesStep,
  'action-http': ({ access }) => missing(access, 'automations_web:write'),
  'action-mqtt': ({ access }) => missing(access, 'mqtt:write'),
  'action-plugin': ({ access }) => missingOnCamera(access, 'analysis:read', undefined),
  'action-camera-control': changesCameraStep,
  'action-record': ({ access, data }) => missingOnCamera(access, 'recordings:write', data.cameraId),
  'action-image-input': ({ access, data }) => (/^https?:/i.test(text(data.source)) ? missing(access, 'automations_web:write') : undefined),
  'action-assistant': asksAssistantStep,
  'action-automation': usesAutomationStep,
};

export class AutomationAccessError extends Error {
  public readonly statusCode = 403;
  public readonly right?: AccessRight;

  constructor(public readonly refusal: StepRefusal) {
    super(refusal === 'other_user' ? 'The assistant step runs with all rights of another account' : `This automation needs the right ${refusal}`);
    if (refusal !== 'other_user') this.right = refusal;
  }
}

export function assertEditsAutomation(editor: AutomationEditor, ...versions: (DBAutomationNode[] | undefined)[]): void {
  for (const nodes of versions) {
    const refusal = nodes && automationRefusal(editor, nodes);
    if (refusal) throw new AutomationAccessError(refusal);
  }
}

export function automationRefusal(editor: AutomationEditor, nodes: DBAutomationNode[], seen = new Set<string>()): StepRefusal | undefined {
  if (editor.access.full) return undefined;

  for (const { type, data } of nodes) {
    const refusal = STEP_RULES[type]?.({ ...editor, data, nodes, seen });
    if (refusal) return refusal;
  }
  return undefined;
}

function missing(access: Access, right: AccessRight): AccessRight | undefined {
  return access.canSomewhere(right) ? undefined : right;
}

function missingOnCamera(access: Access, right: CameraRight, cameraId: unknown): AccessRight | undefined {
  const fixed = typeof cameraId === 'string' && cameraId && !cameraId.includes('{{');
  const allowed = fixed ? access.can(right, cameraId) : access.cameras(right) === 'all';
  return allowed ? undefined : right;
}

function watchesCameras({ access, data }: CheckedStep): AccessRight | undefined {
  const cameraIds = (data.cameraIds as string[] | undefined) ?? [];
  const everywhere = access.cameras('events:read') === 'all' || access.cameras('live:read') === 'all';
  const allowed = everywhere || (cameraIds.length > 0 && cameraIds.every((cameraId) => readsDetections(access, cameraId)));
  return allowed ? undefined : 'events:read';
}

function hearsEventStep({ access, data }: CheckedStep): AccessRight | undefined {
  if (!data.eventType) return undefined;
  const event = text(data.eventType);
  if (event === 'system:started' || event === 'system:shutdown') return undefined;

  if (event.startsWith('camera:')) {
    const cameraId = data.category === 'camera' ? text(data.targetId) : '';
    return (cameraId ? access.sees(cameraId) : access.seesEverything) ? undefined : 'live:read';
  }
  if (event === 'sensor:added' || event === 'sensor:deleted') return missing(access, 'sensors:read') ?? (access.seesEverything ? undefined : 'live:read');
  // its text can name any camera
  if (event === 'plugin:notification') return missing(access, 'system_notifications:read') ?? missingOnCamera(access, 'events:read', undefined);
  return missing(access, event.startsWith('plugin:') ? 'plugins:read' : 'config:write');
}

function locatesUsersStep({ access, userId, data }: CheckedStep): AccessRight | undefined {
  const own = inject('dbs').usersDB.get(userId)?.username;
  const others = ((data.users as string[] | undefined) ?? []).some((username) => username !== own);
  return others ? missing(access, 'users:write') : undefined;
}

function readsSensorStep({ access, data }: CheckedStep): AccessRight | undefined {
  if (!data.sensorId) return undefined;
  const sensor = inject('sensorRegistry').getRecord(data.sensorId as string);
  if (!sensor) return missingOnCamera(access, 'locks:read', undefined);
  if (readsSensor(access, sensor)) return undefined;
  return sensor.assignedCameraIds.length ? (sensorAccess(sensor.type).read?.[0] ?? 'sensors:read') : 'sensors:read';
}

function switchesSensorStep({ access, data }: CheckedStep): AccessRight | undefined {
  if (!data.sensorId) return undefined;
  const sensor = inject('sensorRegistry').getRecord(data.sensorId as string);
  if (!sensor) return missingOnCamera(access, 'locks:write', undefined);
  return switchesSensor(access, sensor) ? undefined : sensorAccess(sensor.type).write;
}

function mutesStep({ access, userId, data }: CheckedStep): AccessRight | undefined {
  return data.scope === 'user' && data.userId === userId ? undefined : missing(access, 'users:write');
}

function changesCameraStep({ access, data }: CheckedStep): AccessRight | undefined {
  const fields = ((data.properties as { property: string }[] | undefined) ?? []).map(({ property }) => property.split('.')[0]);
  if (fields.some((field) => !Object.hasOwn(CAMERA_FIELD_RIGHTS, field))) return missing(access, 'config:write');
  return fields.map((field) => CAMERA_FIELD_RIGHTS[field]).find((right) => missingOnCamera(access, right, data.cameraId));
}

function asksAssistantStep({ access, userId, data }: CheckedStep): StepRefusal | undefined {
  // the step runs with all rights of the account, a limited token has fewer
  if (access.account || inject('dbs').usersDB.get(userId)?.username !== data.user) return 'other_user';
  return missing(access, 'assistant:write');
}

function usesAutomationStep({ access, userId, data, seen }: CheckedStep): StepRefusal | undefined {
  if (data.mode !== 'enable' && data.mode !== 'disable') return missing(access, 'automations_run:write');

  const automationId = data.automationId as string;
  const target = seen.has(automationId) ? undefined : inject('dbs').automationsDB.get(automationId);
  return target && automationRefusal({ access, userId }, target.nodes, seen.add(automationId));
}

function loadsPicture(image: unknown, nodes: DBAutomationNode[]): boolean {
  if (!text(image).trim()) return false;
  const variable = /^\{\{(\w+(?:\.\w+)*)\}\}$/.exec(text(image).trim())?.[1];
  // any other variable can hold an address, this one too when a step writes it
  const overwritten = nodes.some(({ data }) => [data.variableName, data.alias].some((name) => text(name).startsWith('snapshot')));
  return !variable || !SNAPSHOT_VARIABLE.test(variable) || overwritten;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
