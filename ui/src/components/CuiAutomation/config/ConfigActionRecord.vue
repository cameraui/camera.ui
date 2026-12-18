<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.camera') }}</label>
      <Select
        :model-value="data.cameraId"
        :options="cameraOptions"
        option-label="label"
        option-value="value"
        :placeholder="t('components.automation_nodes.camera_select')"
        class="w-full"
        @update:model-value="update('cameraId', $event)"
      />
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.record_qualities') }}</label>
      <span class="text-xs text-muted">{{ t('components.automation_nodes.record_qualities_hint') }}</span>
    </div>

    <div v-for="role in RECORD_ROLES" :key="role" class="flex items-center justify-between gap-3">
      <span class="text-sm">{{ t(`components.player.source_role_${role}`) }}</span>
      <Select
        :model-value="data.minutes[role] ?? 0"
        :options="minuteOptions"
        option-label="label"
        option-value="value"
        size="small"
        class="w-32 shrink-0"
        @update:model-value="setMinutes(role, $event)"
      />
    </div>

    <CuiToggleRow :label="t('components.record_on_request.lock')" :hint="t('components.record_on_request.lock_hint')" :label-for="`record-lock-${nodeId}`">
      <ToggleSwitch :model-value="data.lock" :input-id="`record-lock-${nodeId}`" @update:model-value="update('lock', $event)" />
    </CuiToggleRow>
    <div v-if="data.lock" class="flex items-center justify-between gap-3">
      <span class="text-sm">{{ t('components.player.lock_duration') }}</span>
      <Select
        :model-value="data.lockDays"
        :options="lockOptions"
        option-label="label"
        option-value="value"
        size="small"
        class="w-32 shrink-0"
        @update:model-value="update('lockDays', $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { RECORD_MINUTES } from '@/components/CuiDialog/templates/RecordOnRequest/types.js';
import { LOCK_DAYS } from '@/components/CuiTimelineLock/types.js';
import { useLockLabels } from '@/components/CuiTimelineLock/useLockLabels.js';
import { useActionCameraOptions } from './useCameraOptions.js';

import type { ConfigActionRecordProps, ConfigNodeUpdateEmits } from '../types.js';

const RECORD_ROLES = ['high', 'mid', 'low'] as const;

const props = defineProps<ConfigActionRecordProps>();

const emit = defineEmits<ConfigNodeUpdateEmits>();

const { t } = useI18n();
const { lockDaysLabel } = useLockLabels();
const cameraOptions = useActionCameraOptions(() => props.nodeId);

const minuteOptions = computed(() =>
  RECORD_MINUTES.map((value) => ({ value, label: value === 0 ? t('components.record_on_request.off') : t('components.record_on_request.minutes', { count: value }) })),
);
const lockOptions = computed(() => LOCK_DAYS.map((value) => ({ value, label: lockDaysLabel(value) })));

function setMinutes(role: (typeof RECORD_ROLES)[number], value: number): void {
  emit('update:data', { minutes: { ...props.data.minutes, [role]: value } });
}

function update(key: string, value: unknown) {
  emit('update:data', { [key]: value });
}
</script>
