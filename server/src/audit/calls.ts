import { sensorAccess } from '@camera.ui/sdk/internal';
import { Unpackr } from 'msgpackr';

import { pluginSettingsRight } from '../access/plugins.js';
import { installedPlugin, pluginWorker, publishedAs } from '../access/subjects.js';
import { configuresSensor, readsSensor } from '../access/visible.js';
import { inject, tryInject } from '../container.js';
import { argument, field, fieldsOf, named, namedCameras, namedUser, plainAddress, viaToken } from './describe.js';

import type { AccessRight } from '@camera.ui/sdk';
import type { Access } from '../access/access.js';
import type { AuditRecord } from './types.js';

export interface CallOrigin {
  userId: string;
  tokenId: string;
  access: Access;
}

type Call = Pick<AuditRecord, 'action' | 'targets' | 'fields'> & { right: AccessRight; cameraIds?: string[]; allowed?: (access: Access) => boolean };
type Reader = (args: unknown[], ...ids: string[]) => Call | undefined;

const PLUGIN_METHOD = /^rpc\.plugin\.([^.]+)\.child\.rpc\.([^.]+)$/;
const MAX_DEPTH = 4;
const SESSION_CALLS = ['__pullIterator', '__pullCallback', '__callback'];

const unpackr = new Unpackr({ useRecords: false, bundleStrings: false, int64AsType: 'number' });

const CALLS: [subject: RegExp, reader: Reader][] = [
  [PLUGIN_METHOD, pluginCall],
  [/^rpc\.plugin\.[^.]+\.sensor\.([^.]+)\.rpc\.updateValue$/, sensorValue],
  [
    /^rpc\.plugin\.([^.]+)\.storage\.rpc\.(setValue|submitValue|setConfig)$/,
    (args, pluginId, method) => settings(pluginSettingsRight(installedPlugin(pluginId)?.pluginName, 'write'), method, args, 'plugin', pluginId),
  ],
  [
    /^rpc\.plugin\.([^.]+)\.camera\.([^.]+)\.cameraStorage\.rpc\.(setValue|submitValue|setConfig)$/,
    (args, pluginId, cameraId, method) => ({ ...settings('settings:write', method, args, 'plugin', pluginId), cameraIds: [cameraId] }),
  ],
  [
    /^rpc\.plugin\.[^.]+\.sensor\.([^.]+)\.storage\.rpc\.(setValue|submitValue|setConfig)$/,
    (args, sensorId, method) => ({ ...settings('settings:write', method, args, 'sensor', sensorId), cameraIds: sensorCameras(sensorId) }),
  ],
  [/^rpc\.sensors\.rpc\.setDisplayName$/, sensorName],
  [/^rpc\.terminalManager\.rpc\.createSession$/, () => ({ right: 'terminal:write', action: 'terminal.open' })],
];

export function changesSomething(subject: string): boolean {
  const [, pluginId, method] = PLUGIN_METHOD.exec(subject) ?? [];
  if (method) return !!writingMethod(pluginId, method);
  return CALLS.some(([pattern]) => pattern.test(subject));
}

export function recordCall(subject: string, payload: Buffer | undefined, origin: CallOrigin): void {
  const args = argsOf(payload);
  for (const [pattern, reader] of CALLS) {
    const match = pattern.exec(subject);
    const call = match && reader(args, ...match.slice(1));
    if (!call) continue;

    const { cameraIds = [], allowed = () => true, ...record } = call;
    recordAction(origin, record, cameraIds, publishedAs(origin.access, subject) !== undefined && allowed(origin.access));
    return;
  }
}

