<template>
  <div>
    <div class="flex flex-col w-full gap-6">
      <template v-if="firststeps">
        <Form ref="formRef" :validation-schema="firststepsSchema" class="flex flex-col w-full gap-6">
          <div class="relative">
            <div class="image-upload rounded-full z-1">
              <label for="file-input">
                <CuiAvatar :src="avatarSrc" :size="64" :show-border="false" class="cursor-pointer" />
                <input id="file-input" type="file" class="hidden" accept="image/png,image/jpeg,image/jpg" @change="changeInput($event)" />
              </label>
            </div>

            <span class="card-title">{{ $t('account.profile.title') }}</span>
            <Card class="cui-card">
              <template #content>
                <div class="flex flex-col gap-6">
                  <Field v-slot="{ field, errors }" :model-value="user?.username" name="username" as="div" class="flex flex-col field-gap">
                    <label for="username" class="cui-label">{{ $t('common.field.username') }}</label>
                    <InputGroup>
                      <InputText v-bind="field" :invalid="errors.length > 0" type="text" />
                    </InputGroup>
                    <Transition name="fade">
                      <ErrorMessage name="username" class="cui-input-error" />
                    </Transition>
                  </Field>
                </div>
              </template>
            </Card>
          </div>

          <div>
            <span class="card-title">{{ $t('common.field.password') }}</span>
            <Card class="cui-card">
              <template #content>
                <div class="flex flex-col gap-6">
                  <Field v-slot="{ field, errors }" name="password" as="div" class="flex flex-col field-gap">
                    <label for="password" class="cui-label">{{ $t('account.password.new') }}</label>
                    <InputGroup>
                      <Password :invalid="errors.length > 0" v-bind="field" :feedback="false" toggle-mask />
                    </InputGroup>
                    <Transition name="fade">
                      <ErrorMessage name="password" class="cui-input-error" />
                    </Transition>
                  </Field>

                  <Field v-slot="{ field, errors }" name="passwordConfirm" as="div" class="flex flex-col field-gap">
                    <label for="passwordConfirm" class="cui-label">{{ $t('account.password.confirm') }}</label>
                    <InputGroup>
                      <Password :invalid="errors.length > 0" v-bind="field" :feedback="false" toggle-mask />
                    </InputGroup>
                    <Transition name="fade">
                      <ErrorMessage name="passwordConfirm" class="cui-input-error" />
                    </Transition>
                  </Field>
                </div>
              </template>
            </Card>
          </div>
        </Form>
      </template>

      <template v-else>
        <div class="relative">
          <div class="image-upload rounded-full z-1">
            <label for="file-input">
              <CuiAvatar :src="avatarSrc" :size="64" :show-border="false" :class="{ 'cursor-pointer': !isSharedAccount() }" />
              <input v-if="!isSharedAccount()" id="file-input" type="file" class="hidden" accept="image/png,image/jpeg,image/jpg" @change="changeInput($event)" />
            </label>
          </div>

          <span class="card-title">{{ $t('account.profile.title') }}</span>
          <Card class="cui-card">
            <template #content>
              <div class="flex flex-col gap-6">
                <span class="text-sm pr-24">{{ $t(isSharedAccount() ? 'account.profile.shared_description' : 'account.profile.description') }}</span>

                <div class="flex flex-col field-gap">
                  <label class="cui-label">{{ $t('common.field.username') }}</label>
                  <InputGroup>
                    <InputText :model-value="user?.username" readonly type="text" />
                  </InputGroup>
                </div>

                <div v-if="!isIngress && !isSharedAccount()" class="flex gap-2 justify-end">
                  <Button v-if="!isProxy" severity="secondary" class="cui-button-medium" :label="$t('account.profile.change_username')" @click="openUsernameDialog" />
                  <Button severity="secondary" class="cui-button-medium" :label="$t('account.password.change')" @click="openPasswordDialog" />
                </div>
              </div>
            </template>
          </Card>
        </div>

        <div v-if="!isSharedAccount()">
          <span class="card-title">{{ $t('account.two_factor.title') }}</span>
          <Card class="cui-card">
            <template #content>
              <div v-if="is2FALoading" class="flex justify-center py-6">
                <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
              </div>

              <Transition v-else name="fade" mode="out-in">
                <div v-if="!twoFactorStatus?.enabled && !setupData && !setupLoading" key="initial" class="flex flex-col gap-6">
                  <div class="flex flex-col gap-1">
                    <span class="tfa-row-title">{{ $t('account.two_factor.title') }}</span>
                    <span class="tfa-row-description">{{ $t('account.two_factor.description') }}</span>
                  </div>
                  <Button class="cui-button-medium ml-auto" :label="$t('account.two_factor.set_up')" @click="startSetup" />
                </div>

                <div v-else-if="!twoFactorStatus?.enabled && setupLoading" key="loading" class="flex flex-col items-center py-8 gap-3">
                  <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
                  <span class="text-sm text-muted">{{ $t('account.two_factor.loading_code') }}</span>
                </div>

                <div v-else-if="!twoFactorStatus?.enabled && setupData" key="setup" class="tfa-setup">
                  <div class="tfa-setup-qr">
                    <a :href="otpauthUri">
                      <CuiQRCode :value="otpauthUri" :size="160" :logo-size="36" />
                    </a>
                    <p class="text-sm text-muted text-center mt-3">{{ $t('account.two_factor.scan_code') }}</p>
                  </div>

                  <div class="flex flex-col gap-5 flex-1">
                    <div class="flex flex-col field-gap">
                      <label class="cui-label">{{ $t('account.two_factor.manual_code') }}</label>
                      <InputGroup>
                        <InputText :model-value="setupData?.secret" readonly class="font-mono text-sm" />
                        <CuiCopyAddon :value="setupData?.secret" />
                      </InputGroup>
                    </div>

                    <div class="flex flex-col field-gap">
                      <label class="cui-label">{{ $t('account.two_factor.enter_code') }}</label>
                      <InputOtp v-model="setupCode" :length="6" integer-only />
                    </div>

                    <div class="flex gap-2 justify-end">
                      <Button severity="secondary" class="cui-button-medium" :label="$t('common.action.cancel')" @click="cancelSetup" />
                      <Button
                        class="cui-button-medium"
                        :label="$t('account.two_factor.enable')"
                        :loading="enableLoading"
                        :disabled="setupCode.length < 6"
                        @click="enable2FA"
                      />
                    </div>
                  </div>
                </div>

                <div v-else key="enabled" class="flex flex-col gap-6">
                  <div class="tfa-row tfa-row-enabled">
                    <div class="tfa-status-icon">
                      <i-mdi:shield-check class="w-5 h-5" />
                    </div>
                    <div class="tfa-row-content">
                      <span class="tfa-row-title">{{ $t('account.two_factor.enabled') }}</span>
                    </div>
                  </div>

                  <div v-if="twoFactorStatus?.backupCodesCount !== undefined" class="tfa-backup-info">
                    <i-mdi:key class="w-4 h-4" />
                    <span>{{
                      $t('account.two_factor.backup_code_count', {
                        count: twoFactorStatus.backupCodesCount,
                      })
                    }}</span>
                  </div>

                  <div class="flex gap-2 justify-end">
                    <Button severity="secondary" class="cui-button-medium" :label="$t('account.two_factor.renew_backup_codes')" @click="openRegenerateDialog" />
                    <Button severity="danger" outlined class="cui-button-medium" :label="$t('account.two_factor.disable')" @click="openDisableDialog" />
                  </div>
                </div>
              </Transition>
            </template>
          </Card>
        </div>

        <div v-if="biometricCardVisible">
          <span class="card-title">{{ $t('account.biometric.title') }}</span>
          <Card class="cui-card">
            <template #content>
              <CuiToggleRow plain :label="$t('account.biometric.enable')" :hint="$t('account.biometric.enable_hint')">
                <ToggleSwitch :model-value="biometricEnabled" :loading="biometricToggling" @update:model-value="onToggleBiometric" />
              </CuiToggleRow>
            </template>
          </Card>
        </div>

        <div v-if="apiTokensVisible">
          <span class="card-title">{{ $t('account.token.title') }}</span>
          <Card class="cui-card">
            <template #content>
              <div class="flex flex-col gap-6">
                <span class="text-sm">{{ $t('account.token.description') }}</span>

                <CuiDataTable ref="tokensTableRef" :value="apiTokens ?? []" data-key="id" :loading="apiTokensLoading" :pt="CUI_DATA_TABLE_PT" striped-rows scrollable>
                  <template #loading>
                    <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
                  </template>

                  <template #empty>
                    <span class="text-muted text-sm">{{ $t('account.token.empty') }}</span>
                  </template>

                  <Column field="name" sortable :header="$t('common.field.name')" header-class="p-2 h-7 min-h-7 max-h-7" class="p-2 h-7 min-h-7 max-h-7">
                    <template #body="{ data }">
                      <div class="flex items-center gap-3" :data-row-id="data.id">
                        <KeyIcon class="cui-session-icon" />
                        <div class="flex flex-col min-w-0">
                          <span class="flex items-center gap-2">
                            <span class="text-sm font-semibold text-color truncate">{{ data.name }}</span>
                            <Tag v-if="data.limit" severity="secondary" :value="$t('access.token.limited')" class="text-[10px] shrink-0" />
                          </span>
                          <span class="text-xs text-muted truncate font-mono">{{ data.token_hint }}</span>
                        </div>
                      </div>
                    </template>
                  </Column>

                  <Column field="last_seen_at" sortable :header="$t('account.token.last_used')" header-class="p-2 h-7 min-h-7 max-h-7" class="p-2 h-7 min-h-7 max-h-7">
                    <template #body="{ data }">
                      <span class="text-xs text-muted">
                        {{ data.last_seen_at > data.created_at ? formatRelativeTime(data.last_seen_at) : $t('common.time.never') }}
                      </span>
                    </template>
                  </Column>

                  <Column field="action" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                    <template #body="{ data }">
                      <div class="cui-entry-tools justify-end">
                        <CuiEntryMore :disabled="revokingTokenId === data.id" @click="tokenMenu.openFrom" />
                      </div>
                    </template>
                  </Column>
                </CuiDataTable>

                <div class="flex flex-row items-end justify-end gap-2">
                  <Button :loading="createTokenLoading" class="cui-button-medium mr-4 md:mr-0" :label="$t('account.token.create')" @click="onCreateApiToken" />
                </div>
              </div>
            </template>
          </Card>
        </div>

        <div v-if="connectedApps?.length">
          <span class="card-title">{{ $t('account.app.title') }}</span>
          <Card class="cui-card">
            <template #content>
              <div class="flex flex-col gap-6">
                <span class="text-sm">{{ $t('account.app.description') }}</span>

                <CuiDataTable ref="appsTableRef" :value="connectedApps" data-key="id" :pt="CUI_DATA_TABLE_PT" striped-rows scrollable>
                  <Column field="name" sortable :header="$t('common.noun.app')" header-class="p-2 h-7 min-h-7 max-h-7" class="p-2 h-7 min-h-7 max-h-7">
                    <template #body="{ data }">
                      <div class="flex items-center gap-3" :data-row-id="data.id">
                        <i-mdi:connection class="cui-session-icon" />
                        <div class="flex flex-col min-w-0">
                          <span class="text-sm font-semibold text-color truncate">{{ data.name || $t('login.authorize.unnamed_app') }}</span>
                          <span class="text-xs text-muted truncate font-mono">{{ data.redirect.host }}</span>
                        </div>
                      </div>
                    </template>
                  </Column>

                  <Column field="last_used_at" sortable :header="$t('account.token.last_used')" header-class="p-2 h-7 min-h-7 max-h-7" class="p-2 h-7 min-h-7 max-h-7">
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

        <div>
          <span class="card-title">{{ $t('account.session.title') }}</span>
          <Card class="cui-card">
            <template #content>
              <div class="flex flex-col gap-6">
                <span class="text-sm">{{ $t(isSharedAccount() ? 'account.session.shared_description' : 'account.session.description') }}</span>

                <CuiDataTable ref="sessionsTableRef" :value="sessions ?? []" data-key="id" :loading="sessionsLoading" :pt="CUI_DATA_TABLE_PT" striped-rows scrollable>
                  <template #loading>
                    <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
                  </template>

                  <template #empty>
                    <span class="text-muted text-sm">{{ $t('account.session.empty') }}</span>
                  </template>

                  <Column
                    field="device"
                    sortable
                    sort-field="device.name"
                    :header="$t('common.field.device')"
                    header-class="p-2 h-7 min-h-7 max-h-7"
                    class="p-2 h-7 min-h-7 max-h-7"
                  >
                    <template #body="{ data }">
                      <div class="flex items-center gap-3" :data-row-id="data.id">
                        <component :is="iconForKind(data.device.kind)" class="cui-session-icon" />
                        <div class="flex flex-col min-w-0">
                          <div class="flex items-center gap-2">
                            <span class="text-sm font-semibold text-color truncate">{{ data.device.name }}</span>
                            <Tag v-if="data.is_current" severity="success" :value="$t('common.field.this_device')" class="cui-session-tag" />
                          </div>
                          <span class="text-xs text-muted truncate">{{ data.device.ip || '—' }}</span>
                        </div>
                      </div>
                    </template>
                  </Column>

                  <Column field="action" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                    <template #body="{ data }">
                      <div v-if="!data.is_current && !data.managed" class="cui-entry-tools justify-end">
                        <CuiEntryMore :disabled="revokingId === data.id" @click="sessionMenu.openFrom" />
                      </div>
                    </template>
                  </Column>
                </CuiDataTable>

                <div v-if="otherSessionsCount > 0" class="flex flex-row items-end justify-end gap-2">
                  <Button
                    severity="danger"
                    outlined
                    :loading="revokeAllLoading"
                    class="cui-button-medium mr-4 md:mr-0"
                    :label="$t('account.session.sign_out_count', { count: otherSessionsCount })"
                    @click="onRevokeOthers"
                  />
                </div>
              </div>
            </template>
          </Card>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { validationError } from '@shared/types';
