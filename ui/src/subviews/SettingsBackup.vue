<template>
  <div ref="pageRef">
    <div class="flex flex-col w-full gap-6">
      <div v-if="restores">
        <span class="card-title">{{ $t('backup.create.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('backup.create.description') }}</span>

              <div v-if="job?.state === 'running'" class="flex flex-col gap-2">
                <span class="text-xs text-muted">{{ jobText }}</span>
                <ProgressBar :mode="jobPercent === null ? 'indeterminate' : 'determinate'" :value="jobPercent ?? 0" :show-value="false" class="h-2" />
              </div>

              <div class="flex items-center gap-4">
                <span class="text-xs text-muted">{{ lastBackupText }}</span>
                <Button
                  :loading="isLoading || job?.state === 'running'"
                  class="ml-auto shrink-0 cui-button-medium"
                  :label="$t('common.action.download')"
                  @click="downloadBackup"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="backupKey">
        <span class="card-title">{{ $t('backup.key.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('backup.key.description') }}</span>

              <div class="flex flex-col field-gap">
                <InputGroup>
                  <InputText :model-value="backupKey.key" readonly type="text" class="font-mono" />
                  <CuiCopyAddon :value="backupKey.key" />
                </InputGroup>
                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">
                  {{ backupKey.confirmedAt ? $t('backup.key.saved_on', { date: formatDate(backupKey.confirmedAt) }) : $t('backup.key.not_saved_hint') }}
                </Message>
              </div>

              <div class="flex gap-2 ml-auto">
                <Button severity="secondary" outlined class="cui-button-medium" :label="$t('backup.key.save_file')" @click="saveKeyFile" />
                <Button v-if="!backupKey.confirmedAt" class="cui-button-medium" :label="$t('backup.key.confirm_saved')" @click="confirmKey" />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="restores">
        <span class="card-title">{{ $t('backup.move.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <template v-if="move && move.state !== 'offered' && move.state !== 'failed'">
                <span class="text-sm">{{ moveText }}</span>
                <ProgressBar v-if="move.transferred !== undefined" :value="moveSentPercent" />
                <Button
                  severity="secondary"
                  class="ml-auto cui-button-medium"
                  :label="move.state === 'sent' ? $t('backup.move.run_here') : $t('backup.move.cancel')"
                  @click="confirmRunHere"
                />
              </template>

              <template v-else>
                <span class="text-sm">{{ $t('backup.move.description') }}</span>
                <span v-if="move?.state === 'failed'" class="text-xs text-muted select-text">{{ move.error }}</span>

                <div v-if="move?.state === 'offered' && moveCode" class="flex flex-col field-gap">
                  <label class="cui-label">{{ $t('backup.move.code') }}</label>
                  <InputGroup>
                    <InputText :model-value="moveCode" readonly type="text" class="font-mono" />
                    <CuiCopyAddon :value="moveCode" />
                  </InputGroup>
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">
                    {{ $t('backup.move.code_instructions', { time: moveExpiry }) }}
                  </Message>
                </div>
                <span v-else-if="move?.state === 'offered'" class="text-xs text-muted">{{ $t('backup.move.code_hidden', { time: moveExpiry }) }}</span>

                <div class="flex gap-2 ml-auto">
                  <Button v-if="move?.state === 'offered'" severity="secondary" text :label="$t('backup.move.withdraw_code')" @click="withdrawMove" />
                  <Button
                    :loading="moveBusy"
                    :disabled="isRestoreActive"
                    class="cui-button-medium"
                    :label="move?.state === 'offered' ? $t('backup.move.new_code') : $t('backup.move.create_code')"
                    @click="createMoveCode"
                  />
                </div>
              </template>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="restores">
        <span class="card-title">{{ $t('backup.restore.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('backup.restore.description') }}</span>
              <CuiUploadFiles ref="filesRef" accept=".cuibackup, application/gzip, .tar, .tar.gz" @files-uploaded="(files: File[]) => (uploadedFiles = files)" />
              <Button
                :disabled="!uploadedFiles.length || isRestoreActive"
                class="ml-auto cui-button-medium"
                :label="$t('common.action.restore')"
                @click="restoreUploaded"
              />
              <span class="text-sm border-t-[1px] border-color pt-6">{{ $t('backup.restore.from_server') }}</span>
              <CuiMoveCodeForm :offers-code="move?.state === 'offered'" />
            </div>
          </template>
        </Card>
      </div>

      <div v-if="lastRestore || previousState">
        <span class="card-title">{{ $t('backup.restore.last_restore') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <div v-if="lastRestore" class="flex items-center gap-4">
                <div class="flex flex-col gap-1 min-w-0">
                  <span class="text-sm">{{ lastRestoreText }}</span>
                  <span class="text-xs text-muted">{{ formatDateTime(lastRestore.finishedAt ?? lastRestore.updatedAt) }}</span>
                  <span v-if="lastRestore.error" class="text-xs text-muted select-text">{{ lastRestore.error }}</span>
                </div>

                <div v-if="restores && lastRestore.state === 'ready'" class="flex gap-2 ml-auto shrink-0">
                  <Button severity="secondary" text :disabled="isRestoreActive" :label="$t('common.action.discard')" @click="discardStaged" />
                  <Button severity="secondary" :disabled="isRestoreActive" :label="$t('common.action.review')" @click="backupRestore.showStaged(lastRestore)" />
                </div>
              </div>

              <div v-if="missingPlugins.length" class="flex flex-col gap-2">
                <span class="text-sm font-semibold border-b-[1px] border-color pb-2">{{ $t('backup.restore.missing_plugins') }}</span>

                <div
                  v-for="plugin in missingPlugins"
                  :key="plugin.name"
                  class="flex items-center gap-3 py-1 -mx-2 px-2 rounded-lg min-w-0"
                  :data-missing-plugin="plugin.name"
                >
                  <div class="flex flex-col min-w-0">
                    <span class="text-sm truncate">{{ plugin.name }}@{{ plugin.version }}</span>
                    <span v-if="plugin.error" class="text-xs text-muted truncate select-text">{{ plugin.error }}</span>
                  </div>

                  <CuiEntryMore v-if="restores" class="ml-auto shrink-0" :disabled="!!pluginBusy" @click="entryMenu.openFrom" />
                </div>
              </div>

              <div v-if="previousState" class="flex items-center gap-4">
                <span class="text-sm">{{ $t('backup.restore.previous_setup', { date: formatDate(previousState.expiresAt) }) }}</span>
                <Button
                  v-if="restores"
                  severity="secondary"
                  :disabled="isRestoreActive"
                  class="ml-auto shrink-0 cui-button-medium"
                  :label="$t('backup.restore.undo')"
                  @click="confirmUndo"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div>
        <span class="card-title">{{ $t('backup.schedule.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div v-if="schedulerLoading" class="flex w-full items-center justify-center py-6">
              <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
            </div>

            <div v-else class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('backup.schedule.description') }}</span>

              <CuiToggleRow :label="$t('common.field.enabled')">
                <template #hint>
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-switch-hint">{{ $t('backup.schedule.enabled_hint') }}</Message>
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-switch-hint">{{ lastRunText }}</Message>
                  <Message
                    v-if="lastRun && lastRun.status !== 'success' && lastRun.message"
                    severity="secondary"
                    variant="simple"
                    size="small"
                    class="cui-input-switch-hint"
                    >{{ lastRun.message }}</Message
                  >
                </template>
                <ToggleSwitch v-model="schedulerForm.enabled" :disabled="schedulerSaving" />
              </CuiToggleRow>

              <template v-if="schedulerForm.enabled">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div class="flex flex-col field-gap">
                    <label for="backupInterval" class="cui-label">{{ $t('backup.schedule.interval') }}</label>
                    <Select
                      v-model="schedulerForm.interval"
                      input-id="backupInterval"
                      :options="intervalOptions"
                      option-label="label"
                      option-value="value"
                      :disabled="schedulerSaving"
                    />
                  </div>

                  <div class="flex flex-col field-gap">
                    <label for="backupTime" class="cui-label">{{ $t('common.field.time_of_day') }}</label>
                    <InputText id="backupTime" v-model="schedulerForm.time" placeholder="03:00" :disabled="schedulerSaving" :invalid="!timeValid" />
                  </div>

                  <div v-if="schedulerForm.interval === 'weekly'" class="flex flex-col field-gap">
                    <label for="backupWeekday" class="cui-label">{{ $t('backup.schedule.weekday') }}</label>
                    <Select
                      v-model="schedulerForm.weekday"
                      input-id="backupWeekday"
                      :options="weekdayOptions"
                      option-label="label"
                      option-value="value"
                      :disabled="schedulerSaving"
                    />
                  </div>

                  <div v-if="schedulerForm.interval === 'monthly'" class="flex flex-col field-gap">
                    <label for="backupDayOfMonth" class="cui-label">{{ $t('backup.schedule.day_of_month') }}</label>
                    <CuiNumberStepper
                      v-model="schedulerForm.dayOfMonth"
                      input-id="backupDayOfMonth"
                      :min="1"
                      :max="28"
                      :use-grouping="false"
                      :disabled="schedulerSaving"
                    />
                  </div>

                  <div class="flex flex-col field-gap" :class="{ 'sm:col-span-2': schedulerForm.interval === 'daily' }">
                    <label for="backupRetention" class="cui-label">{{ $t('backup.schedule.keep') }}</label>
                    <CuiNumberStepper v-model="schedulerForm.retention" input-id="backupRetention" :min="1" :max="60" :use-grouping="false" :disabled="schedulerSaving" />
                    <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('backup.schedule.keep_hint') }}</Message>
                  </div>
                </div>

                <div class="flex flex-col field-gap">
                  <label for="backupDestination" class="cui-label">{{ $t('backup.schedule.destination') }}</label>
                  <InputText id="backupDestination" v-model="schedulerForm.destinationPath" :placeholder="defaultDestination" :disabled="schedulerSaving || !restores" />
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('backup.schedule.destination_hint') }}</Message>
                  <Message v-if="savedDestination" severity="secondary" variant="simple" size="small" class="cui-input-hint select-text">
                    {{ $t('backup.schedule.saved_in', { path: savedDestination }) }}
                  </Message>
                </div>
              </template>

              <div class="flex items-center gap-2">
                <Button
                  severity="secondary"
                  :loading="schedulerRunning"
                  :disabled="schedulerSaving"
                  class="ml-auto cui-button-medium"
                  :label="$t('common.action.run_now')"
                  @click="runSchedulerNow"
                />
                <Button
                  :loading="schedulerSaving"
                  :disabled="schedulerRunning || !timeValid || !schedulerDirty"
                  class="cui-button-medium"
                  :label="$t('common.action.save')"
                  @click="saveScheduler"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div>
        <span class="card-title">{{ $t('backup.list.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div v-if="schedulerLoading" class="flex w-full items-center justify-center py-6">
              <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
            </div>
            <div v-else class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('backup.list.description') }}</span>

              <CuiDataTable ref="backupsTableRef" :value="scheduledBackups" data-key="filename" :pt="CUI_DATA_TABLE_PT" striped-rows scrollable>
                <Column field="timestamp" sortable :header="$t('backup.list.created')" header-class="p-2" class="p-2">
                  <template #body="{ data }">
                    <div class="flex flex-col min-w-0" :data-row-id="data.filename">
                      <span class="text-sm text-color whitespace-nowrap">{{ formatDateTime(data.timestamp) }}</span>
                      <span class="text-xs text-muted truncate font-mono">{{ data.filename }}</span>
                    </div>
                  </template>
                </Column>
                <Column field="size" sortable :header="$t('common.field.file_size')" header-class="p-2" class="p-2 text-sm whitespace-nowrap tabular-nums">
                  <template #body="{ data }">{{ formatBytes(data.size) }}</template>
                </Column>
                <Column
                  field="encrypted"
                  sortable
                  :sort-field="encryptionLabel"
                  :header="$t('backup.list.encryption')"
                  header-class="p-2"
                  class="p-2 text-sm whitespace-nowrap"
                >
                  <template #body="{ data }">{{ encryptionLabel(data) }}</template>
                </Column>
                <Column field="actions" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                  <template #body>
                    <div class="cui-entry-tools justify-end">
                      <CuiEntryMore @click="backupMenu.openFrom" />
                    </div>
                  </template>
                </Column>
                <template #empty>
                  <span class="text-muted text-sm">{{ $t('backup.list.empty') }}</span>
                </template>
              </CuiDataTable>
            </div>
          </template>
        </Card>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { isEqual } from '@camera.ui/common/utils';
import RestoreIcon from '~icons/mdi/backup-restore';
import TrashIcon from '~icons/mdi/delete-outline';
import DownloadIcon from '~icons/mdi/download';
import RetryIcon from '~icons/mdi/refresh';

import {
  backupDownloadSourceFn,
  backupJobFn,
  backupKeyFn,
  cancelMoveFn,
  cancelRestoreFn,
  confirmBackupKeyFn,
  createMoveFn,
  deleteScheduledBackupFn,
  discardRestorePluginFn,
  getBackupSchedulerFn,
  getRestoreFn,
  moveStatusFn,
  patchBackupSchedulerFn,
  retryRestorePluginFn,
  runBackupSchedulerFn,
  scheduledBackupDownloadSourceFn,
  startBackupJobFn,
} from '@/api/routes/backup.js';
import { entryRowId } from '@/common/entryMenu.js';
import { formatBytes, formatDate, formatDateTime, formatMoment, formatRelativeTime, formatTime } from '@/common/format.js';
import { extractErrorMessage } from '@/common/utils.js';
import { CUI_DATA_TABLE_PT } from '@/components/CuiDataTable/types.js';
import { readThemeStorage } from '@/stores/theme.js';

import type { MenuItem } from '@/components/CuiMenu/types.js';
import type CuiUploadFiles from '@/components/CuiUploadFIles/CuiUploadFiles.vue';
import type {
  BackupJob,
  BackupKeyInfo,
  DBBackupSchedulerLastRun,
  DBBackupSchedulerSettings,
  MoveState,
  MoveStatus,
  RestoreOverview,
  ScheduledBackupEntry,
  UiLocalStorage,
  UserLanguage,
} from '@shared/types';

const MOVE_PENDING_STATES = new Set<MoveState>(['offered', 'preparing', 'packing', 'ready']);
const MOVE_POLL_INTERVAL_MS = 2000;
const JOB_POLL_INTERVAL_MS = 1000;
const JOB_POLL_ATTEMPTS = 10;

const dialog = useCuiDialog();
const toast = useCuiToast();
const { t } = useI18n();
const editable = useEditable();
const restores = computed(() => editable.value && can('backup_restore:write'));
const backupRestore = useBackupRestore();
const { beginServerRestart } = useServerRestart();
const serverChannel = useSocket('/server');

const filesRef = useTemplateRef<InstanceType<typeof CuiUploadFiles>>('filesRef');
const pageRef = useTemplateRef('pageRef');
const backupsTableRef = useTemplateRef('backupsTableRef');

const entryMenu = useEntryMenu(pageRef, { selector: '[data-missing-plugin]', items: pluginMenuItems });
const backupMenu = useEntryMenu(backupsTableRef, { selector: '.p-datatable-tbody > tr', items: backupMenuItems });
const uploadedFiles = shallowRef<File[]>([]);
const isLoading = ref(false);
const schedulerLoading = ref(true);
const schedulerSaving = ref(false);
const schedulerRunning = ref(false);
const downloadingBackup = ref<string | null>(null);
const scheduledBackups = ref<ScheduledBackupEntry[]>([]);
const defaultDestination = ref('');
const destination = ref('');
const lastBackupAt = ref<number>();
const job = ref<BackupJob | null>(null);
const backupKey = ref<BackupKeyInfo | null>(null);
const lastRun = ref<DBBackupSchedulerLastRun>();
const restoreOverview = ref<RestoreOverview>();
const pluginBusy = ref<string | null>(null);
const move = ref<MoveStatus | null>(null);
const moveCode = ref('');
const moveBusy = ref(false);
let movePollTimer: ReturnType<typeof setTimeout> | undefined;
const schedulerForm = reactive<Omit<DBBackupSchedulerSettings, 'lastRun'>>({
  enabled: false,
  interval: 'daily',
  time: '03:00',
  weekday: 0,
  dayOfMonth: 1,
  retention: 7,
  destinationPath: '',
});

const savedScheduler = ref<Omit<DBBackupSchedulerSettings, 'lastRun'>>();

const timeValid = computed(() => /^([01]\d|2[0-3]):[0-5]\d$/.test(schedulerForm.time));
const schedulerDirty = computed(() => !!savedScheduler.value && !isEqual({ ...schedulerForm }, savedScheduler.value));

const jobPercent = computed(() => (job.value?.phase === 'packing' && job.value.total ? Math.round((job.value.done / job.value.total) * 100) : null));

const jobText = computed(() => (job.value?.phase === 'packing' ? t('backup.create.packing') : t('backup.create.copying_databases')));

const lastBackupText = computed(() =>
  lastBackupAt.value ? t('backup.create.last_backup_ago', { ago: formatRelativeTime(lastBackupAt.value) }) : t('backup.create.no_backup'),
);

const savedDestination = computed(() => (destination.value && destination.value !== defaultDestination.value ? destination.value : ''));

const intervalOptions = computed(() => (['daily', 'weekly', 'monthly'] as const).map((value) => ({ label: t(`backup.schedule.interval_${value}`), value })));

const weekdayOptions = computed(() =>
  Array.from({ length: 7 }, (_, i) => ({
    label: formatMoment(new Date(2024, 0, 7 + i, 12), { weekday: 'long' }),
    value: i,
  })),
);

const lastRestore = computed(() => {
  const status = restoreOverview.value?.status;
  return status && status.state !== 'cancelled' && status.state !== 'expired' ? status : null;
});

const previousState = computed(() => restoreOverview.value?.previous ?? null);

const missingPlugins = computed(() =>
  lastRestore.value && lastRestore.value.state !== 'ready' ? lastRestore.value.plugins.filter((plugin) => plugin.state === 'failed' || plugin.state === 'pending') : [],
);

const lastRestoreText = computed(() => {
  switch (lastRestore.value?.state) {
    case 'ready':
      return t('backup.restore.waiting');
    case 'confirmed':
    case 'applied':
      return t('backup.restore.running');
    case 'done':
      return lastRestore.value.kind === 'undo' ? t('backup.result.undone') : t('backup.result.done');
    case 'done-with-problems':
      return t('backup.result.plugins_missing');
    case 'failed':
      return t('backup.result.failed');
    case 'rolled-back':
      return t('backup.result.rolled_back');
    default:
      return '';
  }
});

const moveExpiry = computed(() => (move.value ? formatTime(move.value.expiresAt) : ''));

const moveSentPercent = computed(() => (move.value?.size && move.value.transferred !== undefined ? Math.round((move.value.transferred / move.value.size) * 100) : 0));

const moveText = computed(() => {
  const target = move.value?.target ?? '';
  if (move.value?.state === 'sent') {
    return t('backup.move.moved', { target, date: formatDateTime(move.value.sentAt ?? move.value.createdAt) });
  }
  return t('backup.move.taking_over', { target });
});

const lastRunText = computed(() => {
  if (!lastRun.value) return t('backup.schedule.never_run');
  const date = formatDateTime(lastRun.value.timestamp);
  return lastRun.value.status === 'success' ? `${t('backup.schedule.last_run', { date })} ✓` : t('backup.schedule.last_run_failed', { date });
});

async function downloadBackup(): Promise<void> {
  isLoading.value = true;

  try {
    const uiLocalStorage: Partial<UiLocalStorage> = {};

    // a value left over from an older release must not fail the whole download
    const ui = localStorage.getItem('ui');
    if (ui) {
      try {
        uiLocalStorage.ui = JSON.parse(ui);
      } catch {
        // unreadable, back up the rest
      }
    }

    const language = localStorage.getItem('language');
    if (language) {
      uiLocalStorage.language = language as UserLanguage;
    }

    if (localStorage.getItem('theme')) {
      uiLocalStorage.theme = readThemeStorage();
    }

    const started = await startBackupJobFn(uiLocalStorage);

    if (started) {
      job.value = started;
      const finished = await waitForJob(started.id);
      if (finished.state === 'failed') throw new Error(finished.error);
      lastBackupAt.value = finished.startedAt;
      if (finished.download) {
        await download({ url: finished.download.url, filename: finished.download.filename, mimeType: 'application/octet-stream' });
      }
      askToKeepKey();
    } else {
      const timestamp = Date.now();
      const source = await backupDownloadSourceFn(uiLocalStorage);

      await download({
        filename: `cameraui-backup-${timestamp}.tar.gz`,
        mimeType: 'application/gzip',
        ...source,
      });
    }
  } catch (error: any) {
    if (job.value?.state === 'running') job.value = null;
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 10000 });
  }

  isLoading.value = false;
}

async function waitForJob(id: string): Promise<BackupJob> {
  let failures = 0;

  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, JOB_POLL_INTERVAL_MS));

    let current: BackupJob | null;
    try {
      current = await backupJobFn();
      failures = 0;
    } catch (error) {
      if (++failures < JOB_POLL_ATTEMPTS) continue;
      throw error;
    }

    // a restart drops the job
    if (current?.id !== id) throw new Error(t('backup.create.interrupted'));
    job.value = current;
    if (current.state !== 'running') return current;
  }
}

async function loadKey(): Promise<void> {
  if (!restores.value) return;
  try {
    backupKey.value = await backupKeyFn();
  } catch {
    // servers before 2.4.0 have no key
  }
}

async function confirmKey(): Promise<void> {
  try {
    backupKey.value = await confirmBackupKeyFn();
  } catch (error: any) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
  }
}

async function saveKeyFile(): Promise<void> {
  if (!backupKey.value) return;

  try {
    const text = `${t('backup.key.file_text')}\n\n${backupKey.value.key}\n`;
    await download({ blob: new Blob([text], { type: 'text/plain' }), filename: 'camera.ui-backup-key.txt', mimeType: 'text/plain' });
  } catch (error: any) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
  }
}

function askToKeepKey(): void {
  if (!backupKey.value || backupKey.value.confirmedAt) return;

  dialog.openTextDialog({
    data: {
      title: t('backup.key.reminder_title'),
      contentText: `${t('backup.key.reminder')}\n\n\`${backupKey.value.key}\``,
      markdown: true,
      confirmText: t('backup.key.confirm_saved'),
    },
    onConfirm: confirmKey,
  });
}

function restoreUploaded(): void {
  const file = uploadedFiles.value[0];
  if (!file) return;

  filesRef.value?.reset();
  uploadedFiles.value = [];
  backupRestore.upload(file);
}

async function loadRestore(): Promise<void> {
  try {
    restoreOverview.value = await getRestoreFn();
  } catch (error: any) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
  }
}

async function discardStaged(): Promise<void> {
  try {
    await cancelRestoreFn();
  } catch (error: any) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
  }
  await loadRestore();
}

function backupMenuItems(entry: HTMLElement): MenuItem[] {
  const filename = entryRowId(entry);
  const backup = scheduledBackups.value.find((item) => item.filename === filename);
  if (!backup) return [];
  const remove = {
    key: 'remove',
    label: t('common.action.remove'),
    icon: TrashIcon,
    buttonProps: { severity: 'danger' },
    onClick: () => confirmDeleteScheduled(backup),
  };
  if (!restores.value) return [remove];
  return [
    {
      key: 'restore',
      label: t('common.action.restore'),
      icon: RestoreIcon,
      disabled: isRestoreActive.value,
      onClick: () => backupRestore.stageScheduled(backup.filename),
    },
    {
      key: 'download',
      label: t('common.action.download'),
      icon: DownloadIcon,
      loading: downloadingBackup.value === backup.filename,
      onClick: () => downloadScheduled(backup),
    },
    remove,
  ];
}

function pluginMenuItems(entry: HTMLElement): MenuItem[] {
  const { missingPlugin } = entry.dataset;
  if (!restores.value || !missingPlugin || !missingPlugins.value.some((plugin) => plugin.name === missingPlugin)) return [];
  return [
    { key: 'retry', label: t('common.action.retry'), icon: RetryIcon, disabled: !!pluginBusy.value, onClick: () => retryPlugin(missingPlugin) },
    {
      key: 'discard',
      label: t('common.action.discard'),
      icon: TrashIcon,
      disabled: !!pluginBusy.value,
      buttonProps: { severity: 'danger' },
      onClick: () => discardPlugin(missingPlugin),
    },
  ];
}

async function retryPlugin(name: string): Promise<void> {
  pluginBusy.value = name;
  try {
    await retryRestorePluginFn(name);
  } catch (error: any) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 10000 });
  } finally {
    pluginBusy.value = null;
    await loadRestore();
  }
}