// whether it worked only the one who carries it out knows
export function recordAction({ userId, tokenId }: Omit<CallOrigin, 'access'>, action: Omit<AuditRecord, 'cameras'>, cameraIds: string[], allowed: boolean): void {
  const token = inject('dbs').tokensDB.get(tokenId);
  const address = plainAddress(token?.device.ip);
  tryInject('auditLog')?.record({
    user: namedUser(userId),
    via: viaToken(token),
    ...(address && { address }),
    ...action,
    ...(cameraIds.length && { cameras: namedCameras(cameraIds) }),
    ...(!allowed && { result: 'refused' }),
  });
}

function pluginCall(args: unknown[], pluginId: string, method: string): Call | undefined {
  const need = writingMethod(pluginId, method);
  if (!need) return undefined;
  const fields = (need.logArgs ?? []).flatMap((name, position) => (name && args[position] != null ? [argument(name, args[position])] : []));
  const cameraIds = need.cameraArg === undefined ? camerasIn(args) : [args[need.cameraArg]].filter((id) => typeof id === 'string');
  return {
    right: need.right,
    action: `plugin.${method}`,
    targets: [named('plugin', pluginId)],
    ...(fields.length && { fields }),
    cameraIds,
    allowed: (access) => cameraIds.every((id) => access.can(need.right, id)),
  };
}

function camerasIn(args: unknown[]): string[] {
  const known = new Set(inject('dbs').camerasDB.getKeys());
  const found = new Set<string>();
  const read = (value: unknown, depth: number): void => {
    if (typeof value === 'string') {
      if (known.has(value)) found.add(value);
    } else if (typeof value === 'object' && value && depth < MAX_DEPTH && !ArrayBuffer.isView(value)) {
      for (const entry of Object.values(value)) read(entry, depth + 1);
    }
  };
  read(args, 0);
  return [...found];
}

function sensorValue([property, value]: unknown[], sensorId: string): Call | undefined {
  const sensor = inject('sensorRegistry').getRecord(sensorId);
  if (!sensor) return undefined;
  return {
    right: sensorAccess(sensor.type).write,
    action: 'sensor.set',
    targets: [named('sensor', sensorId)],
    ...(typeof property === 'string' && { fields: [field(property, value)] }),
    cameraIds: sensor.assignedCameraIds,
  };
}

function sensorName([sensorId]: unknown[]): Call | undefined {
  const sensor = typeof sensorId === 'string' ? inject('sensorRegistry').getRecord(sensorId) : undefined;
  if (!sensor) return undefined;
  return {
    right: sensor.assignedCameraIds.length ? 'settings:write' : 'sensors:write',
    action: 'sensor.rename',
    targets: [named('sensor', sensor._id)],
    cameraIds: sensor.assignedCameraIds,
    allowed: (access) => access.full || (readsSensor(access, sensor) && configuresSensor(access, sensor)),
  };
}

function settings(right: AccessRight, method: string, [first]: unknown[], type: 'plugin' | 'sensor', id: string): Call {
  const fields = method === 'setConfig' ? fieldsOf(first) : typeof first === 'string' ? [field(first, undefined)] : [];
  return { right, action: 'settings.change', targets: [named(type, id)], ...(fields.length && { fields }) };
}

function sensorCameras(sensorId: string): string[] {
  return inject('sensorRegistry').getRecord(sensorId)?.assignedCameraIds ?? [];
}

function writingMethod(pluginId: string, method: string) {
  const methods = pluginWorker(pluginId)?.methodAccess;
  const need = methods && Object.hasOwn(methods, method) ? methods[method] : undefined;
  return need?.right.endsWith(':write') ? need : undefined;
}

function argsOf(payload: Buffer | undefined): unknown[] {
  let params: unknown;
  try {
    params = payload && (unpackr.unpack(payload) as { params?: unknown }).params;
  } catch {
    // a message in parts, only the call itself is known
  }

  const setup = (Array.isArray(params) ? params[0] : params) as Record<string, unknown> | null | undefined;
  if (typeof setup === 'object' && setup && Array.isArray(setup.args) && SESSION_CALLS.some((name) => name in setup)) return setup.args;
  return Array.isArray(params) ? params : [];
}
