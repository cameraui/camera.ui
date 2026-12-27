<template>
  <CuiScreen brand center :back="canGoBack || showCloudButton" :subtitle="serverName" @back="onBack">
    <Transition name="fade-switch" mode="out-in">
      <div v-if="showConnecting" key="connecting" class="flex flex-col items-center gap-4 pb-12">
        <ProgressSpinner stroke-width="4" class="w-12! h-12!" />
        <p class="text-muted text-sm text-center">{{ connectingText }}</p>
        <p v-if="troubleHint" class="text-muted text-xs text-center max-w-xs">{{ $t(`servers.trouble.${troubleHint}`) }}</p>
        <Button v-if="inTrouble" size="small" severity="secondary" :label="$t('common.action.retry')" @click="onRetry" />
      </div>

      <Form v-else-if="!requires2FA" id="login-form" key="login" ref="formRef" :validation-schema="authValidationSchema" class="flex flex-col gap-6" @submit="onLogin">
        <Message v-if="movedAway" severity="warn" size="small">{{ $t('backup.move.moved_away') }}</Message>
        <Message v-if="homeAssistant" severity="secondary" size="small">{{ $t('login.sign_in.home_assistant_hint') }}</Message>
        <Message v-if="restoreNotice" :severity="restoreNoticeSeverity" size="small">
          <div class="flex flex-col gap-1">
            <span>{{ restoreNoticeText }}</span>
            <span v-if="restoreAccounts" class="font-semibold select-text">{{ restoreAccounts }}</span>
          </div>
        </Message>

        <Field v-slot="{ field, errors }" v-model.trim="username" name="username" as="div" class="flex flex-col field-gap" :validate-on-blur="false">
          <label for="username" class="cui-label">{{ $t('common.field.username') }}</label>
          <InputGroup>
            <InputText :invalid="errors.length > 0" type="text" size="large" :loading="loginLoading" v-bind="field" />
          </InputGroup>
          <Transition name="fade">
            <ErrorMessage name="username" class="cui-input-error" />
          </Transition>
        </Field>

        <Field v-slot="{ field, errors }" v-model="password" name="password" as="div" class="flex flex-col field-gap" :validate-on-blur="false">
          <label for="password" class="cui-label">{{ $t('common.field.password') }}</label>
          <InputGroup>
            <Password :invalid="errors.length > 0" size="large" :loading="loginLoading" :feedback="false" toggle-mask v-bind="field" />
          </InputGroup>
          <Transition name="fade">
            <ErrorMessage name="password" class="cui-input-error" />
          </Transition>
        </Field>

        <Field
          v-if="!isCapacitor"
          v-slot="{ field, errors }"
          :model-value="rememberMe"
          name="rememberMe"
          type="checkbox"
          :checked-value="true"
          :unchecked-value="false"
          as="div"
          class="flex flex-col field-gap"
        >
          <div class="flex items-center field-checkbox-gap">
            <Checkbox
              :model-value="rememberMe"
              v-bind="field"
              :invalid="errors.length > 0"
              class="mr-2"
              binary
              :loading="loginLoading"
              @value-change="rememberMe = $event"
            />
            <label for="rememberMe" class="cui-label-checkbox">{{ $t('login.sign_in.remember_me') }}</label>
          </div>
          <Transition name="fade">
            <ErrorMessage name="rememberMe" class="cui-input-checkbox-error" />
          </Transition>
        </Field>
      </Form>

      <div v-else key="2fa" v-focustrap class="flex flex-col items-center text-center gap-6">
        <div class="flex flex-col items-center">
          <h2 class="text-lg font-semibold mb-2">{{ $t('account.two_factor.title') }}</h2>
          <p class="text-muted text-sm">{{ useBackupCode ? $t('login.two_factor.backup_description') : $t('login.two_factor.description') }}</p>
        </div>

        <div class="flex flex-col items-center">
          <InputOtp v-if="!useBackupCode" v-model="otpCode" :length="OTP_LENGTH" integer-only size="large" />
          <InputText
            v-else
            v-model="backupCode"
            size="large"
            autocapitalize="characters"
            autocomplete="off"
            spellcheck="false"
            :maxlength="BACKUP_CODE_LENGTH"
            :placeholder="$t('login.two_factor.backup_code')"
            class="text-center font-mono tracking-[0.3em] uppercase"
            @keyup.enter="onVerify2FA"
          />
          <Button
            severity="secondary"
            text
            size="small"
            class="mt-4 text-xs"
            :label="useBackupCode ? $t('login.two_factor.use_app') : $t('login.two_factor.use_backup_code')"
            @click="onToggle2FAMode"
          />
        </div>
      </div>
    </Transition>

    <template v-if="!showConnecting" #footer>
      <template v-if="!requires2FA">
        <Button type="submit" form="login-form" class="text-white font-semibold cui-button-large" :loading="loginLoading" :label="$t('login.sign_in.submit')" fluid />

        <Button
          v-if="biometricButtonVisible"
          type="button"
          severity="secondary"
          class="cui-button-large"
          text
          :loading="biometricLoading"
          :label="$t('login.biometric.sign_in')"
          fluid
          @click="onBiometricLogin"
        >
          <template #icon>
            <i-mdi:face-recognition class="w-5 h-5 mr-2" />
          </template>
        </Button>
      </template>

      <template v-else>
        <Button
          class="text-white font-semibold cui-button-large"
          :loading="loginLoading"
          :disabled="!canVerify2FA"
          :label="$t('login.two_factor.verify')"
          fluid
          @click="onVerify2FA"
        />
        <Button severity="secondary" class="cui-button-large" text :label="$t('common.action.cancel')" fluid @click="onCancel2FA" />
      </template>
    </template>
  </CuiScreen>