import { ErrorMessage, Field, Form } from 'vee-validate';
import { z } from 'zod';
import PhoneIcon from '~icons/mdi/cellphone';
import KeyIcon from '~icons/mdi/key-variant';
import LaptopIcon from '~icons/mdi/laptop';
import DisconnectIcon from '~icons/mdi/link-variant-off';
import LogoutIcon from '~icons/mdi/logout';
import TvIcon from '~icons/mdi/television';
import TrashIcon from '~icons/mdi/delete-outline';

import { AuthQuery } from '@/api/routes/auth.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { isHaIngress, isProxySignIn } from '@/common/base.js';
import { entryRowId } from '@/common/entryMenu.js';
import { formatRelativeTime } from '@/common/format.js';
import { readImgUpload } from '@/common/utils.js';
import { CUI_DATA_TABLE_PT } from '@/components/CuiDataTable/types.js';
import { checkBiometryAvailable, clearCredentials, hasStoredCredentials } from '@/composables/useBiometricCredentials.js';
import { getServerKey } from '@/connection/index.js';
import { userPasswordSchema } from '@/schemas/users.schema.js';

import type { ChangePasswordProps } from '@/components/CuiDialog/templates/ChangePassword/types.js';
import type { ChangeUsernameProps } from '@/components/CuiDialog/templates/ChangeUsername/types.js';
import type { CreateApiTokenProps, NewApiToken } from '@/components/CuiDialog/templates/CreateApiToken/types.js';
import type { SecretCreatedProps } from '@/components/CuiDialog/templates/SecretCreated/types.js';
import type { TwoFactorBackupCodesProps } from '@/components/CuiDialog/templates/TwoFactorBackupCodes/types.js';
import type { TwoFactorDisableProps } from '@/components/CuiDialog/templates/TwoFactorDisable/types.js';
import type { TwoFactorRegenerateProps } from '@/components/CuiDialog/templates/TwoFactorRegenerate/types.js';
import type { TwoFactorSetupProps } from '@/components/CuiDialog/templates/TwoFactorSetup/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { ApiTokenInfo, ClientKind, ConnectedAppInfo } from '@shared/types';