async function discardPlugin(name: string): Promise<void> {
  pluginBusy.value = name;
  try {
    await discardRestorePluginFn(name);
  } catch (error: any) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
  } finally {
    pluginBusy.value = null;
    await loadRestore();
  }
}

function confirmUndo(): void {
  dialog.openTextDialog({
    data: {
      title: t('common.message.confirm'),
      contentText: t('backup.restore.undo_confirm'),
      confirmText: t('backup.restore.undo'),
    },
    onConfirm: () => backupRestore.undo(),
  });
}

async function loadMove(): Promise<void> {
  clearTimeout(movePollTimer);
  try {
    move.value = await moveStatusFn();
  } catch {
    // the server restarts for the move, the next round asks again
  }

  if (move.value?.state !== 'offered') moveCode.value = '';
  if (move.value && MOVE_PENDING_STATES.has(move.value.state)) movePollTimer = setTimeout(loadMove, MOVE_POLL_INTERVAL_MS);
}

async function createMoveCode(): Promise<void> {
  moveBusy.value = true;
  try {
    const offer = await createMoveFn([location.host]);
    move.value = offer.status;
    moveCode.value = offer.code;
  } catch (error: any) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 10000 });
  } finally {
    moveBusy.value = false;
  }
}

async function withdrawMove(): Promise<void> {
  try {
    const { restart } = await cancelMoveFn();
    if (restart) beginServerRestart();
  } catch (error: any) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
  }
  moveCode.value = '';
  await loadMove();
}