</template>

<script setup lang="ts">
import { ErrorMessage, Field, Form } from 'vee-validate';

import { apiInfo } from '@/api/routes/api.js';
import { movedAwayStateFn } from '@/api/routes/backup.js';
import { CLOUD_SERVICE_URL } from '@/common/constants.js';
import { extractErrorMessage } from '@/common/utils.js';
import CuiScreen from '@/components/CuiScreen/CuiScreen.vue';
import { checkBiometryAvailable, clearCredentials, hasStoredCredentials, saveCredentials, unlockCredentials } from '@/composables/useBiometricCredentials.js';
import { getDeviceId, getDeviceName } from '@/composables/useDeviceIdentity.js';
import { redirectOrigin } from '@/connection/authParamHandoff.js';
import { clearCapacitorCloudPreferences, getServerKey, getServerName } from '@/connection/cloudHandoff.js';
import { getDirectServer, useBootMode } from '@/connection/index.js';
import { showSplashScreen } from '@/connection/runtime.js';
import { authValidationSchema } from '@/schemas/users.schema.js';

import type { RestoreNotice, RestoreStatus } from '@shared/types';

const SAVE_PROMPT_DECLINED_KEY = 'cui.biometric.declined';
const OTP_LENGTH = 6;
const BACKUP_CODE_LENGTH = 8;

const log = useLogger();
const toast = useCuiToast();
const dialog = useCuiDialog();
const { t } = useI18n();
const mode = useBootMode();
const connection = useConnection();
const { isNeedsAuth, isOnline, inTrouble, troubleHint } = connection;
const { loginNotice } = useBackupRestore();

const authStore = useAuthStore();
const { loginLoading, requires2FA } = storeToRefs(authStore);

const instanceStore = useInstanceStore();

const formRef = useTemplateRef<InstanceType<typeof Form>>('formRef');
const username = ref('');
const password = ref('');
const rememberMe = ref(false);
const otpCode = ref('');
const backupCode = ref('');
const useBackupCode = ref(false);
const biometricLoading = ref(false);
const hasCredsForServer = ref(false);
const biometryAvailable = ref(false);
const restoreNotice = ref<(RestoreNotice & Partial<RestoreStatus>) | null>(null);
const movedAway = ref(false);
const homeAssistant = ref(false);

const canGoBack = computed(() => !instanceStore.isHomeActive || instanceStore.redirectInfo !== null);
const canVerify2FA = computed(() => (useBackupCode.value ? backupCode.value.trim().length === BACKUP_CODE_LENGTH : otpCode.value.length === OTP_LENGTH));
const isDirectServer = getDirectServer() !== null;
const showCloudButton = computed(() => (mode === 'cloud' || isDirectServer) && instanceStore.isHomeActive);
const showConnecting = computed(() => !isOnline.value && !isNeedsAuth.value && !loginLoading.value && !requires2FA.value);
const connectingText = computed(() => {
  if (inTrouble.value) return t('servers.connection.unreachable');
  const name = getServerName();
  return name ? t('servers.connection.connecting_to', { name }) : t('servers.connection.connecting');
});

// a remote instance logs in under its own name, the saved one belongs to the home server
const serverName = computed(() => (instanceStore.isHomeActive ? (getServerName() ?? undefined) : undefined));

const biometricButtonVisible = computed(() => __CAPACITOR__ && biometryAvailable.value && hasCredsForServer.value);

const restoreNoticeSeverity = computed(() => {
  switch (restoreNotice.value?.state) {
    case 'done':
      return 'success';
    case 'confirmed':
    case 'applied':
      return 'info';
    default:
      return 'warn';
  }
});

const restoreNoticeText = computed(() => {
  switch (restoreNotice.value?.state) {
    case 'confirmed':
    case 'applied':
      return t('login.sign_in.restore_running');
    case 'done':
    case 'done-with-problems':
      return restoreNotice.value.kind === 'undo' ? t('backup.result.undone') : t('login.sign_in.restore_done');
    case 'failed':
      return t('backup.result.failed');
    default:
      return t('backup.result.rolled_back');
  }
});

const restoreAccounts = computed(() => {
  const notice = restoreNotice.value;
  if (notice?.kind === 'undo' || (notice?.state !== 'done' && notice?.state !== 'done-with-problems')) return '';
  return notice.summary?.accounts.map((account) => account.username).join(', ') ?? '';
});

function onRetry() {
  connection.retry();
}