const ChangePasswordDialog = asyncComponent(() => import('@/components/CuiDialog/templates/ChangePassword/ChangePassword.vue'));
const ChangeUsernameDialog = asyncComponent(() => import('@/components/CuiDialog/templates/ChangeUsername/ChangeUsername.vue'));
const CreateApiTokenDialog = asyncComponent(() => import('@/components/CuiDialog/templates/CreateApiToken/CreateApiToken.vue'));
const SecretCreatedDialog = asyncComponent(() => import('@/components/CuiDialog/templates/SecretCreated/SecretCreated.vue'));
const TwoFactorBackupCodesDialog = asyncComponent(() => import('@/components/CuiDialog/templates/TwoFactorBackupCodes/TwoFactorBackupCodes.vue'));
const TwoFactorDisableDialog = asyncComponent(() => import('@/components/CuiDialog/templates/TwoFactorDisable/TwoFactorDisable.vue'));
const TwoFactorRegenerateDialog = asyncComponent(() => import('@/components/CuiDialog/templates/TwoFactorRegenerate/TwoFactorRegenerate.vue'));
const TwoFactorSetupDialog = asyncComponent(() => import('@/components/CuiDialog/templates/TwoFactorSetup/TwoFactorSetup.vue'));

const authQuery = new AuthQuery();

