<template>
  <div>
    <div class="flex flex-col w-full gap-6">
      <div>
        <span class="card-title">camera.ui</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <CuiToggleRow v-if="can('config:write')" :label="$t('updates.app.beta')" :hint="$t('updates.app.beta_hint')" label-for="betaChannel">
                <ToggleSwitch input-id="betaChannel" :model-value="isBeta" @update:model-value="onBetaToggle" />
              </CuiToggleRow>

              <CuiToggleRow v-if="isElectronApp" plain :label="$t('common.noun.app')" :hint="$t('updates.app.version_hint')">
                <ProgressSpinner v-if="isLoading" class="w-[15px] h-[15px] m-0" stroke-width="5" />
                <span v-else class="text-sm font-bold">v{{ currentElectronVersion }}</span>
              </CuiToggleRow>

              <CuiToggleRow v-if="isCapacitor && appVersion" plain :label="$t('common.noun.app')" :hint="$t('updates.app.version_hint')">
                <span class="text-sm font-bold">
                  v{{ appVersion }}<span v-if="nativeVersion && nativeVersion !== appVersion" class="text-muted font-normal"> ({{ nativeVersion }})</span>
                </span>
              </CuiToggleRow>

              <CuiToggleRow plain :label="$t('common.noun.server')" :hint="$t('updates.app.server_version_hint')">
                <ProgressSpinner v-if="isLoading" class="w-[15px] h-[15px] m-0" stroke-width="5" />
                <span v-else class="text-sm font-bold">
                  v{{ currentVersion }}<template v-if="restartRequired"> &rarr; v{{ installedVersion }}</template>
                </span>
              </CuiToggleRow>

              <CuiToggleRow v-if="lastBackupAt !== undefined" plain :label="$t('backup.create.last_backup')" :hint="$t('backup.create.last_backup_hint')">
                <span class="text-sm font-bold">{{ lastBackupAt ? formatRelativeTime(lastBackupAt) : $t('backup.create.no_backup') }}</span>
              </CuiToggleRow>

              <div v-if="!isElectronBuild" class="flex w-full items-center gap-2">
                <div class="ml-auto"></div>

                <Button
                  v-if="restartRequired"
                  :loading="isLoading"
                  :disabled="actionsDisabled"
                  class="cui-button-medium"
                  :label="$t('system.server.restart_to_version', { version: installedVersion })"
                  @click="openDialog('restart')"
                />

                <Button
                  v-if="can('updates:write') && can('config:write')"
                  :loading="isLoading"
                  :disabled="actionsDisabled"
                  class="cui-button-medium"
                  :label="$t('common.action.manage')"
                  @click="openDialog('versions')"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div>
        <span class="card-title">{{ $t('system.instance.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('system.instance.description') }}</span>

              <div class="flex flex-col sm:flex-row gap-6">
                <div class="flex flex-col field-gap flex-1 min-w-0">
                  <label for="instanceLanguage" class="cui-label">{{ $t('system.instance.language') }}</label>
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
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('system.instance.language_hint') }}</Message>
                </div>

                <div class="flex flex-col field-gap flex-1 min-w-0">
                  <label for="instanceUnits" class="cui-label">{{ $t('system.instance.units') }}</label>
                  <Select v-model="instanceUnits" input-id="instanceUnits" :options="unitSystemOptions" option-label="label" option-value="value" fluid />
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('system.instance.units_hint') }}</Message>
                </div>
              </div>

              <div class="flex flex-col field-gap">
                <div class="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] sm:items-end gap-2">
                  <div class="flex flex-col field-gap min-w-0">
                    <label for="instanceLatitude" class="cui-label">{{ $t('common.field.latitude') }}</label>
                    <CuiNumberStepper v-model="instanceLatitude" input-id="instanceLatitude" :min="-90" :max="90" :max-fraction-digits="4" :show-buttons="false" fluid />
                  </div>
                  <div class="flex flex-col field-gap min-w-0">
                    <label for="instanceLongitude" class="cui-label">{{ $t('common.field.longitude') }}</label>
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
                    :label="$t('system.instance.location_from_device')"
                    :loading="locating"
                    @click="useDeviceLocation"
                  />
                </div>
                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('system.instance.location_hint') }}</Message>
              </div>

              <div class="flex">
                <Button
                  type="button"
                  class="cui-button-medium ml-auto"
                  :label="$t('common.action.save')"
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
        <span class="card-title">{{ $t('common.noun.server') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('system.network.description') }}</span>

              <div class="flex flex-col sm:flex-row gap-6">
                <div class="flex flex-col field-gap flex-1 min-w-0">
                  <label for="serverPort" class="cui-label">{{ $t('system.network.https_port') }}</label>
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
                    serverHint('port', 'system.network.https_port_hint')
                  }}</Message>
                </div>

                <div class="flex flex-col field-gap flex-1 min-w-0">
                  <label for="insecurePort" class="cui-label">{{ $t('system.network.http_port') }}</label>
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
                    serverHint('insecurePort', 'system.network.http_port_hint')
                  }}</Message>
                </div>
              </div>

              <div class="flex flex-col field-gap">
                <label for="serverHost" class="cui-label">{{ $t('common.field.address') }}</label>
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
                <Message v-else severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('system.network.address_hint') }}</Message>
              </div>

              <CuiToggleRow :label="$t('system.network.discovery')" :hint="$t('system.network.discovery_hint')" label-for="serverMdns">
                <ToggleSwitch v-model="serverForm.mdns" input-id="serverMdns" />
              </CuiToggleRow>

              <div class="flex">
                <Button
                  type="button"
                  class="cui-button-medium ml-auto"
                  :label="$t('common.action.save')"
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
        <span class="card-title">{{ $t('system.logging.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('system.logging.description') }}</span>

              <div class="flex flex-col sm:flex-row gap-6">
                <div class="flex flex-col field-gap flex-1 min-w-0">
                  <label for="logLevel" class="cui-label">camera.ui</label>
                  <Select v-model="loggingForm.level" input-id="logLevel" :options="logLevelOptions" option-label="label" option-value="value" fluid />
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('system.logging.server_hint') }}</Message>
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
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('system.logging.go2rtc_hint') }}</Message>
                </div>
              </div>

              <div class="flex">
                <Button
                  type="button"
                  class="cui-button-medium ml-auto"
                  :label="$t('common.action.save')"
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
        <span class="card-title">{{ $t('system.certificate.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('system.certificate.description') }}</span>

              <div v-if="canManageCertificate" class="flex flex-col gap-2">
                <span class="cui-label">{{ $t('system.certificate.own') }}</span>

                <Message v-if="certificateState?.problem" severity="error" :closable="false">
                  {{ $t(`system.certificate_problem.${certificateState.problem.code}`) }}
                </Message>

                <template v-else-if="certificateState?.info">
                  <div class="flex justify-between gap-4 text-sm">
                    <span class="text-muted shrink-0">{{ $t('system.certificate.names') }}</span>
                    <span class="text-right break-all">{{ certificateState.info.names.join(', ') }}</span>
                  </div>
                  <div class="flex justify-between gap-4 text-sm">
                    <span class="text-muted shrink-0">{{ $t('system.certificate.issuer') }}</span>
                    <span class="text-right break-all">{{ certificateState.info.issuer }}</span>
                  </div>
                  <div class="flex justify-between gap-4 text-sm">
                    <span class="text-muted shrink-0">{{ $t('system.certificate.valid_until') }}</span>
                    <span class="text-right">{{ certificateState.info.validTo }}</span>
                  </div>
                  <Message v-if="chainMissing" severity="warn" class="mt-2" :closable="false">
                    {{ $t('system.certificate.chain_missing') }}
                  </Message>
                </template>

                <span v-else class="text-sm text-muted">{{ $t('system.certificate.empty') }}</span>
              </div>

              <div class="flex flex-wrap gap-2 ml-auto">
                <Button
                  v-if="canManageCertificate && certificateState?.present"
                  severity="danger"
                  outlined
                  :loading="certificateBusy"
                  class="cui-button-medium"
                  :label="$t('common.action.remove')"
                  @click="confirmDropCertificate"
                />
                <Button
                  severity="secondary"
                  :loading="loadingCert || isLoading"
                  :disabled="actionsDisabled"
                  class="cui-button-medium"
                  :label="$t('common.action.download')"
                  data-cui-usable
                  @click="downloadCert"
                />
                <Button
                  v-if="canManageCertificate"
                  :loading="certificateBusy"
                  class="cui-button-medium"
                  :label="$t('common.action.upload')"
                  @click="openCertificateUpload"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="editable">
        <span class="card-title">{{ $t('diagnostics.test.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('diagnostics.test.description') }}</span>
              <Button :disabled="actionsDisabled" class="cui-button-medium ml-auto" :label="$t('diagnostics.test.start')" @click="openDiagnostics" />
            </div>
          </template>
        </Card>
      </div>

      <div v-if="editable && can('config:write')">
        <span class="card-title">{{ $t('common.section.advanced') }}</span>
        <Card class="cui-card">
          <template #content>
            <CuiConfigEditor config="camera.ui" />
          </template>
        </Card>
      </div>

      <div v-if="editable">
        <span class="card-title">{{ $t('system.server.restart') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('system.server.restart_description') }}</span>
              <Button
                :loading="isLoading"
                :disabled="actionsDisabled"
                class="cui-button-medium ml-auto"
                :label="$t('common.action.restart')"
                @click="openDialog('restart')"
              />
            </div>
          </template>
        </Card>
      </div>

      <div v-if="isMasterAccount()">
        <span class="card-title">{{ $t('system.server.reset') }}</span>
        <Card class="cui-card !border-red-900">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('system.server.reset_description') }}</span>
              <Button
                severity="danger"
                outlined
                :loading="isLoading"
                :disabled="actionsDisabled"
                class="cui-button-medium ml-auto"
                :label="$t('common.action.reset')"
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
import { formatRelativeTime } from '@/common/format.js';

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
const editable = useEditable();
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

const currentVersion = ref(t('common.state.unknown'));
const currentElectronVersion = ref(t('common.state.unknown'));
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

const canManageCertificate = computed(() => !isElectronApp && isMasterAccount());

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
  const saved = settings.value?.server?.host ?? '';
  const options = [
    { value: ANY_HOSTS.includes(saved) ? saved : ANY_HOSTS[0], label: t('system.network.address_all') },
    { value: LOCAL_HOST, label: t('system.network.address_local') },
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
const unitSystemOptions = computed(() => Object.values(UnitSystem).map((value) => ({ value, label: t(`system.instance.units_${value}`) })));

const logLevelOptions = computed(() => levelOptions(LOG_LEVELS));
const streamingLogLevelOptions = computed(() => levelOptions(STREAMING_LOG_LEVELS));

function levelOptions(levels: string[]): { value: string; label: string }[] {
  return levels.map((level) => ({ value: level, label: t(`logs.level.${level}`) }));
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
    toast.add({ severity: 'warn', detail: t('system.instance.location_unavailable'), life: 4000 });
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
      toast.add({ severity: 'warn', detail: t('system.instance.location_unavailable'), life: 4000 });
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
  const notes = [t('system.network.restart_confirm'), target && t('system.network.new_address', { url: target })];
  dialog.openTextDialog({
    data: {
      title: t('common.message.confirm'),
      contentText: notes.filter(Boolean).join('\n\n'),
      markdown: true,
      confirmText: t('common.action.save_and_restart'),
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
  if (!port || __CAPACITOR__ || isElectronApp || window.location.port !== String(settings.value!.server!.port)) return undefined;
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
      title: t('common.message.confirm'),
      contentText: t('system.config.go2rtc_restart_confirm'),
      confirmText: t('common.action.save_and_restart'),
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
          title: t('system.server.restart'),
          confirmText: t('common.action.restart'),
          contentText: t('system.server.restart_confirm'),
          loading: isLoading,
        },
        onConfirm: beginRestart,
      });
      break;
    case 'reset':
      dialog.openTextDialog({
        data: {
          title: t('system.server.reset'),
          confirmText: t('common.action.reset'),
          confirmButtonProps: { severity: 'danger' },
          contentText: t('system.server.reset_confirm'),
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
          title: t('plugins.install.version_title'),
          confirmText: t('common.action.install'),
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
    currentElectronVersion.value = (await electron!.invoke('get-app-version')) ?? t('common.state.unknown');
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
      title: t('system.certificate.streaming_restart_title'),
      confirmText: t('common.action.restart'),
      contentText: t('system.certificate.streaming_restart_confirm'),
    },
    onConfirm: async () => {
      try {
        await restartGo2RtcFn();
        toast.add({ severity: 'success', detail: t('system.certificate.streaming_restarted'), life: 5000 });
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
      title: t('diagnostics.test.title'),
      confirmText: t('diagnostics.test.copy_report'),
      cancelText: t('common.action.close'),
      contentProps: {},
    },
  });
}

function openCertificateUpload(): void {
  dialog.openComponentDialog(CertificateUploadDialog, {
    data: {
      title: t('system.certificate_upload.title'),
      confirmText: t('common.action.upload'),
      contentProps: { hasCertificate: certificateState.value?.present === true },
    },
    onConfirm: (files: CertificateUploadResult) => sendCertificate(files),
  });
}

async function sendCertificate(files: CertificateUploadResult): Promise<void> {
  certificateBusy.value = true;
  try {
    certificateState.value = await uploadCertificate(files);
    toast.add({ severity: 'success', detail: t('system.certificate.stored'), life: 5000 });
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
      title: t('system.certificate.remove_title'),
      confirmText: t('common.action.remove'),
      confirmButtonProps: { severity: 'danger' },
      contentText: t('system.certificate.remove_confirm'),
      loading: certificateBusy,
    },
    onConfirm: dropCertificate,
  });
}

async function dropCertificate(): Promise<void> {
  certificateBusy.value = true;
  try {
    certificateState.value = await removeCertificate();
    toast.add({ severity: 'success', detail: t('system.certificate.removed'), life: 5000 });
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
    currentVersion.value = apiInfo.value?.version || t('common.state.unknown');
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
  if (can('backup:read')) {
    loadLastBackup();
  }
});
</script>

<style scoped></style>
