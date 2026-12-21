<template>
  <div>
    <div class="flex flex-col w-full gap-6">
      <div>
        <span class="card-title">{{ $t('views.settings.registered_users') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.registered_users_info') }}</span>

              <CuiDataTable
                ref="usersTableRef"
                :value="users?.result"
                :paginator="pagination.page! > 1 || (users?.result && users.result.length > 15)"
                data-key="_id"
                :loading="isLoading"
                :pt="CUI_DATA_TABLE_PT"
                striped-rows
                scrollable
              >
                <template #loading>
                  <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
                </template>

                <Column
                  field="username"
                  sortable
                  align-frozen="left"
                  :frozen="!mdBreakpoint"
                  :header="$t('views.settings.title_user')"
                  header-class="p-2 h-7 min-h-7 max-h-7 w-40 min-w-40 max-w-40"
                  class="p-2 h-7 min-h-7 max-h-7 w-40 min-w-40 max-w-40"
                >
                  <template #body="{ data }">
                    <div class="flex items-center gap-2" :data-row-id="data._id">
                      <CuiAvatar :src="data.avatar" :size="54" />
                      <div class="flex flex-col">
                        <span class="text-sm font-semibold text-color">{{ data.username }}</span>
                        <span class="text-xs text-muted">{{ data.role }}</span>
                      </div>
                    </div>
                  </template>
                </Column>

                <Column field="action" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                  <template #body>
                    <div class="cui-entry-tools justify-end">
                      <CuiEntryMore :disabled="isLoading" @click="userMenu.openFrom" />
                    </div>
                  </template>
                </Column>
              </CuiDataTable>

              <div class="flex flex-row items-end justify-end gap-2">
                <Button :loading="isLoading" class="cui-button-medium mr-4 md:mr-0" :label="$t('components.form.button.create_new_user')" @click="openUserDialog()" />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div>
        <span class="card-title">{{ $t('views.settings.logged_in_users') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.logged_in_users_info') }}</span>

              <CuiDataTable ref="sessionsTableRef" :value="sessions" :loading="sessionsLoading" :pt="CUI_DATA_TABLE_PT" striped-rows scrollable>
                <template #loading>
                  <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
                </template>

                <Column field="status" :header="''" style="width: 3rem">
                  <template #body="{ data }">
                    <div class="flex items-center justify-center">
                      <Badge
                        v-tooltip="{ value: data.is_current ? $t('components.user_table.you') : undefined }"
                        :style="{ background: data.is_current ? 'var(--primary-500)' : 'transparent' }"
                      />
                    </div>
                  </template>
                </Column>
                <Column field="device.name" sortable :header="$t('components.user_table.title_device')">
                  <template #body="{ data }">
                    <span class="font-medium block max-w-[200px] truncate" :data-row-id="data.id">{{ data.device.name }}</span>
                  </template>
                </Column>
                <Column field="device.ip" sortable :header="$t('components.user_table.title_address')">
                  <template #body="{ data }">
                    {{ data.device.ip ?? '-' }}
                  </template>
                </Column>
                <Column field="device.kind" sortable :header="$t('components.user_table.title_kind')" />
                <Column field="action" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                  <template #body="{ data }">
                    <div v-if="!data.is_current && !data.managed" class="cui-entry-tools justify-end">
                      <CuiEntryMore :disabled="revokeLoading" @click="sessionMenu.openFrom" />
                    </div>
                  </template>
                </Column>
                <template #empty>
                  <span class="text-muted text-sm">{{ $t('views.settings.no_sessions') }}</span>
                </template>
              </CuiDataTable>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="connectedApps?.length">
        <span class="card-title">{{ $t('views.settings.connected_apps.all_title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.connected_apps.all_info') }}</span>

              <CuiDataTable ref="appsTableRef" :value="connectedApps" data-key="id" :pt="CUI_DATA_TABLE_PT" striped-rows scrollable>
                <Column field="name" sortable :header="$t('views.settings.connected_apps.name_label')">
                  <template #body="{ data }">
                    <div class="flex flex-col min-w-0" :data-row-id="data.id">
                      <span class="text-sm font-semibold text-color truncate">{{ data.name || $t('views.settings.connected_apps.unnamed') }}</span>
                      <span class="text-xs text-muted truncate font-mono">{{ data.redirect.host }}</span>
                    </div>
                  </template>
                </Column>
                <Column field="username" sortable :header="$t('views.settings.connected_apps.user_label')" />
                <Column field="last_used_at" sortable :header="$t('views.settings.connected_apps.last_used')">
                  <template #body="{ data }">
                    <span class="text-xs text-muted">{{ formatRelativeTime(data.last_used_at) }}</span>
                  </template>
                </Column>
                <Column field="action" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                  <template #body="{ data }">
                    <div class="cui-entry-tools justify-end">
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

import { AuthQuery } from '@/api/routes/auth.js';
import { UsersQuery } from '@/api/routes/users.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { entryRowId } from '@/common/entryMenu.js';
import { formatRelativeTime } from '@/common/utils.js';
import { CUI_DATA_TABLE_PT } from '@/components/CuiDataTable/types.js';

import type { SecretCreatedProps } from '@/components/CuiDialog/templates/SecretCreated/types.js';
import type { UserFormProps } from '@/components/CuiDialog/templates/UserForm/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { AccountAppInfo, DBUser, PaginationQuery } from '@shared/types';

const SecretCreatedDialog = asyncComponent(() => import('@/components/CuiDialog/templates/SecretCreated/SecretCreated.vue'));
const UserFormDialog = asyncComponent(() => import('@/components/CuiDialog/templates/UserForm/UserForm.vue'));

const authQuery = new AuthQuery();
const usersQuery = new UsersQuery();

const dialog = useCuiDialog();
const { mdBreakpoint } = useSharedCuiBreakpoint();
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
const removingAppId = ref<string | null>(null);

const usersTableRef = useTemplateRef('usersTableRef');
const sessionsTableRef = useTemplateRef('sessionsTableRef');
const appsTableRef = useTemplateRef('appsTableRef');

const userMenu = useEntryMenu(usersTableRef, { selector: '.p-datatable-tbody > tr', items: userMenuItems });
const sessionMenu = useEntryMenu(sessionsTableRef, { selector: '.p-datatable-tbody > tr', items: sessionMenuItems });
const appMenu = useEntryMenu(appsTableRef, { selector: '.p-datatable-tbody > tr', items: appMenuItems });

const isLoading = computed(() => usersLoading.value || removeLoading.value);

const sessions = computed(() => userSessions.value ?? []);
const sessionsLoading = computed(() => Boolean(tokensLoading.value));

function userMenuItems(entry: HTMLElement): MenuItem[] {
  const user = users.value?.result.find((item) => item._id === entryRowId(entry));
  if (!user) return [];
  const master = user.role === 'master';
  return [
    { key: 'edit', label: t('views.settings.edit'), icon: EditIcon, disabled: isLoading.value, onClick: () => openUserDialog(user) },
    {
      key: 'reset_password',
      label: t('views.settings.reset_password'),
      icon: ResetPasswordIcon,
      hide: master || user._id === authStore.user?._id,
      disabled: isLoading.value,
      onClick: () => confirmPasswordReset(user),
    },
    {
      key: 'remove',
      label: t('views.settings.remove'),
      icon: TrashIcon,
      hide: master,
      disabled: isLoading.value,
      buttonProps: { severity: 'danger' },
      onClick: () => confirmRemoveUser(user),
    },
  ];
}

function sessionMenuItems(entry: HTMLElement): MenuItem[] {
  const session = sessions.value.find((item) => item.id === entryRowId(entry));
  if (!session || session.is_current || session.managed) return [];
  return [
    {
      key: 'revoke',
      label: t('views.settings.active_sessions.revoke'),
      icon: LogoutIcon,
      disabled: revokeLoading.value,
      buttonProps: { severity: 'danger' },
      onClick: () => revokeSession({ id: session.id }),
    },
  ];
}

function appMenuItems(entry: HTMLElement): MenuItem[] {
  const app = connectedApps.value?.find((item) => item.id === entryRowId(entry));
  if (!app) return [];
  return [
    {
      key: 'disconnect',
      label: t('views.settings.connected_apps.disconnect'),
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
      title: t('views.settings.connected_apps.disconnect_title'),
      contentText: t('views.settings.connected_apps.disconnect_confirm', { name: app.name || t('views.settings.connected_apps.unnamed') }),
      confirmText: t('views.settings.connected_apps.disconnect'),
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
      title: user ? t('components.dialog.title.edit_user') : t('components.dialog.title.create_new_user'),
      confirmText: user ? t('components.form.button.save') : t('components.form.button.add'),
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
      title: t('components.dialog.title.confirm'),
      contentText: t('views.settings.remove_user_confirm', { name: user.username }),
      confirmText: t('components.form.button.remove'),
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
      title: t('views.settings.reset_password'),
      contentText: t('views.settings.reset_password_confirm', { name: user.username }),
      confirmText: t('views.settings.reset_password'),
      confirmButtonProps: { severity: 'danger' },
    },
    onConfirm: async () => {
      try {
        const { startPassword } = await resetUserPassword({ username: user.username });
        openStartPasswordDialog(user.username, startPassword);
      } catch {
        // the mutation already shows the error
      }
    },
  });
}

function openStartPasswordDialog(username: string, startPassword: string) {
  dialog.openComponentDialog<SecretCreatedProps>(SecretCreatedDialog, {
    data: {
      title: t('views.settings.start_password'),
      confirmText: t('components.form.button.close'),
      hideCancelButton: true,
      contentProps: {
        secret: startPassword,
        warning: t('views.settings.start_password_info', { name: username }),
      },
    },
  });
}
</script>

<style scoped></style>