const props = defineProps<{
  firststeps?: boolean;
}>();

const dialog = useCuiDialog();
const toast = useCuiToast();
const { t } = useI18n();
const { firststeps } = toRefs(props);

const authStore = useAuthStore();
const { user } = storeToRefs(authStore);

const { data: twoFactorStatus, isLoading: is2FALoading } = authQuery.toggleQueryActivator('get2FAStatusQuery', !firststeps.value).get2FAStatusQuery();
const { mutateAsync: setup2FAFn, isPending: setupLoading } = authQuery.setup2FAQuery();
const { mutateAsync: enable2FAFn, isPending: enableLoading } = authQuery.enable2FAQuery();
const { data: sessions, isBusy: sessionsLoading } = authQuery.toggleQueryActivator('listSessionsQuery', !firststeps.value).listSessionsQuery({ page: 1, pageSize: -1 });
const { mutateAsync: revokeSession } = authQuery.revokeSessionQuery();
const { mutateAsync: revokeOtherSessions } = authQuery.revokeOtherSessionsQuery();
const { data: apiTokens, isBusy: apiTokensLoading } = authQuery.toggleQueryActivator('listApiTokensQuery', !firststeps.value && !isSharedAccount()).listApiTokensQuery();
const { mutateAsync: createApiToken, isPending: createTokenLoading } = authQuery.createApiTokenQuery();
const { mutateAsync: revokeApiToken } = authQuery.revokeApiTokenQuery();
const { data: connectedApps } = authQuery.toggleQueryActivator('listConnectedAppsQuery', !firststeps.value && !isSharedAccount()).listConnectedAppsQuery();
const { mutateAsync: removeConnectedApp } = authQuery.removeConnectedAppQuery();

