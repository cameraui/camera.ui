<template>
  <div class="flex flex-col gap-6">
    <Message v-if="loadFailed || (state && !state.available)" severity="warn" variant="simple" size="small">{{ $t('recordings.request.unavailable') }}</Message>

    <div v-else-if="!state" class="flex flex-col gap-2">
      <Skeleton v-for="i in 3" :key="i" height="52px" border-radius="12px" />
    </div>

    <template v-else>
      <span class="text-sm text-muted">{{ $t('recordings.request.description') }}</span>

      <div class="flex flex-col gap-2">
        <CuiToggleRow v-for="tier in state.tiers" :key="tier.role" :label="$t(`live.quality.${tier.role}`)" :hint="$t(`recordings.request.mode_${tier.mode}`)">
          <Select
            v-if="tier.mode !== 'continuous'"
            v-model="choice.minutes[tier.role]"
            :options="minuteOptions"
            option-label="label"
            option-value="value"
            size="small"
            class="w-32"
          />
        </CuiToggleRow>
        <span v-if="eventTiers > 1" class="text-xs text-muted">{{ $t('recordings.request.shared_end_hint') }}</span>
      </div>

      <div class="flex flex-col gap-2">
        <CuiToggleRow :label="$t('recordings.request.lock')" :hint="$t('recordings.request.lock_hint')" label-for="recordOnRequestLock">
          <ToggleSwitch v-model="choice.lock" input-id="recordOnRequestLock" />
        </CuiToggleRow>
        <CuiToggleRow v-if="choice.lock" :label="$t('recordings.lock.duration')">
          <Select v-model="choice.lockDays" :options="lockOptions" option-label="label" option-value="value" size="small" class="w-32" />
        </CuiToggleRow>
      </div>

      <div v-if="running.length" class="flex flex-col gap-2">
        <span class="section-title">{{ $t('recordings.request.running_now') }}</span>
        <CuiToggleRow v-for="tier in running" :key="`running-${tier.role}`" :label="$t(`live.quality.${tier.role}`)" :hint="runningHint(tier)">
          <span class="size-2 rounded-full bg-red-500 animate-pulse" />
        </CuiToggleRow>
        <span v-if="state.locked" class="text-xs text-muted">{{ $t('recordings.request.running_locked') }}</span>
        <Button :label="$t('common.action.stop')" severity="danger" variant="outlined" size="small" :loading="stopping" @click="stop" />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useRecordOnRequest } from '@camera.ui/nvr';

import { formatCardTime, formatDuration, formatUnit } from '@/common/format.js';
import { extractErrorMessage } from '@/common/utils.js';
import { DAY_MS, LOCK_DAYS } from '@/components/CuiTimelineLock/types.js';
import { useLockLabels } from '@/components/CuiTimelineLock/useLockLabels.js';
import { DEFAULT_LOCK_DAYS, DEFAULT_RECORD_MINUTES, RECORD_MINUTES } from './types.js';

import type { RecordRequestState, RecordTier } from '@camera.ui/nvr';
import type { CustomDialogComponent } from '@/composables/useCuiDialog.js';
import type { RecordOnRequestChoice, RecordOnRequestProps } from './types.js';

const props = defineProps<RecordOnRequestProps>();

const { t } = useI18n();
const toast = useCuiToast();
const { getState, record, stop: stopRequest } = useRecordOnRequest();
const { lockDaysLabel } = useLockLabels();
const now = useNow({ scheduler: (tick) => useIntervalFn(tick, 1_000) });

const state = ref<RecordRequestState>();
const loadFailed = ref(false);
const stopping = ref(false);
const choice = ref<RecordOnRequestChoice>({ minutes: {}, lock: true, lockDays: DEFAULT_LOCK_DAYS });

const minuteOptions = computed(() => RECORD_MINUTES.map((value) => ({ value, label: value === 0 ? t('recordings.request.duration_off') : formatUnit(value, 'minute') })));
const lockOptions = computed(() => LOCK_DAYS.map((value) => ({ value, label: lockDaysLabel(value) })));
const eventTiers = computed(() => state.value?.tiers.filter((tier) => tier.mode === 'event' || tier.mode === 'adhoc').length ?? 0);
const running = computed(() => state.value?.tiers.filter((tier) => tier.untilMs > now.value.getTime()) ?? []);

function runningHint(tier: RecordTier): string {
  const left = Math.ceil((tier.untilMs - now.value.getTime()) / 1000) * 1000;
  return t('recordings.request.running_until', { time: formatCardTime(tier.untilMs), left: formatDuration(left, 'narrow') });
}

async function load(): Promise<void> {
  try {
    state.value = await getState(props.cameraId);
    choice.value.minutes = Object.fromEntries(state.value.tiers.map((tier) => [tier.role, tier.mode === 'continuous' ? 0 : DEFAULT_RECORD_MINUTES]));
  } catch {
    loadFailed.value = true;
  }
}

async function stop(): Promise<void> {
  stopping.value = true;
  try {
    state.value = await stopRequest(props.cameraId);
    toast.add({ severity: 'success', detail: t('recordings.request.stopped'), life: 4000 });
  } catch (error) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 5000 });
  } finally {
    stopping.value = false;
  }
}

defineExpose<CustomDialogComponent>({
  onConfirm: async () => {
    const offered = state.value?.tiers.filter((tier) => tier.mode !== 'continuous') ?? [];
    const roles = Object.fromEntries(
      offered.filter((tier) => (choice.value.minutes[tier.role] ?? 0) > 0).map((tier) => [tier.role, choice.value.minutes[tier.role]! * 60_000]),
    );
    if (!state.value?.available || !Object.keys(roles).length) {
      toast.add({ severity: 'info', detail: t('recordings.request.quality_required'), life: 4000 });
      return null;
    }
    const result = await record({
      cameraId: props.cameraId,
      roles,
      lock: choice.value.lock,
      lockDurationMs: choice.value.lockDays * DAY_MS,
      trigger: 'camera',
    });
    toast.add({ severity: 'success', detail: t('recordings.request.started'), life: 4000 });
    return result;
  },
});

load();
</script>
