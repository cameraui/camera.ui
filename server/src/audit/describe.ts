import { OAuthService } from '../api/services/oauth.service.js';
import { inject, tryInject } from '../container.js';

import type { DBRole, DBUser } from '../api/database/types.js';
import type { DBToken } from '../api/types/index.js';
import type { AuditNamed, AuditTarget, AuditVia } from './types.js';

const MAX_FIELDS = 20;
const NO_FIELDS = new Set(['_id', 'agentId', 'cameraId', 'cameraIds', 'cameranames', 'currentPassword', 'ids', 'passwordConfirm', 'pluginName', 'pluginNames']);
const MAX_FIELD_LENGTH = 60;
const MAX_CAMERAS = 500;
export const MAX_NAME_LENGTH = 200;

const NAMES = {
  user: (id: string) => inject('dbs').usersDB.get(id)?.username,
  role: (id: string) => inject('dbs').rolesDB.get(id)?.name,
  room: (id: string) =>
    inject('dbs')
      .roomsDB.get('rooms')
      ?.rooms.find((room) => room.id === id)?.name,
  sensor: (id: string) => {
    const sensor = inject('sensorRegistry').getRecord(id);
    return sensor && (sensor.displayName ?? sensor.name);
  },
  sensor_device: (id: string) => {
    const device = inject('sensorRegistry').getDevice(id);
    return device && (device.displayName ?? device.name);
  },
  automation: (id: string) => inject('dbs').automationsDB.get(id)?.name,
  instance: (id: string) => inject('dbs').instancesDB.get(id)?.name,
  share: (id: string) => inject('dbs').sharesDB.get(id)?.label,
  session: (id: string) => inject('dbs').tokensDB.get(id)?.device.name,
  token: (id: string) => inject('dbs').tokensDB.get(id)?.name,
  app_request: (id: string) => new OAuthService().consentRequest(id, false)?.client_name,
  app: (id: string) => {
    const grant = inject('dbs').oauthGrantsDB.get(id);
    return grant && inject('dbs').oauthClientsDB.get(grant.client_id)?.client_name;
  },
  plugin: (id: string) => [...(tryInject('pluginManager')?.plugins.values() ?? [])].find((plugin) => plugin.id === id)?.displayName,
  worker: (id: string) =>
    inject('dbs')
      .settingsDB.get('settings')
      ?.knownWorkers?.find((worker) => worker.agentId === id)?.name,
} satisfies Record<string, (id: string) => string | undefined>;

export type AuditTargetType = keyof typeof NAMES;

// what a caller sends as an id may be anything
export function named(type: AuditTargetType, id: string): AuditTarget {
  const short = id.slice(0, MAX_NAME_LENGTH);
  return { type, ...withName(short, NAMES[type](short)) };
}

export function namedCameras(ids: readonly string[]): AuditNamed[] {
  return ids.slice(0, MAX_CAMERAS).map((id) => {
    const short = id.slice(0, MAX_NAME_LENGTH);
    return withName(short, inject('dbs').camerasDB.get(short)?.name);
  });
}

export function namedUser(userId: string): AuditNamed {
  return withName(userId, NAMES.user(userId));
}

export function viaToken(token: Pick<DBToken, 'type' | 'scope' | 'name' | 'device'> | undefined): AuditVia {
  if (token?.type === 'api' && !token.scope) return { kind: 'token', ...(token.name && { name: token.name }) };
  return { kind: 'session', ...(token?.device.name && { name: token.device.name }) };
}

export function plainAddress(address: string | undefined): string | undefined {
  return address?.startsWith('::ffff:') ? address.slice(7) : address;
}

export function fieldsOf(body: unknown): string[] {
  if (!isPlain(body)) return [];
  if (typeof body.property === 'string' && 'value' in body) return [field(body.property, body.value)];

  const given = Object.entries(body).filter(([name]) => !NO_FIELDS.has(name));
  const fields = given.flatMap(([name, value]) =>
    isPlain(value) && Object.keys(value).length ? Object.entries(value).map(([inner, innerValue]) => field(`${name}.${inner}`, innerValue)) : [field(name, value)],
  );
  return fields.slice(0, MAX_FIELDS);
}

export function field(name: string, value: unknown): string {
  const short = name.slice(0, MAX_FIELD_LENGTH);
  return typeof value === 'boolean' ? `${short}=${value}` : short;
}

export function argument(name: string, value: unknown): string {
  const kept = Array.isArray(value) ? value.length : value;
  const short = name.slice(0, MAX_FIELD_LENGTH);
  return ['string', 'number', 'boolean'].includes(typeof kept) ? `${short}=${String(kept).slice(0, MAX_FIELD_LENGTH)}` : short;
}

export function describeUser({ role, access = [] }: Pick<DBUser, 'role' | 'access'>): object {
  const grants = access.map(({ roleId, scope, overrides }) => ({
    role: named('role', roleId),
    scope: scope === 'all' ? scope : { rooms: scope.rooms.map((id) => named('room', id)), cameras: namedCameras(scope.cameras) },
    overrides,
  }));
  return { role, access: grants };
}

export function describeRole({ name, rights }: Pick<DBRole, 'name' | 'rights'>): object {
  return { name, rights };
}

function withName(id: string, name: string | undefined): AuditNamed {
  return name ? { id, name } : { id };
}

function isPlain(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}