const firststepsSchema = z
  .object({
    username: z.string().min(1),
    password: userPasswordSchema,
    passwordConfirm: z.string().min(1),
  })
  .refine((data) => data.password === data.passwordConfirm, {
    ...validationError('passwords_mismatch'),
    path: ['passwordConfirm'],
  });

const isIngress = isHaIngress();
const isProxy = isProxySignIn();

const formRef = useTemplateRef<InstanceType<typeof Form>>('formRef');
const tokensTableRef = useTemplateRef('tokensTableRef');
const appsTableRef = useTemplateRef('appsTableRef');
const sessionsTableRef = useTemplateRef('sessionsTableRef');

const avatarSrc = ref('avatar');

const setupData = ref<{ secret: string } | null>(null);
const setupCode = ref('');

const revokingId = ref<string | null>(null);
const revokeAllLoading = ref(false);
const revokingTokenId = ref<string | null>(null);
const removingAppId = ref<string | null>(null);

const biometryAvailable = ref(false);
const biometricEnabled = ref(false);
const biometricToggling = ref(false);

const tokenMenu = useEntryMenu(tokensTableRef, { selector: '.p-datatable-tbody > tr', items: tokenMenuItems });
const appMenu = useEntryMenu(appsTableRef, { selector: '.p-datatable-tbody > tr', items: appMenuItems });
const sessionMenu = useEntryMenu(sessionsTableRef, { selector: '.p-datatable-tbody > tr', items: sessionMenuItems });

