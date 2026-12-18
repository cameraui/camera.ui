<template>
  <Button
    v-tooltip.left="{ value: durationTooltip }"
    rounded
    severity="secondary"
    :label="days > 0 ? `${days}d` : undefined"
    class="shadow-md pointer-events-auto !text-xs !font-semibold"
    :class="horizontal ? 'cui-button-small' : 'w-[42px] h-[42px]'"
    @click="durationMenuRef?.toggleMenu($event)"
  >
    <template v-if="days === 0" #icon>
      <i-tabler:infinity width="100%" height="100%" />
    </template>
  </Button>
  <Button
    v-tooltip.left="{ value: $t('components.player.lock_selection') }"
    rounded
    severity="warn"
    :loading="loading"
    class="shadow-md pointer-events-auto"
    :class="horizontal ? 'cui-button-small' : 'w-[42px] h-[42px]'"
    @click="emit('confirm', days * DAY_MS)"
  >
    <template #icon>
      <i-tabler:check width="100%" height="100%" />
    </template>
  </Button>
  <CuiMenu ref="durationMenuRef" :items="durationItems" />
</template>

<script setup lang="ts">
import { useLockLabels } from './useLockLabels.js';
import { DAY_MS, LOCK_DAYS } from './types.js';

import type { MenuItem } from '../CuiMenu/types.js';
import type { CuiTimelineLockEmits, CuiTimelineLockProps } from './types.js';

defineProps<CuiTimelineLockProps>();

const emit = defineEmits<CuiTimelineLockEmits>();

const { t } = useI18n();
const { lockDaysLabel } = useLockLabels();

const durationMenuRef = useTemplateRef('durationMenuRef');
const days = ref(0);

const durationTooltip = computed(() => {
  const label = `${t('components.player.lock_duration')}: ${lockDaysLabel(days.value)}`;
  return days.value > 0 ? `${label}. ${t('components.player.lock_duration_after')}` : label;
});

const durationItems = computed<MenuItem[]>(() =>
  LOCK_DAYS.map((value) => ({
    key: String(value),
    label: lockDaysLabel(value),
    active: value === days.value,
    onClick: () => (days.value = value),
  })),
);
</script>
