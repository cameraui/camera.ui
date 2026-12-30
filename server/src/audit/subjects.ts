import { UsersService } from '../api/services/users.service.js';
import { inject } from '../container.js';
import { describeRole, describeUser, MAX_NAME_LENGTH, named, namedCameras } from './describe.js';

import type { FastifyRequest } from 'fastify';
import type { AuditTargetType } from './describe.js';
import type { AuditNamed, AuditTarget } from './types.js';

export interface AuditSubject {
  targets: AuditTarget[];
  cameras: AuditNamed[];
  fields: string[];
  state?: object;
}

type Values = Record<string, unknown>;

const MAX_TARGETS = 20;

// what an `:id` stands for, or the name in the body of a new one
const AREAS: [prefix: string, type: AuditTargetType][] = [
  ['/api/auth/sessions', 'session'],
  ['/api/auth/tokens', 'token'],
  ['/api/automations', 'automation'],
  ['/api/instances', 'instance'],
  ['/api/notifications/tiles', 'sensor'],
  ['/api/oauth/apps', 'app'],
  ['/api/oauth/requests', 'app_request'],
  ['/api/roles', 'role'],
  ['/api/rooms', 'room'],
  ['/api/sensors/devices', 'sensor_device'],
  ['/api/sensors', 'sensor'],
  ['/api/shares', 'share'],
  ['/api/users', 'user'],
];

const PARAMS: Record<string, AuditTargetType> = { roleid: 'role', roomid: 'room', sensorId: 'sensor', agentId: 'worker' };

export function targetsOf(req: FastifyRequest): AuditTarget[] {
  const url = req.routeOptions.url ?? '';
  const params = valuesOf(req.params);
  const body = valuesOf(req.body);
  const type = AREAS.find(([prefix]) => url.startsWith(prefix))?.[1];
  const targets: AuditTarget[] = [];

  if (type) {
    for (const id of strings([params.id, params.token, ...list(body.ids)])) targets.push(named(type, id));
    targets.push(...accountTargets(type === 'user' ? (params.username ?? body.username) : ownerOf(targets)));
  }
  for (const [name, byName] of Object.entries(PARAMS)) {
    for (const id of strings([params[name] ?? body[name]])) targets.push(named(byName, id));
  }
  if (type && !targets.length) {
    for (const name of strings([body.name ?? body.username])) targets.push(newTarget(type, name));
  }

  const plugin = typeof params.scope === 'string' ? `@${params.scope}/${String(params.pluginname)}` : params.pluginname;
  for (const name of strings([plugin, body.pluginName, ...list(body.pluginNames)])) targets.push({ type: 'plugin', name });

  return targets.slice(0, MAX_TARGETS);
}

export function createsNamed(req: FastifyRequest): boolean {
  const { name, username } = valuesOf(req.body);
  return req.method === 'POST' && !Object.keys(valuesOf(req.params)).length && typeof (name ?? username) === 'string';
}

export function accountTargets(username: unknown): AuditTarget[] {
  const user = typeof username === 'string' ? new UsersService().findByName(username) : undefined;
  return user ? [named('user', user._id)] : [];
}

export function camerasOf(req: FastifyRequest, targets: AuditTarget[]): AuditNamed[] {
  const sensors = targets.filter(({ type }) => type === 'sensor').map(({ id = '' }) => inject('sensorRegistry').getRecord(id));
  const { cameraId, cameraIds } = valuesOf(req.body);
  const ids = strings([...(req.locals.cameraIds ?? []), cameraId, ...list(cameraIds), ...sensors.flatMap((sensor) => sensor?.assignedCameraIds ?? [])]);
  return namedCameras([...new Set(ids)]);
}

export function stateOf([target]: AuditTarget[]): object | undefined {
  const { usersDB, rolesDB } = inject('dbs');
  if (!target?.id) return undefined;
  const user = target.type === 'user' ? usersDB.get(target.id) : undefined;
  const role = target.type === 'role' ? rolesDB.get(target.id) : undefined;
  return user ? describeUser(user) : role && describeRole(role);
}

function newTarget(type: AuditTargetType, name: string): AuditTarget {
  const role = type === 'role' ? [...inject('dbs').rolesDB.getRange()].find(({ value }) => value.name === name) : undefined;
  return role ? named('role', role.key) : { type, name };
}

function ownerOf([target]: AuditTarget[]): string | undefined {
  if (!target?.id || (target.type !== 'session' && target.type !== 'token')) return undefined;
  const token = inject('dbs').tokensDB.get(target.id);
  return token && inject('dbs').usersDB.get(token.user_id)?.username;
}

function valuesOf(value: unknown): Values {
  return typeof value === 'object' && value !== null ? (value as Values) : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function strings(values: unknown[]): string[] {
  return values.filter((value) => typeof value === 'string').map((value) => value.slice(0, MAX_NAME_LENGTH));
}