const biometricCardVisible = computed(() => __CAPACITOR__ && biometryAvailable.value && !firststeps.value);
const apiTokensVisible = computed(() => !isSharedAccount() && (!isIngress || user.value?.role === 'master'));

const otherSessionsCount = computed(() => (sessions.value ?? []).filter((s) => !s.is_current && !s.managed).length);

const otpauthUri = computed(() => {
  if (!setupData.value?.secret || !user.value?.username) return '';
  const issuer = encodeURIComponent('camera.ui');
  const label = encodeURIComponent(`camera.ui:${user.value.username}`);
  return `otpauth://totp/${label}?secret=${setupData.value.secret}&issuer=${issuer}`;
});

function tokenMenuItems(entry: HTMLElement): MenuItem[] {
  const token = apiTokens.value?.find((item) => item.id === entryRowId(entry));
  if (!token) return [];
  return [
    {
      key: 'revoke',
      label: t('common.action.revoke'),
      icon: TrashIcon,
      disabled: revokingTokenId.value === token.id,
      buttonProps: { severity: 'danger' },
      onClick: () => onRevokeApiToken(token),
    },
  ];
}

function appMenuItems(entry: HTMLElement): MenuItem[] {
  const app = connectedApps.value?.find((item) => item.id === entryRowId(entry));
  if (!app) return [];
  return [
    {
      key: 'disconnect',
      label: t('common.action.disconnect'),
      icon: DisconnectIcon,
      disabled: removingAppId.value === app.id,
      buttonProps: { severity: 'danger' },
      onClick: () => onRemoveConnectedApp(app),
    },
  ];
}

function sessionMenuItems(entry: HTMLElement): MenuItem[] {
  const session = sessions.value?.find((item) => item.id === entryRowId(entry));
  if (!session || session.is_current || session.managed) return [];
  return [
    {
      key: 'revoke',
      label: t('account.session.sign_out'),
      icon: LogoutIcon,
      disabled: revokingId.value === session.id,
      buttonProps: { severity: 'danger' },
      onClick: () => onRevoke(session.id),
    },
  ];
}

function iconForKind(kind: ClientKind) {
  if (kind === 'tv') return TvIcon;
  return kind === 'native' ? PhoneIcon : LaptopIcon;
}

async function onRevoke(id: string): Promise<void> {
  revokingId.value = id;
  try {
    await revokeSession({ id });
  } catch (error: any) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  } finally {
    revokingId.value = null;
  }
}