function confirmRunHere(): void {
  const sent = move.value?.state === 'sent';
  dialog.openTextDialog({
    data: {
      title: t('common.message.confirm'),
      contentText: sent ? t('backup.move.run_here_confirm') : t('backup.move.cancel_confirm'),
      confirmText: sent ? t('backup.move.run_here') : t('backup.move.cancel'),
    },
    onConfirm: withdrawMove,
  });
}

function encryptionLabel(backup: ScheduledBackupEntry): string {
  if (!backup.encrypted) return t('backup.list.not_encrypted');
  return backup.ownKey === false ? t('backup.list.other_key') : t('backup.list.encrypted');
}

async function loadScheduler(): Promise<void> {
  try {
    const state = await getBackupSchedulerFn();
    const { lastRun: storedLastRun, ...settings } = state.settings;
    Object.assign(schedulerForm, settings);
    savedScheduler.value = { ...settings };
    lastRun.value = storedLastRun;
    scheduledBackups.value = state.backups;
    defaultDestination.value = state.defaultDestination;
    destination.value = state.destination ?? '';
    lastBackupAt.value = state.lastBackupAt;
  } catch (error: any) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
  } finally {
    schedulerLoading.value = false;
  }
}

async function saveScheduler(): Promise<void> {
  if (!timeValid.value) return;

  schedulerSaving.value = true;
  try {
    const settings = await patchBackupSchedulerFn({ ...schedulerForm });
    lastRun.value = settings.lastRun;
    toast.add({ severity: 'success', detail: t('backup.schedule.saved'), life: 3000 });
    await loadScheduler();
  } catch (error: any) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
  } finally {
    schedulerSaving.value = false;
  }
}

