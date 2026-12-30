import { i18n } from '@/i18n/index.js';
import { ACCESS_GROUPS, areaLevel, roleName } from './accessRights.js';

import type { AccessRight } from '@camera.ui/sdk';
import type { AccessArea, AccessRights } from '@camera.ui/sdk/internal';
import type { AccessOverrides, AuditItem, AuditNamed, AuditTarget, DBRoles } from '@shared/types';

export interface AuditChange {
  label: string;
  before: string;
  after: string;
}

interface UserState {
  role: DBRoles;
  access: { role: AuditNamed; scope: 'all' | { rooms: AuditNamed[]; cameras: AuditNamed[] }; overrides: AccessOverrides }[];
}

interface RoleState {
  name: string;
  rights: AccessRights;
}

const ACTIONS = {
  'POST /api/auth/login': 'sign_in',
  'POST /api/auth/token': 'sign_in',
  'POST /api/auth/verify-2fa': 'sign_in',
  'POST /api/auth/logout': 'sign_out',
  'DELETE /api/auth/sessions': 'session_ended',
  'DELETE /api/auth/sessions/:id': 'session_ended',
  'POST /api/auth/tokens': 'token_created',
  'PUT /api/auth/preview': 'preview_started',
  'POST /api/users/:username/password-reset': 'password_reset',
  'POST /api/users': 'user_added',
  'PATCH /api/users/:username': 'user_changed',
  'DELETE /api/users/:username': 'user_removed',
  'POST /api/roles': 'role_added',
  'PATCH /api/roles/:roleid': 'role_changed',
  'DELETE /api/roles/:roleid': 'role_removed',
  'POST /api/cameras': 'camera_added',
  'DELETE /api/cameras': 'camera_removed',
  'DELETE /api/cameras/:cameraname': 'camera_removed',
  'POST /api/shares': 'share_added',
  'DELETE /api/shares/:token': 'share_removed',
  'POST /api/automations/:id/trigger': 'automation_run',
  'POST /api/plugins': 'plugin_installed',
  'POST /api/plugins/install': 'plugin_installed',
  'POST /api/plugins/local': 'plugin_installed',
  'DELETE /api/plugins/:pluginname': 'plugin_removed',
  'DELETE /api/plugins/@:scope/:pluginname': 'plugin_removed',
  'PUT /api/plugins/:pluginname/restart': 'plugin_restarted',
  'PUT /api/plugins/@:scope/:pluginname/restart': 'plugin_restarted',
  'GET /api/backup/key': 'backup_key_loaded',
  'POST /api/backup/jobs': 'backup_created',
  'POST /api/backup/scheduler/run': 'backup_created',
  'POST /api/backup/download': 'backup_downloaded',
  'POST /api/backup/download/link': 'backup_downloaded',
  'GET /api/backup/scheduler/backups/:filename': 'backup_downloaded',
  'POST /api/backup/scheduler/backups/:filename/link': 'backup_downloaded',
  'POST /api/backup/restore/confirm': 'backup_restored',
  'PUT /api/server/restart': 'server_restarted',
  'POST /api/server/update': 'updates_installed',
  'POST /api/updates/run': 'updates_installed',
  'sensor.set': 'sensor_switched',
  'terminal.open': 'terminal_opened',
} as const;

const PLUGIN_ACTIONS = {
  'export:write': 'recordings_exported',
  'delete:write': 'recordings_deleted',
  'recordings:write': 'recordings_locked',
} as const;

export type AuditKind = (typeof ACTIONS)[keyof typeof ACTIONS] | (typeof PLUGIN_ACTIONS)[keyof typeof PLUGIN_ACTIONS];

export function auditKind({ action, right }: Pick<AuditItem, 'action' | 'right'>): AuditKind | undefined {
  if (action.startsWith('plugin.')) return PLUGIN_ACTIONS[right as keyof typeof PLUGIN_ACTIONS];
  return ACTIONS[action.replace(/\/$/, '') as keyof typeof ACTIONS];
}

export function auditAction({ action, right, result }: Pick<AuditItem, 'action' | 'right' | 'result'>): string {
  const { t } = i18n.global;
  const kind = auditKind({ action, right });
  if (kind === 'sign_in' && result !== 'done') return t('audit.action.sign_in_failed');
  if (kind) return t(`audit.action.${kind}`);
  return t(`audit.verb.${verbOf(action)}`, { area: auditArea(right) });
}

export function auditArea(right: AccessRight | undefined): string {
  const { t } = i18n.global;
  return right ? t(`access.area.${right.split(':')[0] as AccessArea}`) : t('audit.filter.account');
}

export function auditUser({ user }: Pick<AuditItem, 'user'>): string {
  return user?.name ?? user?.id ?? i18n.global.t('audit.field.unknown_user');
}

export function auditTargets({ user, targets }: Pick<AuditItem, 'user' | 'targets'>): AuditTarget[] {
  return targets?.filter(({ type, id }) => type !== 'user' || id !== user?.id) ?? [];
}

export function auditNames(things: { id?: string; name?: string }[] | undefined): string {
  return (things ?? []).flatMap(({ id, name }) => name ?? id ?? []).join(', ');
}

export function auditAbout(entry: Pick<AuditItem, 'user' | 'cameras' | 'targets'>): string {
  return auditNames(entry.cameras) || auditNames(auditTargets(entry));
}

export function auditChanges({ change }: Pick<AuditItem, 'change'>): AuditChange[] {
  const before = change?.before as (UserState & RoleState) | undefined;
  const after = change?.after as (UserState & RoleState) | undefined;
  const rows = (before ?? after)?.rights ? roleChanges(before, after) : userChanges(before, after);
  return rows.filter((row) => row.before !== row.after);
}

function verbOf(action: string): 'viewed' | 'added' | 'changed' | 'removed' {
  if (action.startsWith('GET ')) return 'viewed';
  if (action.startsWith('DELETE ')) return 'removed';
  return action.startsWith('POST ') ? 'added' : 'changed';
}

function roleChanges(before: RoleState | undefined, after: RoleState | undefined): AuditChange[] {
  const { t } = i18n.global;
  const level = (state: RoleState | undefined, area: AccessArea) => (state ? t(`access.level.${areaLevel(state.rights, area)}`) : '');
  const areas = ACCESS_GROUPS.flatMap((group) => group.areas).filter((area) => areaLevel(before?.rights ?? {}, area) !== areaLevel(after?.rights ?? {}, area));
  return [
    { label: t('common.field.name'), before: before?.name ?? '', after: after?.name ?? '' },
    ...areas.map((area) => ({ label: t(`access.area.${area}`), before: level(before, area), after: level(after, area) })),
  ];
}

function userChanges(before: UserState | undefined, after: UserState | undefined): AuditChange[] {
  return [{ label: i18n.global.t('account.user.role'), before: accessText(before), after: accessText(after) }];
}

function accessText(state: UserState | undefined): string {
  const { t } = i18n.global;
  if (!state) return '';
  if (state.role !== 'user') return t(`account.role.${state.role}`);

  return state.access
    .map(({ role, scope, overrides }) => {
      const places = scope === 'all' ? t('access.scope.all') : [...scope.rooms, ...scope.cameras].map(({ id, name }) => name ?? id).join(', ');
      const changed = Object.entries(overrides).map(([area, level]) => `${t(`access.area.${area as AccessArea}`)}: ${t(`access.level.${level}`)}`);
      return [`${roleName({ id: role.id, name: role.name ?? role.id, builtin: !role.name })} · ${places}`, ...changed].join('\n');
    })
    .join('\n');
}
