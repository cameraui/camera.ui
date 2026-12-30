<template>
  <div class="flex flex-col gap-3">
    <span v-if="!lockIds && shown.length" class="text-muted text-sm">{{ $t('recordings.lock.total_size', { size: formatStorageSize(totalBytes) }) }}</span>

    <div v-if="loading" class="flex flex-col gap-2">
      <Skeleton v-for="i in 3" :key="i" height="60px" border-radius="12px" />
    </div>

    <CuiEmptyState v-else-if="!shown.length" :title="$t('recordings.lock.empty')" :hint="$t('recordings.lock.empty_hint')">
      <template #icon>
        <i-tabler:lock-open />
      </template>
    </CuiEmptyState>

    <template v-else>
      <div v-for="lock in shown" :key="lock.id" class="cui-card h-auto! shrink-0 p-2 flex items-center gap-3">
        <button type="button" class="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer" @click="jump(lock)">
          <i-tabler:lock class="w-5 h-5 shrink-0 text-amber-500" />
          <div class="min-w-0">
            <div class="text-sm font-medium truncate">{{ lockRangeLabel(lock.startMs, lock.endMs) }}</div>
            <div class="text-xs text-muted truncate">{{ details(lock) }}</div>
          </div>
        </button>

        <span v-if="!can('recordings:write', lock.cameraId)" class="text-muted text-xs shrink-0">{{ lockUntilLabel(lock.expiresMs) }}</span>
        <Button
          v-if="can('recordings:write', lock.cameraId)"
          v-tooltip.top="$t('recordings.lock.duration')"
          :label="lockUntilLabel(lock.expiresMs)"
          text
          size="small"
          severity="secondary"
          :disabled="pendingId === lock.id"
          class="shrink-0"
          @click="openDuration($event, lock)"
        />
        <Button
          v-if="can('recordings:write', lock.cameraId)"
          v-tooltip.top="$t('recordings.lock.unlock')"
          text
          rounded
          severity="secondary"
          :loading="pendingId === lock.id"
          class="cui-button-small shrink-0"
          @click="removeLock(lock)"
        >
          <template #icon>
            <i-tabler:lock-open width="100%" height="100%" />
          </template>
        </Button>
      </div>
    </template>

    <CuiMenu ref="durationMenuRef" :items="durationItems" />
  </div>
</template>

<script setup lang="ts">
import { formatStorageSize } from '@/common/format.js';
import { extractErrorMessage } from '@/common/utils.js';
import { DAY_MS, LOCK_DAYS } from '@/components/CuiTimelineLock/types.js';
import { useLockLabels } from '@/components/CuiTimelineLock/useLockLabels.js';

import type { RecordingLock } from '@camera.ui/nvr';
import type { DynamicDialogInstance } from 'openvue/dynamicdialogoptions';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { RecordingLocksProps } from './types.js';

const props = defineProps<RecordingLocksProps>();

const { t } = useI18n();
const toast = useCuiToast();
const dialogRef = inject<Ref<DynamicDialogInstance>>('dialogRef')!;
const { lockDaysLabel, lockUntilLabel, lockRangeLabel } = useLockLabels();

const durationMenuRef = useTemplateRef('durationMenuRef');
const locks = ref<RecordingLock[]>([]);
const totalBytes = ref(0);
const loading = ref(true);
const pendingId = ref('');
const menuLock = ref<RecordingLock>();

const shown = computed(() => (props.lockIds ? locks.value.filter((lock) => props.lockIds!.includes(lock.id)) : locks.value));

const durationItems = computed<MenuItem[]>(() =>
  LOCK_DAYS.map((days) => ({
    key: String(days),
    label: lockDaysLabel(days),
    onClick: () => {
      if (menuLock.value) changeDuration(menuLock.value, days * DAY_MS);
    },
  })),
);

function details(lock: RecordingLock): string {
  const parts = [formatStorageSize(lock.bytes)];
  if (lock.source === 'record') parts.push(t('recordings.lock.requested'));
  return parts.join(' · ');
}

function jump(lock: RecordingLock): void {
  props.onJump(lock);
  dialogRef.value.close();
}

function openDuration(event: Event, lock: RecordingLock): void {
  menuLock.value = lock;
  durationMenuRef.value?.toggleMenu(event);
}

async function load(): Promise<void> {
  try {
    const result = await props.list();
    locks.value = result.locks;
    totalBytes.value = result.totalBytes;
  } catch (error) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 5000 });
  } finally {
    loading.value = false;
  }
}

async function changeDuration(lock: RecordingLock, durationMs: number): Promise<void> {
  pendingId.value = lock.id;
  try {
    const updated = await props.update(lock.id, durationMs);
    locks.value = locks.value.map((l) => (l.id === lock.id ? { ...updated, bytes: l.bytes } : l));
  } catch (error) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 5000 });
  } finally {
    pendingId.value = '';
  }
}

async function removeLock(lock: RecordingLock): Promise<void> {
  pendingId.value = lock.id;
  try {
    await props.unlock(lock.id);
    await load();
  } catch (error) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 5000 });
  } finally {
    pendingId.value = '';
  }
}

load();
</script>
