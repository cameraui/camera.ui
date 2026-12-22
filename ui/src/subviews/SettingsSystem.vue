<template>
  <div>
    <div class="flex flex-col w-full gap-6">
      <div>
        <span class="card-title">camera.ui</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <CuiToggleRow :label="$t('views.settings.beta_updates')" :hint="$t('views.settings.beta_updates_info')" label-for="betaChannel">
                <ToggleSwitch input-id="betaChannel" :model-value="isBeta" @update:model-value="onBetaToggle" />
              </CuiToggleRow>

              <CuiToggleRow v-if="isElectronApp" plain :label="$t('views.settings.app')" :hint="$t('views.settings.app_info')">
                <ProgressSpinner v-if="isLoading" class="w-[15px] h-[15px] m-0" stroke-width="5" />
                <span v-else class="text-sm font-bold">v{{ currentElectronVersion }}</span>
              </CuiToggleRow>

              <CuiToggleRow v-if="isCapacitor && appVersion" plain :label="$t('views.settings.app')" :hint="$t('views.settings.app_info')">
                <span class="text-sm font-bold">
                  v{{ appVersion }}<span v-if="nativeVersion && nativeVersion !== appVersion" class="text-muted font-normal"> ({{ nativeVersion }})</span>
                </span>
              </CuiToggleRow>

              <CuiToggleRow plain :label="$t('views.settings.server')" :hint="$t('views.settings.server_version_info')">
                <ProgressSpinner v-if="isLoading" class="w-[15px] h-[15px] m-0" stroke-width="5" />
                <span v-else class="text-sm font-bold">
                  v{{ currentVersion }}<template v-if="restartRequired"> &rarr; v{{ installedVersion }}</template>
                </span>
              </CuiToggleRow>

              <CuiToggleRow v-if="lastBackupAt !== undefined" plain :label="$t('views.settings.backup_last')" :hint="$t('views.settings.backup_last_info')">
                <span class="text-sm font-bold">{{ lastBackupAt ? formatRelativeTime(lastBackupAt) : $t('views.settings.backup_last_never') }}</span>
              </CuiToggleRow>

              <div v-if="!isElectronBuild" class="flex w-full items-center gap-2">
                <div class="ml-auto"></div>

                <Button
                  v-if="restartRequired"
                  :loading="isLoading"
                  :disabled="actionsDisabled"
                  class="cui-button-medium"
                  :label="`${$t('components.form.button.restart')} (v${installedVersion})`"
                  @click="openDialog('restart')"
                />

                <Button
                  :loading="isLoading"
                  :disabled="actionsDisabled"
                  class="cui-button-medium"
                  :label="$t('components.form.button.manage')"
                  @click="openDialog('versions')"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div>
        <span class="card-title">{{ $t('views.settings.system.instance') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.system.instance_info') }}</span>

              <div class="flex flex-col sm:flex-row gap-6">
                <div class="flex flex-col field-gap flex-1 min-w-0">
                  <label for="instanceLanguage" class="cui-label">{{ $t('views.settings.system.language') }}</label>
                  <Select
                    v-model="instanceLanguage"
                    input-id="instanceLanguage"
                    :options="instanceLanguageOptions"
                    option-label="label"
                    option-value="value"
                    :disabled="!serverInfo"
                    filter
                    fluid
                  />
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('views.settings.system.language_hint') }}</Message>
                </div>

                <div class="flex flex-col field-gap flex-1 min-w-0">
                  <label for="instanceUnits" class="cui-label">{{ $t('views.settings.system.units') }}</label>
                  <Select v-model="instanceUnits" input-id="instanceUnits" :options="unitSystemOptions" option-label="label" option-value="value" fluid />
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('views.settings.system.units_hint') }}</Message>
                </div>
              </div>

              <div class="flex flex-col field-gap">
                <div class="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] sm:items-end gap-2">
                  <div class="flex flex-col field-gap min-w-0">
                    <label for="instanceLatitude" class="cui-label">{{ $t('views.settings.system.latitude') }}</label>
                    <CuiNumberStepper v-model="instanceLatitude" input-id="instanceLatitude" :min="-90" :max="90" :max-fraction-digits="4" :show-buttons="false" fluid />
                  </div>
                  <div class="flex flex-col field-gap min-w-0">
                    <label for="instanceLongitude" class="cui-label">{{ $t('views.settings.system.longitude') }}</label>
                    <CuiNumberStepper
                      v-model="instanceLongitude"
                      input-id="instanceLongitude"
                      :min="-180"
                      :max="180"
                      :max-fraction-digits="4"
                      :show-buttons="false"
                      fluid
                    />
                  </div>
                  <Button
                    type="button"
                    severity="secondary"
                    class="cui-button-medium shrink-0"
                    :label="$t('views.settings.system.location_device')"
                    :loading="locating"
                    @click="useDeviceLocation"
                  />
                </div>
                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('views.settings.system.location_hint') }}</Message>
              </div>

              <div class="flex">
                <Button
                  type="button"
                  class="cui-button-medium ml-auto"
                  :label="$t('components.form.button.save')"
                  :loading="instanceSaving"
                  :disabled="!instanceDirty || instanceSaving"
                  @click="saveInstance"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="serverForm">
        <span class="card-title">{{ $t('views.settings.server') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.system.server_info') }}</span>

              <div class="flex flex-col sm:flex-row gap-6">
                <div class="flex flex-col field-gap flex-1 min-w-0">
                  <label for="serverPort" class="cui-label">{{ $t('views.settings.system.port') }}</label>
                  <InputNumber
                    v-model="serverForm.port"
                    input-id="serverPort"
                    :min="1024"
                    :max="49151"
                    :use-grouping="false"
                    :disabled="!!lockedBy('port')"
                    :invalid="!!serverErrors.port"
                    fluid
                  />
                  <span v-if="serverErrors.port" class="cui-input-error">{{ serverErrors.port }}</span>
                  <Message v-else severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                    serverHint('port', 'views.settings.system.port_hint')
                  }}</Message>
                </div>

                <div class="flex flex-col field-gap flex-1 min-w-0">
                  <label for="insecurePort" class="cui-label">{{ $t('views.settings.system.insecure_port') }}</label>
                  <InputNumber
                    v-model="serverForm.insecurePort"
                    input-id="insecurePort"
                    :min="1024"
                    :max="49151"
                    :use-grouping="false"
                    :disabled="!!lockedBy('insecurePort')"
                    :invalid="!!serverErrors.insecurePort"
                    fluid
                  />
                  <span v-if="serverErrors.insecurePort" class="cui-input-error">{{ serverErrors.insecurePort }}</span>
                  <Message v-else severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                    serverHint('insecurePort', 'views.settings.system.insecure_port_hint')
                  }}</Message>
                </div>
              </div>

              <div class="flex flex-col field-gap">
                <label for="serverHost" class="cui-label">{{ $t('views.settings.system.host') }}</label>
                <Select
                  v-model="serverForm.host"
                  input-id="serverHost"
                  :options="hostOptions"
                  option-label="label"
                  option-value="value"
                  :invalid="!!serverErrors.host"
                  fluid
                />
                <span v-if="serverErrors.host" class="cui-input-error">{{ serverErrors.host }}</span>
                <Message v-else severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('views.settings.system.host_hint') }}</Message>
              </div>

              <CuiToggleRow :label="$t('views.settings.system.mdns')" :hint="$t('views.settings.system.mdns_hint')" label-for="serverMdns">
                <ToggleSwitch v-model="serverForm.mdns" input-id="serverMdns" />
              </CuiToggleRow>

              <div class="flex">
                <Button
                  type="button"
                  class="cui-button-medium ml-auto"
                  :label="$t('components.form.button.save')"
                  :loading="serverSaving === 'server'"
                  :disabled="!serverDirty.server || !!serverSaving"
                  @click="confirmServerSave"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="loggingForm">
        <span class="card-title">{{ $t('views.settings.system.logging') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.system.logging_info') }}</span>

              <div class="flex flex-col sm:flex-row gap-6">
                <div class="flex flex-col field-gap flex-1 min-w-0">
                  <label for="logLevel" class="cui-label">camera.ui</label>
                  <Select v-model="loggingForm.level" input-id="logLevel" :options="logLevelOptions" option-label="label" option-value="value" fluid />
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('views.settings.system.log_level_hint') }}</Message>
                </div>

                <div class="flex flex-col field-gap flex-1 min-w-0">
                  <label for="streamingLogLevel" class="cui-label">Go2RTC</label>
                  <Select
                    v-model="loggingForm.streamingLevel"
                    input-id="streamingLogLevel"
                    :options="streamingLogLevelOptions"
                    option-label="label"
                    option-value="value"
                    fluid
                  />
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('views.settings.system.streaming_log_level_hint') }}</Message>
                </div>
              </div>

              <div class="flex">
                <Button
                  type="button"
                  class="cui-button-medium ml-auto"
                  :label="$t('components.form.button.save')"
                  :loading="loggingSaving === 'logging'"
                  :disabled="!loggingDirty.logging || !!loggingSaving"
                  @click="confirmLoggingSave"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="!isElectronApp">
        <span class="card-title">{{ $t('views.settings.certificate') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.certificate_info') }}</span>

              <div v-if="canManageCertificate" class="flex flex-col gap-2">
                <span class="cui-label">{{ $t('views.settings.custom_certificate') }}</span>

                <Message v-if="certificateState?.problem" severity="error" :closable="false">
                  {{ $t(`views.settings.certificate_problem_${certificateState.problem.code.replace('-', '_')}`) }}
                </Message>

                <template v-else-if="certificateState?.info">
                  <div class="flex justify-between gap-4 text-sm">
                    <span class="text-muted shrink-0">{{ $t('views.settings.certificate_names') }}</span>
                    <span class="text-right break-all">{{ certificateState.info.names.join(', ') }}</span>
                  </div>
                  <div class="flex justify-between gap-4 text-sm">
                    <span class="text-muted shrink-0">{{ $t('views.settings.certificate_issuer') }}</span>
                    <span class="text-right break-all">{{ certificateState.info.issuer }}</span>
                  </div>
                  <div class="flex justify-between gap-4 text-sm">
                    <span class="text-muted shrink-0">{{ $t('views.settings.certificate_valid_to') }}</span>
                    <span class="text-right">{{ certificateState.info.validTo }}</span>
                  </div>
                  <Message v-if="chainMissing" severity="warn" class="mt-2" :closable="false">
                    {{ $t('views.settings.certificate_chain_missing') }}
                  </Message>
                </template>

                <span v-else class="text-sm text-muted">{{ $t('views.settings.certificate_none') }}</span>
              </div>

              <div class="flex flex-wrap gap-2 ml-auto">
                <Button
                  v-if="canManageCertificate && certificateState?.present"
                  severity="danger"
                  outlined
                  :loading="certificateBusy"
                  class="cui-button-medium"
                  :label="$t('components.form.button.remove')"
                  @click="confirmDropCertificate"
                />
                <Button
                  severity="secondary"
                  :loading="loadingCert || isLoading"
                  :disabled="actionsDisabled"
                  class="cui-button-medium"
                  :label="$t('components.form.button.download')"
                  @click="downloadCert"
                />
                <Button
                  v-if="canManageCertificate"
                  :loading="certificateBusy"
                  class="cui-button-medium"
                  :label="$t('components.form.button.upload')"
                  @click="openCertificateUpload"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div>
        <span class="card-title">{{ $t('components.diagnostics.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('components.diagnostics.info') }}</span>
              <Button :disabled="actionsDisabled" class="cui-button-medium ml-auto" :label="$t('components.diagnostics.start')" @click="openDiagnostics" />
            </div>
          </template>
        </Card>
      </div>

      <div>
        <span class="card-title">{{ $t('views.settings.advanced') }}</span>
        <Card class="cui-card">
          <template #content>
            <CuiConfigEditor config="camera.ui" />
          </template>
        </Card>
      </div>

      <div>
        <span class="card-title">{{ $t('views.settings.restart_server') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.restart_server_info') }}</span>
              <Button
                :loading="isLoading"
                :disabled="actionsDisabled"
                class="cui-button-medium ml-auto"
                :label="$t('components.form.button.restart')"
                @click="openDialog('restart')"
              />
            </div>
          </template>
        </Card>
      </div>

      <div v-if="hasPermission(undefined, 'master')">
        <span class="card-title">{{ $t('views.settings.reset_server') }}</span>
        <Card class="cui-card !border-red-900">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.reset_server_info') }}</span>
              <Button
                severity="danger"
                outlined
                :loading="isLoading"
                :disabled="actionsDisabled"
                class="cui-button-medium ml-auto"
                :label="$t('components.form.button.reset')"
                @click="openDialog('reset')"
              />
            </div>
          </template>
        </Card>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { sleep } from '@camera.ui/common/utils';
import { UnitSystem } from '@camera.ui/sdk';

import { ApiQuery, apiInfo as fetchApiInfo } from '@/api/routes/api.js';
import { getBackupSchedulerFn } from '@/api/routes/backup.js';
import { downloadCertFn, getCertificate, removeCertificate, restartGo2RtcFn, ServerQuery, uploadCertificate } from '@/api/routes/server.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { languageOptions } from '@/common/languageOptions.js';
import { unitSystem } from '@/common/units.js';
import { formatRelativeTime } from '@/common/utils.js';

import type { CertificateUploadResult } from '@/components/CuiDialog/templates/CertificateUpload/types.js';
import type { VersionsHandlerProps } from '@/components/CuiDialog/templates/VersionsHandler/types.js';
import type { CustomCertificateState, LanguageAbbreviations } from '@shared/types';

const VersionsHandlerDialog = asyncComponent(() => import('@/components/CuiDialog/templates/VersionsHandler/VersionsHandler.vue'));
const CertificateUploadDialog = asyncComponent(() => import('@/components/CuiDialog/templates/CertificateUpload/CertificateUpload.vue'));
const DiagnosticsDialog = asyncComponent(() => import('@/components/CuiDialog/templates/Diagnostics/Diagnostics.vue'));

const apiQuery = new ApiQuery();
const serverQuery = new ServerQuery();

const log = useLogger();
const dialog = useCuiDialog();
const toast = useCuiToast();
const { t, locale } = useI18n();
const { isElectronApp, electron } = useElectron();
const { isOnline } = useConnection();
const { restarting, beginServerRestart } = useServerRestart();
const { isBeta, setBeta } = useUpdateChannel();
const { appVersion, nativeVersion, refreshAppVersion } = useAppVersion();

const {
  settings,
  form: serverForm,
  errors: serverErrors,
  saving: serverSaving,
  pending: serverPending,
  dirty: serverDirty,
  changesOf: serverChanges,
  lockedBy,
  hint: serverHint,
  save: saveServer,
} = useSettingsForm('server', { server: ['port', 'insecurePort', 'host', 'mdns'] });
const {
  form: loggingForm,
  saving: loggingSaving,
  pending: loggingPending,
  dirty: loggingDirty,
  changesOf: loggingChanges,
  save: saveLogging,
} = useSettingsForm('logging', { logging: ['level', 'streamingLevel'] });

const authStore = useAuthStore();

const { data: apiInfo, isBusy: apiInfoLoading } = apiQuery.apiInfoQuery();
const { data: serverInfo } = serverQuery.getServerInfoQuery();
const { mutate: restartServer, isPending: restartServerLoading } = serverQuery.restartServerQuery();
const { mutateAsync: resetServer, isPending: resetServerLoading } = serverQuery.resetServerQuery();
const { mutate: setInstance, isPending: instanceSaving } = serverQuery.setInstanceQuery();
const { data: serverLocation } = serverQuery.getServerLocationQuery();

const LOG_LEVELS = ['error', 'warn', 'info', 'debug', 'trace'];
const STREAMING_LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace'];
const ANY_HOSTS = ['0.0.0.0', '::'];
const LOCAL_HOST = '127.0.0.1';

const currentVersion = ref(t('views.settings.unknown'));
const currentElectronVersion = ref(t('views.settings.unknown'));
const loadingCert = ref(false);
const certificateState = shallowRef<CustomCertificateState | null>(null);
const certificateBusy = ref(false);
const lastBackupAt = ref<number | null>();
const instanceLanguage = ref<LanguageAbbreviations>();
const instanceUnits = ref(unitSystem.value);
const instanceLatitude = ref<number | null>(null);
const instanceLongitude = ref<number | null>(null);
const locating = ref(false);

let refreshRun = 0;

const canManageCertificate = computed(() => !isElectronApp && hasPermission(undefined, 'master'));

const chainMissing = computed(() => {
  const info = certificateState.value?.info;
  return Boolean(info && info.chainLength <= 1 && !info.selfSigned);
});

const isElectronBuild = computed(() => apiInfo.value?.electron ?? false);

const isLoading = computed(() => {
  return restartServerLoading.value || resetServerLoading.value || apiInfoLoading.value;
});

const installedVersion = computed(() => apiInfo.value?.installedVersion || apiInfo.value?.version);

const restartRequired = computed(() => apiInfo.value?.restartRequired ?? false);

const actionsDisabled = computed(() => isLoading.value || !isOnline.value || restarting.value);

const hostOptions = computed(() => {
  // the desktop app opens its window on 127.0.0.1, a single LAN address would lock it out
  const addresses = isElectronBuild.value ? [] : (serverInfo.value?.availableAddresses ?? []).map(({ address }) => address);
  const saved = settings.value?.server.host ?? '';
  const options = [
    { value: ANY_HOSTS.includes(saved) ? saved : ANY_HOSTS[0], label: t('views.settings.system.host_all') },
    { value: LOCAL_HOST, label: t('views.settings.system.host_local') },
    ...addresses.map((address) => ({ value: address, label: address })),
  ];
  if (saved && !options.some(({ value }) => value === saved)) options.push({ value: saved, label: saved });
  return options;
});

const instanceLocation = computed(() =>
  instanceLatitude.value === null || instanceLongitude.value === null ? null : { latitude: instanceLatitude.value, longitude: instanceLongitude.value },
);
const locationDirty = computed(
  () => instanceLocation.value?.latitude !== serverLocation.value?.latitude || instanceLocation.value?.longitude !== serverLocation.value?.longitude,
);
const instanceDirty = computed(() => instanceLanguage.value !== serverInfo.value?.language || instanceUnits.value !== unitSystem.value || locationDirty.value);

const instanceLanguageOptions = computed(() => languageOptions(locale.value));
const unitSystemOptions = computed(() => Object.values(UnitSystem).map((value) => ({ value, label: t(`views.settings.system.units_${value}`) })));

const logLevelOptions = computed(() => levelOptions(LOG_LEVELS));
const streamingLogLevelOptions = computed(() => levelOptions(STREAMING_LOG_LEVELS));

function levelOptions(levels: string[]): { value: string; label: string }[] {
  return levels.map((level) => ({ value: level, label: t(`views.settings.system.level_${level}`) }));
}

function saveInstance(): void {
  setInstance({
    language: instanceLanguage.value !== serverInfo.value?.language ? instanceLanguage.value : undefined,
    system: instanceUnits.value !== unitSystem.value ? instanceUnits.value : undefined,
    location: locationDirty.value ? instanceLocation.value : undefined,
  });
}

function useDeviceLocation(): void {
  if (!navigator.geolocation) {
    toast.add({ severity: 'warn', detail: t('views.settings.system.location_unavailable'), life: 4000 });
    return;
  }
  locating.value = true;
  navigator.geolocation.getCurrentPosition(
    (position) => {
      locating.value = false;
      instanceLatitude.value = Math.round(position.coords.latitude * 10_000) / 10_000;
      instanceLongitude.value = Math.round(position.coords.longitude * 10_000) / 10_000;
    },
    () => {
      locating.value = false;
      toast.add({ severity: 'warn', detail: t('views.settings.system.location_unavailable'), life: 4000 });
    },
    { timeout: 15_000 },
  );
}

function confirmServerSave(): void {
  const patch = serverChanges('server');
  if (patch.port === undefined && patch.host === undefined) {
    saveServer('server', patch);
    return;
  }

  const target = movedPageUrl(patch.port);
  const notes = [t('views.settings.system.restart_confirm'), target && t('views.settings.system.new_address_confirm', { url: target })];
  dialog.openTextDialog({
    data: {
      title: t('components.dialog.title.confirm'),
      contentText: notes.filter(Boolean).join('\n\n'),
      markdown: true,
      confirmText: t('components.form.button.save_and_restart'),
      loading: serverPending,
    },
    onConfirm: () => saveAndRestart(patch, target),
  });
}

async function saveAndRestart(patch: ReturnType<typeof serverChanges>, target: string | undefined): Promise<void> {
  if (!(await saveServer('server', patch))) return;
  beginRestart();
  if (target) openWhenReachable(target);
}

function movedPageUrl(port: number | undefined): string | undefined {
  // only a page served straight from the HTTPS port moves with it
  if (!port || __CAPACITOR__ || isElectronApp || window.location.port !== String(settings.value!.server.port)) return undefined;
  const url = new URL(window.location.href);
  url.port = String(port);
  return url.href;
}

async function openWhenReachable(url: string): Promise<void> {
  for (let attempt = 0; attempt < 30; attempt++) {
    await sleep(2000);
    try {
      await fetch(url, { mode: 'no-cors', signal: AbortSignal.timeout(2000) });
      break;
    } catch {
      // still restarting
    }
  }
  window.location.href = url;
}

function confirmLoggingSave(): void {
  const patch = loggingChanges('logging');
  if (patch.streamingLevel === undefined) {
    saveLogging('logging', patch);
    return;
  }

  dialog.openTextDialog({
    data: {
      title: t('components.dialog.title.confirm'),
      contentText: t('views.settings.go2rtc_restart_confirm'),
      confirmText: t('components.form.button.save_and_restart'),
      loading: loggingPending,
    },
    onConfirm: () => saveLogging('logging', patch),
  });
}

function onBetaToggle(next: boolean | string | undefined): void {
  setBeta(next === true);
}

async function downloadCert(): Promise<void> {
  if (loadingCert.value) {
    return;
  }

  loadingCert.value = true;

  try {
    const response = await downloadCertFn();
    const blob = new Blob([response], { type: 'application/x-x509-ca-cert' });
    await download({ blob, filename: 'cert.pem', mimeType: 'application/x-x509-ca-cert' });
  } catch (err) {
    log.error(err);
  }

  loadingCert.value = false;
}

function beginRestart(): void {
  beginServerRestart();
  restartServer();
}

function openDialog(type: 'restart' | 'reset' | 'versions') {
  switch (type) {
    case 'restart':
      dialog.openTextDialog({
        data: {
          title: t('components.dialog.title.restart'),
          confirmText: t('components.form.button.restart'),
          contentText: t('components.dialog.message.confirm_restart_server'),
          loading: isLoading,
        },
        onConfirm: beginRestart,
      });
      break;
    case 'reset':
      dialog.openTextDialog({
        data: {
          title: t('components.dialog.title.reset_server'),
          confirmText: t('components.form.button.reset'),
          confirmButtonProps: { severity: 'danger' },
          contentText: t('components.dialog.message.confirm_reset_server'),
          loading: isLoading,
        },
        onConfirm: async () => {
          try {
            await resetServer();
          } catch {
          } finally {
            authStore.logout();
          }
        },
      });
      break;
    case 'versions':
      dialog.openComponentDialog<VersionsHandlerProps>(VersionsHandlerDialog, {
        data: {
          title: t('components.dialog.title.install_version'),
          confirmText: t('components.form.button.install'),
          loading: isLoading,
          contentProps: {
            target: { type: 'server' },
          },
        },
      });
      break;
  }
}

async function checkElectronVersion() {
  if (!isElectronApp) {
    return;
  }

  try {
    currentElectronVersion.value = (await electron!.invoke('get-app-version')) ?? t('views.settings.unknown');
  } catch (error) {
    log.error('Error getting electron app version:', error);
  }
}

async function refreshAfterReconnect(): Promise<void> {
  const run = ++refreshRun;

  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      await fetchApiInfo({ signal: AbortSignal.timeout(5000) });
      if (run !== refreshRun) return;
      apiQuery.queryClient.invalidateQueries({ queryKey: ['api'] });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      if (run !== refreshRun || !isOnline.value) return;
    }
  }
}

function askGo2RtcRestart(): void {
  dialog.openTextDialog({
    data: {
      title: t('views.settings.certificate_restart_title'),
      confirmText: t('components.form.button.restart'),
      contentText: t('views.settings.certificate_restart_info'),
    },
    onConfirm: async () => {
      try {
        await restartGo2RtcFn();
        toast.add({ severity: 'success', detail: t('views.settings.certificate_restart_done'), life: 5000 });
      } catch (error: any) {
        toast.add({ severity: 'error', detail: error?.response?.data?.message ?? error?.message, life: 5000 });
      }
    },
  });
}

async function loadLastBackup(): Promise<void> {
  try {
    lastBackupAt.value = (await getBackupSchedulerFn()).lastBackupAt ?? null;
  } catch {
    // the row stays hidden
  }
}

async function loadCertificateState(): Promise<void> {
  try {
    certificateState.value = await getCertificate();
  } catch (error) {
    log.error('Certificate state failed:', error);
  }
}

function openDiagnostics(): void {
  dialog.openComponentDialog(DiagnosticsDialog, {
    data: {
      title: t('components.diagnostics.title'),
      confirmText: t('components.diagnostics.copy'),
      cancelText: t('components.form.button.close'),
      contentProps: {},
    },
  });
}

function openCertificateUpload(): void {
  dialog.openComponentDialog(CertificateUploadDialog, {
    data: {
      title: t('views.settings.certificate_upload_title'),
      confirmText: t('components.form.button.upload'),
      contentProps: { hasCertificate: certificateState.value?.present === true },
    },
    onConfirm: (files: CertificateUploadResult) => sendCertificate(files),
  });
}

async function sendCertificate(files: CertificateUploadResult): Promise<void> {
  certificateBusy.value = true;
  try {
    certificateState.value = await uploadCertificate(files);
    toast.add({ severity: 'success', detail: t('views.settings.certificate_stored'), life: 5000 });
    askGo2RtcRestart();
  } catch (error: any) {
    toast.add({ severity: 'error', detail: error?.response?.data?.message ?? error?.message, life: 5000 });
  } finally {
    certificateBusy.value = false;
  }
}

function confirmDropCertificate(): void {
  dialog.openTextDialog({
    data: {
      title: t('views.settings.certificate_remove_title'),
      confirmText: t('components.form.button.remove'),
      confirmButtonProps: { severity: 'danger' },
      contentText: t('views.settings.certificate_remove_confirm'),
      loading: certificateBusy,
    },
    onConfirm: dropCertificate,
  });
}

async function dropCertificate(): Promise<void> {
  certificateBusy.value = true;
  try {
    certificateState.value = await removeCertificate();
    toast.add({ severity: 'success', detail: t('views.settings.certificate_removed'), life: 5000 });
    askGo2RtcRestart();
  } catch (error: any) {
    toast.add({ severity: 'error', detail: error?.response?.data?.message ?? error?.message, life: 5000 });
  } finally {
    certificateBusy.value = false;
  }
}

watch(
  () => serverInfo.value?.language,
  (language) => {
    instanceLanguage.value = language;
  },
  { immediate: true },
);

watch(unitSystem, (system) => {
  instanceUnits.value = system;
});

watch(
  serverLocation,
  (location) => {
    instanceLatitude.value = location?.latitude ?? null;
    instanceLongitude.value = location?.longitude ?? null;
  },
  { immediate: true },
);

watch(
  apiInfo,
  () => {
    currentVersion.value = apiInfo.value?.version || t('views.settings.unknown');
  },
  { deep: true, immediate: true },
);

watch([isOnline, restarting], ([online, restart], [wasOnline, wasRestart]) => {
  if (isElectronBuild.value) return;

  const reconnected = online && !wasOnline;
  const restartEnded = wasRestart && !restart && online;

  if (reconnected || restartEnded) {
    refreshAfterReconnect();
  }
});

onBeforeUnmount(() => {
  refreshRun++;
});

onMounted(() => {
  if (__CAPACITOR__) {
    refreshAppVersion();
  }
  if (isElectronApp) {
    checkElectronVersion();
  }
  if (canManageCertificate.value) {
    loadCertificateState();
  }
  if (hasPermission(undefined, 'admin')) {
    loadLastBackup();
  }
});
</script>

<style scoped></style>