function goBack() {
  if (instanceStore.redirectInfo) {
    const src = redirectOrigin(instanceStore.redirectInfo.sourceUrl);
    instanceStore.redirectInfo = null;
    if (src) {
      window.location.href = src;
      return;
    }
  }
  instanceStore.switchInstance(null);
}

async function performLogin(creds: { username: string; password: string }): Promise<'ok' | 'rejected' | 'failed'> {
  try {
    const [deviceId, deviceName] = await Promise.all([getDeviceId(), getDeviceName()]);
    await authStore.login({
      username: creds.username,
      password: creds.password,
      kind: __CAPACITOR__ ? 'native' : 'web',
      persistent: __CAPACITOR__ ? true : rememberMe.value,
      device: { id: deviceId, name: deviceName },
    });
    return 'ok';
  } catch (error: unknown) {
    toast.add({
      severity: 'error',
      detail: error,
      life: 3000,
    });
    return extractErrorMessage(error) === 'Invalid username or password' ? 'rejected' : 'failed';
  }
}

async function onLogin(): Promise<void> {
  const result = await performLogin({ username: username.value, password: password.value });
  if (result !== 'ok') return;
  await maybePromptSaveCredentials({ username: username.value, password: password.value });
}

async function onBiometricLogin(): Promise<void> {
  const serverId = credentialsServerKey();
  if (!serverId) return;
  biometricLoading.value = true;
  try {
    const creds = await unlockCredentials(serverId, t('login.biometric.reason'));
    if (!creds) return;
    username.value = creds.username;
    password.value = creds.password;
    const result = await performLogin(creds);
    if (result === 'rejected') {
      // the password changed, drop the stale credentials
      await clearCredentials(serverId);
      hasCredsForServer.value = false;
    }
  } finally {
    biometricLoading.value = false;
  }
}

function credentialsServerKey(): string | null {
  // saved credentials belong to the home server, a remote must not use or replace them
  if (!__CAPACITOR__ || !instanceStore.isHomeActive) return null;
  return getServerKey();
}

async function maybePromptSaveCredentials(creds: { username: string; password: string }): Promise<void> {
  if (!__CAPACITOR__) return;
  if (!biometryAvailable.value) return;
  const serverId = credentialsServerKey();
  if (!serverId) return;
  if (hasCredsForServer.value) {
    await saveCredentials(serverId, creds);
    return;
  }
  if (localStorage.getItem(SAVE_PROMPT_DECLINED_KEY + ':' + serverId) === '1') return;

  dialog.openTextDialog({
    data: {
      title: t('login.biometric.save_title'),
      contentText: t('login.biometric.save_description'),
      confirmText: t('common.action.enable'),
      cancelText: t('login.biometric.not_now'),
    },
    onConfirm: async () => {
      try {
        await saveCredentials(serverId, creds);
        hasCredsForServer.value = true;
      } catch (err) {
        log.warn('saveCredentials failed:', err);
      }
    },
    onCancel: () => {
      try {
        localStorage.setItem(SAVE_PROMPT_DECLINED_KEY + ':' + serverId, '1');
      } catch {
        // localStorage unavailable, the next login asks again
      }
    },
  });
}

function onBack(): void {
  if (canGoBack.value) {
    goBack();
    return;
  }
  goToCloud();
}

async function goToCloud(): Promise<void> {
  if (__CAPACITOR__) {
    await showSplashScreen();
    // otherwise the next launch skips the server pick
    await clearCapacitorCloudPreferences();
    window.location.replace(`${window.location.origin}/`);
    return;
  }
  window.location.href = CLOUD_SERVICE_URL;
}

function onToggle2FAMode(): void {
  useBackupCode.value = !useBackupCode.value;
  otpCode.value = '';
  backupCode.value = '';
}

async function onVerify2FA(): Promise<void> {
  if (!canVerify2FA.value) return;
  try {
    await authStore.verify2FA(useBackupCode.value ? backupCode.value.trim() : otpCode.value);
  } catch (error: unknown) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
    otpCode.value = '';
    backupCode.value = '';
  }
}

function onCancel2FA(): void {
  authStore.cancel2FA();
  otpCode.value = '';
  backupCode.value = '';
  useBackupCode.value = false;
}

watch(otpCode, (code) => {
  if (code.length === OTP_LENGTH) onVerify2FA();
});

watch(
  () => isOnline.value || isNeedsAuth.value,
  async (reachable) => {
    if (!reachable) return;
    if (!movedAway.value) movedAway.value = (await movedAwayStateFn().catch(() => null)) !== null;
    if (!homeAssistant.value) homeAssistant.value = (await apiInfo({ signal: AbortSignal.timeout(5000) }).catch(() => null))?.homeAssistant === true;
    if (!restoreNotice.value) restoreNotice.value = await loginNotice();
  },
  { immediate: true },
);

onMounted(async () => {
  if (!__CAPACITOR__) return;
  const serverId = credentialsServerKey();
  const [biometry, hasCreds] = await Promise.all([checkBiometryAvailable(), hasStoredCredentials(serverId)]);
  biometryAvailable.value = biometry.available;
  hasCredsForServer.value = hasCreds;
});
</script>
