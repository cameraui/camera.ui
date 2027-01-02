<template>
  <div>
    <div class="flex flex-col w-full gap-6">
      <div>
        <span class="card-title">{{ $t('account.user.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('account.user.description') }}</span>

              <CuiDataTable
                ref="usersTableRef"
                data-cui-usable
                :value="users?.result"
                :paginator="pagination.page! > 1 || (users?.result && users.result.length > 15)"
                data-key="_id"
                :loading="isLoading"
                :pt="CUI_DATA_TABLE_PT"
                striped-rows
                scrollable
                :row-class="() => ({ 'cursor-pointer': edits })"
                @row-click="edits && openUserDialog($event.data)"
              >
                <template #loading>
                  <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
                </template>

                <Column field="username" sortable :header="$t('common.field.user')" header-class="p-2 h-7 min-h-7 max-h-7" class="p-2 h-7 min-h-7 max-h-7 w-full max-w-0">
                  <template #body="{ data }">
                    <div class="flex items-center gap-2" :data-row-id="data._id">
                      <CuiAvatar :src="data.avatar" :size="54" />
                      <div class="flex min-w-0 flex-col">
                        <span class="truncate text-sm font-semibold text-color">{{ data.username }}</span>
                        <span class="truncate text-xs text-muted">{{ data.shared ? `${$t('account.user.shared')} · ${accessLabel(data)}` : accessLabel(data) }}</span>
                      </div>
                    </div>
                  </template>
                </Column>

                <Column field="action" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                  <template #body="{ data }">
                    <div v-if="userActions(data).some((item) => !item.hide)" class="cui-entry-tools justify-end">
                      <CuiEntryMore :disabled="isLoading" @click="userMenu.openFrom" />
                    </div>
                  </template>
                </Column>
              </CuiDataTable>

              <div v-if="edits" class="flex flex-row items-end justify-end gap-2">
                <Button :loading="isLoading" class="cui-button-medium mr-4 md:mr-0" :label="$t('account.user.create')" @click="openUserDialog()" />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div>
        <span class="card-title">{{ $t('access.roles.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('access.roles.description') }}</span>

              <CuiDataTable
                ref="rolesTableRef"
                data-cui-usable
                :value="roles"
                data-key="id"
                :loading="rolesLoading"
                :pt="CUI_DATA_TABLE_PT"
                striped-rows
                @row-click="openRoleDialog($event.data)"
              >
                <template #loading>
                  <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
                </template>

                <Column field="name" :header="$t('common.field.name')" header-class="p-2 pl-4" class="p-2 pl-4 w-full max-w-0 cursor-pointer">
                  <template #body="{ data }">
                    <div class="flex min-w-0 flex-col" :data-row-id="data.id">
                      <span class="flex items-center gap-2">
                        <span class="truncate text-sm font-semibold text-color">{{ roleName(data) }}</span>
                        <Tag v-if="data.builtin" severity="secondary" :value="$t('access.roles.builtin')" class="text-[10px] shrink-0" />
                      </span>
                      <span v-if="data.builtin" class="truncate text-xs text-muted">{{ $t(`access.role.${data.id as 'user'}_hint`) }}</span>
                    </div>
                  </template>
                </Column>
                <Column field="users" :header="$t('access.roles.users')" header-class="p-2 hidden sm:table-cell" class="p-2 whitespace-nowrap hidden sm:table-cell">
                  <template #body="{ data }">
                    <span class="text-xs text-muted">{{ data.users ? $t('access.roles.user_count', { count: data.users }) : '' }}</span>
                  </template>
                </Column>
                <Column field="action" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                  <template #body>
                    <div class="cui-entry-tools justify-end">
                      <CuiEntryMore @click="roleMenu.openFrom" />
                    </div>
                  </template>
                </Column>
              </CuiDataTable>

              <div v-if="edits" class="flex flex-row items-end justify-end gap-2">
                <input ref="roleFileInput" type="file" accept=".json,application/json" class="hidden" @change="importRole" />
                <Button severity="secondary" outlined class="cui-button-medium" :label="$t('access.roles.import')" @click="roleFileInput?.click()" />
                <Button class="cui-button-medium mr-4 md:mr-0" :label="$t('access.roles.create')" @click="openRoleDialog({ name: '', rights: {}, users: 0 })" />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div>
        <span class="card-title">{{ $t('account.session.all_title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('account.session.all_description') }}</span>

              <CuiDataTable ref="sessionsTableRef" :value="sessions" :loading="sessionsLoading" :pt="CUI_DATA_TABLE_PT" striped-rows scrollable>
                <template #loading>
                  <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
                </template>

                <Column field="status" :header="''" style="width: 3rem">
                  <template #body="{ data }">
                    <div class="flex items-center justify-center">
                      <Badge
                        v-tooltip="{ value: data.is_current ? $t('account.session.you') : undefined }"
                        :style="{ background: data.is_current ? 'var(--primary-500)' : 'transparent' }"
                      />
                    </div>
                  </template>
                </Column>
                <Column field="device.name" sortable :header="$t('common.field.device')">
                  <template #body="{ data }">
                    <span class="font-medium block max-w-[200px] truncate" :data-row-id="data.id">{{ data.device.name }}</span>
                  </template>
                </Column>
                <Column field="device.ip" sortable :header="$t('common.field.address')">
                  <template #body="{ data }">
                    {{ data.device.ip ?? '-' }}
                  </template>
                </Column>
                <Column field="device.kind" sortable :header="$t('common.field.type')">
                  <template #body="{ data }">{{ $t(`account.session_kind.${data.device.kind}`) }}</template>
                </Column>
                <Column field="action" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                  <template #body="{ data }">
                    <div v-if="edits && !data.is_current && !data.managed" class="cui-entry-tools justify-end">
                      <CuiEntryMore :disabled="revokeLoading" @click="sessionMenu.openFrom" />
                    </div>
                  </template>
                </Column>
                <template #empty>
                  <span class="text-muted text-sm">{{ $t('account.session.all_empty') }}</span>
                </template>
              </CuiDataTable>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="connectedApps?.length">
        <span class="card-title">{{ $t('account.app.all_title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('account.app.all_description') }}</span>

              <CuiDataTable ref="appsTableRef" :value="connectedApps" data-key="id" :pt="CUI_DATA_TABLE_PT" striped-rows scrollable>
                <Column field="name" sortable :header="$t('common.noun.app')">
                  <template #body="{ data }">
                    <div class="flex flex-col min-w-0" :data-row-id="data.id">
                      <span class="text-sm font-semibold text-color truncate">{{ data.name || $t('login.authorize.unnamed_app') }}</span>
                      <span class="text-xs text-muted truncate font-mono">{{ data.redirect.host }}</span>
                    </div>
                  </template>
                </Column>
                <Column field="username" sortable :header="$t('common.field.user')" />
                <Column field="last_used_at" sortable :header="$t('account.token.last_used')">
                  <template #body="{ data }">
                    <span class="text-xs text-muted">{{ formatRelativeTime(data.last_used_at) }}</span>
                  </template>
                </Column>
                <Column field="action" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                  <template #body="{ data }">
                    <div v-if="edits" class="cui-entry-tools justify-end">
                      <CuiEntryMore :disabled="removingAppId === data.id" @click="appMenu.openFrom" />
                    </div>
                  </template>
                </Column>
              </CuiDataTable>
            </div>
          </template>
        </Card>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import TrashIcon from '~icons/mdi/delete-outline';
import ResetPasswordIcon from '~icons/mdi/lock-reset';
import DisconnectIcon from '~icons/mdi/link-variant-off';
import LogoutIcon from '~icons/mdi/logout';
import EditIcon from '~icons/mdi/account-edit';
import CopyIcon from '~icons/mdi/content-copy';
import DownloadIcon from '~icons/mdi/download';
import PreviewIcon from '~icons/mdi/eye-outline';
import LogIcon from '~icons/mdi/history';
import PencilIcon from '~icons/mdi/pencil-outline';

import { AuthQuery } from '@/api/routes/auth.js';
import { CamerasQuery } from '@/api/routes/cameras.js';
import { RolesQuery } from '@/api/routes/roles.js';
import { RoomsQuery } from '@/api/routes/rooms.js';
import { UsersQuery } from '@/api/routes/users.js';
import { readRoleFile, roleName } from '@/common/accessRights.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { entryRowId } from '@/common/entryMenu.js';
import { formatList, formatRelativeTime } from '@/common/format.js';
import { CUI_DATA_TABLE_PT } from '@/components/CuiDataTable/types.js';

import type { RoleFormProps } from '@/components/CuiDialog/templates/RoleForm/types.js';
import type { SecretCreatedProps } from '@/components/CuiDialog/templates/SecretCreated/types.js';
import type { UserFormProps } from '@/components/CuiDialog/templates/UserForm/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { AccessGrant, AccountAppInfo, DBUser, PaginationQuery, RoleView } from '@shared/types';

const RoleFormDialog = asyncComponent(() => import('@/components/CuiDialog/templates/RoleForm/RoleForm.vue'));
const SecretCreatedDialog = asyncComponent(() => import('@/components/CuiDialog/templates/SecretCreated/SecretCreated.vue'));
const UserFormDialog = asyncComponent(() => import('@/components/CuiDialog/templates/UserForm/UserForm.vue'));

const authQuery = new AuthQuery();
const usersQuery = new UsersQuery();

const dialog = useCuiDialog();
const router = useRouter();
const toast = useCuiToast();
const { download } = useFileDownload();
const { t } = useI18n();

const authStore = useAuthStore();

const pagination = ref<PaginationQuery>({ pageSize: 15, page: 1 });
const sessionsPagination = ref<PaginationQuery>({ page: 1, pageSize: -1 });

const { data: users, isBusy: usersLoading } = usersQuery.getUsersQuery(pagination);
const { mutate: removeUser, isPending: removeLoading } = usersQuery.removeUserQuery();
const { mutateAsync: resetUserPassword } = usersQuery.resetUserPasswordQuery();
const { data: userSessions, isBusy: tokensLoading } = authQuery.listAllSessionsQuery(sessionsPagination);
const { mutate: revokeSession, isPending: revokeLoading } = authQuery.revokeSessionQuery();
const { data: connectedApps } = authQuery.listAllConnectedAppsQuery();
const { mutateAsync: removeConnectedApp } = authQuery.removeConnectedAppQuery();
const { mutate: startPreview } = authQuery.startPreviewQuery();
const { data: roles, isBusy: rolesLoading } = new RolesQuery().getRolesQuery();
const { mutate: removeRole } = new RolesQuery().removeRoleQuery();
const { data: cameras } = new CamerasQuery().getCamerasQuery(ref({ page: 1, pageSize: -1 }));
const { data: roomCatalog } = new RoomsQuery().getRoomsQuery();
const removingAppId = ref<string | null>(null);

const usersTableRef = useTemplateRef('usersTableRef');
const rolesTableRef = useTemplateRef('rolesTableRef');
const sessionsTableRef = useTemplateRef('sessionsTableRef');
const appsTableRef = useTemplateRef('appsTableRef');
const roleFileInput = useTemplateRef('roleFileInput');

const userMenu = useEntryMenu(usersTableRef, { selector: '.p-datatable-tbody > tr', items: userMenuItems });
const roleMenu = useEntryMenu(rolesTableRef, { selector: '.p-datatable-tbody > tr', items: roleMenuItems });
const sessionMenu = useEntryMenu(sessionsTableRef, { selector: '.p-datatable-tbody > tr', items: sessionMenuItems });
const appMenu = useEntryMenu(appsTableRef, { selector: '.p-datatable-tbody > tr', items: appMenuItems });

const edits = computed(() => can('users:write'));
const isLoading = computed(() => usersLoading.value || removeLoading.value);

const sessions = computed(() => userSessions.value ?? []);
const sessionsLoading = computed(() => Boolean(tokensLoading.value));

function userMenuItems(entry: HTMLElement): MenuItem[] {
  const user = users.value?.result.find((item) => item._id === entryRowId(entry));
  return user ? userActions(user) : [];
}

function userActions(user: DBUser): MenuItem[] {
  const master = user.role === 'master';
  const own = user._id === authStore.user?._id;
  return [
    { key: 'edit', label: t('common.action.edit'), icon: EditIcon, hide: !edits.value, disabled: isLoading.value, onClick: () => openUserDialog(user) },
    { key: 'preview', label: t('access.preview.action'), icon: PreviewIcon, hide: own || user.role !== 'user', onClick: () => startPreview({ username: user.username }) },
    {
      key: 'audit',
      label: t('audit.page.show'),
      icon: LogIcon,
      hide: !can('audit:read'),
      onClick: () => router.push({ path: '/audit', query: { user: user._id } }),
    },
    {
      key: 'reset_password',
      label: t('account.password.reset'),
      icon: ResetPasswordIcon,
      hide: !edits.value || master || own,
      disabled: isLoading.value,
      onClick: () => confirmPasswordReset(user),
    },
    {
      key: 'remove',
      label: t('common.action.remove'),
      icon: TrashIcon,
      hide: !edits.value || master,
      disabled: isLoading.value,
      buttonProps: { severity: 'danger' },
      onClick: () => confirmRemoveUser(user),
    },
  ];
}

function roleMenuItems(entry: HTMLElement): MenuItem[] {
  const role = roles.value?.find(({ id }) => id === entryRowId(entry));
  if (!role) return [];
  const changes = edits.value && !role.builtin;
  return [
    { key: 'view', label: t('access.roles.view'), icon: PreviewIcon, hide: changes, onClick: () => openRoleDialog(role) },
    { key: 'edit', label: t('common.action.edit'), icon: PencilIcon, hide: !changes, onClick: () => openRoleDialog(role) },
    { key: 'copy', label: t('common.action.copy'), icon: CopyIcon, hide: !edits.value, onClick: () => copyRole(role) },
    { key: 'export', label: t('access.roles.export'), icon: DownloadIcon, hide: role.builtin, onClick: () => exportRole(role) },
    {
      key: 'delete',
      label: t('access.roles.delete'),
      description: role.users ? t('access.roles.in_use') : undefined,
      icon: TrashIcon,
      hide: !changes,
      disabled: role.users > 0,
      buttonProps: { severity: 'danger' },
      onClick: () => confirmRemoveRole(role),
    },
  ];
}

function accessLabel({ role, access }: DBUser): string {
  if (role !== 'user') return t(`account.role.${role}`);
  return access?.length ? access.map(grantLabel).join(', ') : t('access.grant.nothing');
}

function grantLabel({ roleId, scope, overrides }: AccessGrant): string {
  const role = roles.value?.find(({ id }) => id === roleId);
  const name = role ? roleName(role) : t('access.grant.nothing');
  const adjusted = Object.keys(overrides).length ? ` (${t('access.grant.adjusted')})` : '';
  return `${name}${adjusted} · ${scope === 'all' ? t('access.scope.all') : formatList(placesOf(scope))}`;
}

function placesOf({ rooms, cameras: cameraIds }: Exclude<AccessGrant['scope'], 'all'>): string[] {
  return [
    ...(roomCatalog.value?.rooms ?? []).filter(({ id }) => rooms.includes(id)).map(({ name }) => name),
    ...(cameras.value?.result ?? []).filter(({ _id }) => cameraIds.includes(_id)).map(({ name }) => name),
  ];
}

function copyRole({ rights, ...role }: RoleView) {
  openRoleDialog({ name: t('access.roles.copy_name', { name: roleName(role) }), rights, users: 0 });
}

function exportRole({ name, rights }: RoleView) {
  const blob = new Blob([JSON.stringify({ name, rights }, null, 2)], { type: 'application/json' });
  download({ blob, filename: `${name.replace(/\s+/g, '_').toLowerCase()}.role.json` });
}

async function importRole(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  try {
    openRoleDialog({ ...readRoleFile(await file.text()), users: 0 }, t('access.roles.import'));
  } catch {
    toast.add({ severity: 'error', detail: t('access.roles.invalid_file'), life: 3000 });
  }
  input.value = '';
}

function openRoleDialog(role: RoleFormProps['role'] & Partial<Pick<RoleView, 'builtin'>>, title = t(role.id ? 'access.roles.edit' : 'access.roles.create')) {
  const readOnly = !edits.value || !!role.builtin;
  dialog.openComponentDialog<RoleFormProps>(RoleFormDialog, {
    data: {
      title: readOnly ? roleName(role as RoleView) : title,
      confirmText: t('common.action.save'),
      hideConfirmButton: readOnly,
      contentProps: {
        role: toRaw(role),
        takenNames: (roles.value ?? []).filter(({ id }) => id !== role.id).map(roleName),
        readOnly,
      },
    },
  });
}

function confirmRemoveRole(role: RoleView) {
  dialog.openTextDialog({
    data: {
      title: t('access.roles.delete'),
      contentText: t('access.roles.delete_confirm', { name: role.name }),
      confirmText: t('common.action.delete'),
      confirmButtonProps: { severity: 'danger' },
    },
    onConfirm: () => {
      removeRole({ id: role.id });
    },
  });
}

function sessionMenuItems(entry: HTMLElement): MenuItem[] {
  if (!edits.value) return [];
  const session = sessions.value.find((item) => item.id === entryRowId(entry));
  if (!session || session.is_current || session.managed) return [];
  return [
    {
      key: 'revoke',
      label: t('account.session.sign_out'),
      icon: LogoutIcon,
      disabled: revokeLoading.value,
      buttonProps: { severity: 'danger' },
      onClick: () => revokeSession({ id: session.id }),
    },
  ];
}

function appMenuItems(entry: HTMLElement): MenuItem[] {
  if (!edits.value) return [];
  const app = connectedApps.value?.find((item) => item.id === entryRowId(entry));
  if (!app) return [];
  return [
    {
      key: 'disconnect',
      label: t('common.action.disconnect'),
      icon: DisconnectIcon,
      disabled: removingAppId.value === app.id,
      buttonProps: { severity: 'danger' },
      onClick: () => confirmRemoveApp(app),
    },
  ];
}

function confirmRemoveApp(app: AccountAppInfo) {
  dialog.openTextDialog({
    data: {
      title: t('account.app.disconnect'),
      contentText: app.name ? t('account.app.disconnect_confirm', { name: app.name }) : t('account.app.disconnect_unnamed_confirm'),
      confirmText: t('common.action.disconnect'),
      confirmButtonProps: { severity: 'danger' },
    },
    onConfirm: async () => {
      removingAppId.value = app.id;
      try {
        await removeConnectedApp({ id: app.id });
      } catch {
        // the mutation already shows the error
      } finally {
        removingAppId.value = null;
      }
    },
  });
}

function openUserDialog(user?: DBUser) {
  dialog.openComponentDialog<UserFormProps>(UserFormDialog, {
    data: {
      title: user ? t('account.user.edit') : t('account.user.new'),
      confirmText: user ? t('common.action.save') : t('common.action.add'),
      loading: isLoading,
      contentProps: {
        user: toRaw(user),
        onStartPassword: openStartPasswordDialog,
      },
    },
  });
}

function confirmRemoveUser(user: DBUser) {
  dialog.openTextDialog({
    data: {
      title: t('common.message.confirm'),
      contentText: t('account.user.remove_confirm', { name: user.username }),
      confirmText: t('common.action.remove'),
      confirmButtonProps: { severity: 'danger' },
    },
    onConfirm: () => {
      removeUser({ username: user.username });
    },
  });
}

function confirmPasswordReset(user: DBUser) {
  dialog.openTextDialog({
    data: {
      title: t('account.password.reset'),
      contentText: t(user.shared ? 'account.password.shared_reset_confirm' : 'account.password.reset_confirm', { name: user.username }),
      confirmText: t('account.password.reset'),
      confirmButtonProps: { severity: 'danger' },
    },
    onConfirm: async () => {
      try {
        const { startPassword } = await resetUserPassword({ username: user.username });
        openStartPasswordDialog(user, startPassword);
      } catch {
        // the mutation already shows the error
      }
    },
  });
}

function openStartPasswordDialog({ username, shared }: Pick<DBUser, 'username' | 'shared'>, startPassword: string) {
  dialog.openComponentDialog<SecretCreatedProps>(SecretCreatedDialog, {
    data: {
      title: t('account.password.start'),
      confirmText: t('common.action.close'),
      hideCancelButton: true,
      contentProps: {
        secret: startPassword,
        warning: t(shared ? 'account.password.shared_start_description' : 'account.password.start_description', { name: username }),
      },
    },
  });
}
</script>

<style scoped></style>