function onCreateApiToken(): void {
  dialog.openComponentDialog<CreateApiTokenProps>(CreateApiTokenDialog, {
    data: {
      title: t('account.token.create'),
      confirmText: t('common.action.create'),
      contentProps: {
        existingNames: (apiTokens.value ?? []).map((token) => token.name),
      },
    },
    onConfirm: async (token: NewApiToken | null) => {
      if (!token) return;
      try {
        const created = await createApiToken(token);
        openApiTokenCreatedDialog(created.token);
      } catch (error: any) {
        toast.add({ severity: 'error', detail: error, life: 3000 });
      }
    },
  });
}

function openApiTokenCreatedDialog(token: string): void {
  dialog.openComponentDialog<SecretCreatedProps>(SecretCreatedDialog, {
    data: {
      title: t('account.token.created'),
      confirmText: t('common.action.close'),
      hideCancelButton: true,
      contentProps: {
        secret: token,
        warning: t('account.token.created_warning'),
      },
    },
  });
}

function onRevokeApiToken(token: ApiTokenInfo): void {
  dialog.openTextDialog({
    data: {
      title: t('account.token.revoke'),
      contentText: t('account.token.revoke_confirm', { name: token.name }),
      confirmText: t('common.action.revoke'),
      confirmButtonProps: { severity: 'danger' },
    },
    onConfirm: async () => {
      revokingTokenId.value = token.id;
      try {
        await revokeApiToken({ id: token.id });
      } catch (error: any) {
        toast.add({ severity: 'error', detail: error, life: 3000 });
      } finally {
        revokingTokenId.value = null;
      }
    },
  });
}

function onRemoveConnectedApp(app: ConnectedAppInfo): void {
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
      } catch (error: any) {
        toast.add({ severity: 'error', detail: error, life: 3000 });
      } finally {
        removingAppId.value = null;
      }
    },
  });
}

function onRevokeOthers(): void {
  dialog.openTextDialog({
    data: {
      title: t('account.session.sign_out_others'),
      contentText: t('account.session.sign_out_others_confirm', { count: otherSessionsCount.value }),
      confirmText: t('account.session.sign_out'),
      confirmButtonProps: { severity: 'danger' },
    },
    onConfirm: async () => {
      revokeAllLoading.value = true;
      try {
        await revokeOtherSessions();
      } catch (error: any) {
        toast.add({ severity: 'error', detail: error, life: 3000 });
      } finally {
        revokeAllLoading.value = false;
      }
    },
  });
}

async function startSetup(): Promise<void> {
  // behind Home Assistant or a proxy the account never typed a password
  if (isIngress || isProxy) {
    try {
      setupData.value = await setup2FAFn({});
    } catch (error: any) {
      toast.add({ severity: 'error', detail: error, life: 3000 });
    }
    return;
  }

  dialog.openComponentDialog<TwoFactorSetupProps>(TwoFactorSetupDialog, {
    data: {
      title: t('account.two_factor.set_up'),
      confirmText: t('common.action.next'),
      contentProps: {
        onSetup: (secret: string) => {
          setupData.value = { secret };
        },
      },
    },
  });
}

function cancelSetup(): void {
  setupData.value = null;
  setupCode.value = '';
}