async function runSchedulerNow(): Promise<void> {
  schedulerRunning.value = true;
  try {
    const result = await runBackupSchedulerFn();
    lastRun.value = result;
    toast.add({ severity: 'success', detail: t('backup.create.created'), life: 3000 });
  } catch (error: any) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
  } finally {
    schedulerRunning.value = false;
    await loadScheduler();
  }
}

async function downloadScheduled(backup: ScheduledBackupEntry): Promise<void> {
  downloadingBackup.value = backup.filename;
  try {
    const source = await scheduledBackupDownloadSourceFn(backup.filename);
    await download({ filename: backup.filename, mimeType: backup.encrypted ? 'application/octet-stream' : 'application/gzip', ...source });
  } catch (error: any) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
  } finally {
    downloadingBackup.value = null;
  }
}

function confirmDeleteScheduled(backup: ScheduledBackupEntry): void {
  dialog.openTextDialog({
    data: {
      title: t('common.message.confirm'),
      contentText: t('backup.list.delete_confirm', { filename: backup.filename }),
      confirmText: t('common.action.remove'),
      confirmButtonProps: { severity: 'danger' },
    },
    onConfirm: async () => {
      try {
        await deleteScheduledBackupFn(backup.filename);
        toast.add({ severity: 'success', detail: t('backup.list.deleted'), life: 3000 });
        await loadScheduler();
      } catch (error: any) {
        toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
      }
    },
  });
}

async function loadJob(): Promise<void> {
  try {
    const current = await backupJobFn();
    if (current?.source !== 'move') job.value = current;
  } catch {
    // the progress shows with the next socket update
  }
}

serverChannel.on<BackupJob>('backup-job', (payload) => {
  if (payload.source === 'move') return;
  job.value = payload;
  if (payload.state === 'done') lastBackupAt.value = payload.startedAt;
  if (payload.source === 'schedule' && payload.state !== 'running') loadScheduler();
});

watch(isRestoreActive, (active) => {
  if (!active) loadRestore();
});

onMounted(() => {
  loadScheduler();
  loadRestore();
  loadMove();
  loadKey();
  loadJob();
});

onBeforeUnmount(() => clearTimeout(movePollTimer));
</script>

<style scoped></style>
