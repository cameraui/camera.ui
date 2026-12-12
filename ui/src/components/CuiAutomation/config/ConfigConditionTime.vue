<template>
  <div class="flex flex-col gap-4">
    <div class="cui-banner cui-banner-info">
      <i-mdi:information-outline class="w-5 h-5 shrink-0" />
      <span>{{ t('components.automation_nodes.condition_time_info') }}</span>
    </div>

    <div v-for="edge in edges" :key="edge.key" class="flex flex-col field-gap">
      <label class="cui-label">{{ edge.label }}</label>
      <Select
        :model-value="edge.sun ?? 'time'"
        :options="boundaryOptions"
        option-label="label"
        option-value="value"
        class="w-full"
        @update:model-value="setSun(edge.key, $event)"
      />
      <DatePicker
        v-if="!edge.sun"
        :model-value="timeToDate(edge.time)"
        time-only
        show-icon
        icon-display="input"
        class="w-full"
        @update:model-value="setTime(edge.key, $event as Date | null)"
      />
      <CuiNumberStepper
        v-else
        :model-value="edge.offset ?? 0"
        :min="-720"
        :max="720"
        :suffix="` ${t('components.automation_nodes.unit_minutes_short')}`"
        fluid
        @update:model-value="update(`${edge.key}Offset`, $event ?? 0)"
      />
    </div>
    <Message v-if="data.startSun || data.endSun" severity="secondary" variant="simple" size="small" class="cui-input-hint">
      {{ t('components.automation_nodes.condition_time_sun_hint') }}
    </Message>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.condition_time_days') }}</label>
      <MultiSelect
        :model-value="data.days"
        :options="dayOptions"
        option-label="label"
        option-value="value"
        :placeholder="t('components.automation_nodes.condition_time_days_all')"
        class="w-full"
        @update:model-value="update('days', $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useSunEventOptions } from './useSunEventOptions.js';

import type { ConfigConditionTimeProps, ConfigNodeUpdateEmits } from '../types.js';

const props = defineProps<ConfigConditionTimeProps>();

const emit = defineEmits<ConfigNodeUpdateEmits>();

const { t } = useI18n();

const dayOptions = [
  { label: t('components.automation_nodes.day_monday'), value: 1 },
  { label: t('components.automation_nodes.day_tuesday'), value: 2 },
  { label: t('components.automation_nodes.day_wednesday'), value: 3 },
  { label: t('components.automation_nodes.day_thursday'), value: 4 },
  { label: t('components.automation_nodes.day_friday'), value: 5 },
  { label: t('components.automation_nodes.day_saturday'), value: 6 },
  { label: t('components.automation_nodes.day_sunday'), value: 0 },
];

const boundaryOptions = [{ label: t('components.automation_nodes.condition_time_clock'), value: 'time' }, ...useSunEventOptions()];

const edges = computed(() => [
  { key: 'start', label: t('components.automation_nodes.condition_time_start'), time: props.data.startTime, sun: props.data.startSun, offset: props.data.startOffset },
  { key: 'end', label: t('components.automation_nodes.condition_time_end'), time: props.data.endTime, sun: props.data.endSun, offset: props.data.endOffset },
]);

function timeToDate(time: string): Date {
  const [h, m] = (time || '00:00').split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

function dateToTime(date: Date | null): string {
  if (!date) return '00:00';
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function setTime(key: string, date: Date | null): void {
  emit('update:data', { [`${key}Time`]: dateToTime(date) });
}

function setSun(key: string, value: string): void {
  emit('update:data', { [`${key}Sun`]: value === 'time' ? undefined : value, [`${key}Offset`]: undefined });
}

function update(key: string, value: unknown) {
  emit('update:data', { [key]: value });
}
</script>