async function enable2FA(): Promise<void> {
  try {
    const response = await enable2FAFn({ code: setupCode.value });
    cancelSetup();
    toast.add({ severity: 'success', detail: t('account.two_factor.turned_on'), life: 3000 });

    openBackupCodesDialog(response.backupCodes);
  } catch (error: any) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

function openDisableDialog(): void {
  dialog.openComponentDialog<TwoFactorDisableProps>(TwoFactorDisableDialog, {
    data: {
      title: t('account.two_factor.disable'),
      confirmText: t('account.two_factor.disable'),
      confirmButtonProps: { severity: 'danger' },
      contentProps: {},
    },
  });
}

function openRegenerateDialog(): void {
  dialog.openComponentDialog<TwoFactorRegenerateProps>(TwoFactorRegenerateDialog, {
    data: {
      title: t('account.two_factor.renew_backup_codes'),
      confirmText: t('account.two_factor.renew_backup_codes'),
      contentProps: {
        onBackupCodesGenerated: (codes: string[]) => {
          openBackupCodesDialog(codes);
        },
      },
    },
  });
}

function openBackupCodesDialog(codes: string[]): void {
  dialog.openComponentDialog<TwoFactorBackupCodesProps>(TwoFactorBackupCodesDialog, {
    data: {
      title: t('account.two_factor.backup_codes'),
      confirmText: t('common.action.close'),
      hideCancelButton: true,
      contentProps: {
        backupCodes: codes,
      },
    },
  });
}

function openUsernameDialog(): void {
  dialog.openComponentDialog<ChangeUsernameProps>(ChangeUsernameDialog, {
    data: {
      title: t('account.profile.change_username'),
      confirmText: t('common.action.save'),
      contentProps: {},
    },
  });
}

function openPasswordDialog(): void {
  dialog.openComponentDialog<ChangePasswordProps>(ChangePasswordDialog, {
    data: {
      title: t('account.password.change'),
      confirmText: t('common.action.save'),
      contentProps: {},
    },
  });
}

async function changeInput(event: any): Promise<void> {
  const picked = (event.target as HTMLInputElement).files?.[0];
  const previous = avatarSrc.value;
  avatarSrc.value = (await readImgUpload(event)) ?? previous;
  if (!picked || firststeps.value) return;

  const formData = new FormData();
  formData.append('upload', picked);

  try {
    await authStore.updateUser(undefined, formData);
    toast.add({ severity: 'success', detail: t('account.profile.updated'), life: 3000 });
  } catch {
    // the mutation already shows the error
    avatarSrc.value = previous;
  }
}

async function refreshBiometricState(): Promise<void> {
  if (!__CAPACITOR__) return;
  const [biometry, hasCreds] = await Promise.all([checkBiometryAvailable(), hasStoredCredentials(getServerKey())]);
  biometryAvailable.value = biometry.available;
  biometricEnabled.value = hasCreds;
}

async function onToggleBiometric(next: boolean): Promise<void> {
  if (next === biometricEnabled.value) return;
  // enabling needs fresh credentials, the password is not kept after login
  if (next) {
    toast.add({ severity: 'info', detail: t('account.biometric.sign_in_again'), life: 3000 });
    return;
  }
  biometricToggling.value = true;
  try {
    await clearCredentials(getServerKey());
    biometricEnabled.value = false;
    toast.add({ severity: 'success', detail: t('account.biometric.credentials_removed'), life: 3000 });
  } finally {
    biometricToggling.value = false;
  }
}

onMounted(() => {
  refreshBiometricState();
});

defineExpose({
  formRef,
});
</script>

<style scoped>
.image-upload {
  position: absolute;
  right: 30px;
  top: -15px;
  border: 6px solid var(--ground-background);
}

.tfa-row {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.tfa-row-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.tfa-row-title {
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--p-text-color);
}

.tfa-row-description {
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
  line-height: 1.4;
}

.tfa-row-enabled {
  padding: 0.75rem;
  background: color-mix(in srgb, var(--p-green-500) 10%, transparent);
  border-radius: 8px;
}

.tfa-status-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--p-green-500) 15%, transparent);
  color: var(--p-green-500);
  flex-shrink: 0;
}

.tfa-backup-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 0.75rem;
  background: var(--p-form-field-background);
  border-radius: 8px;
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}

.tfa-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.25rem;
}

.tfa-setup {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

@media (min-width: 768px) {
  .tfa-setup {
    flex-direction: row;
    align-items: flex-start;
    gap: 2rem;
  }
}

.tfa-setup-qr {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
}

.cui-session-icon {
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  color: var(--p-text-muted-color);
}

.cui-session-tag {
  font-size: 0.6875rem;
  padding: 0.0625rem 0.375rem;
  flex-shrink: 0;
}
</style>
