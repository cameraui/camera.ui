<template>
  <div class="flex gap-2">
    <CuiNumberStepper :model-value="amount" :min="0" :max="9999" :placeholder fluid class="flex-1 min-w-0" :disabled @update:model-value="setAmount" />
    <Select :model-value="unit" :options="unitOptions" option-label="label" option-value="value" class="w-36 shrink-0" :disabled @update:model-value="setUnit" />
  </div>
</template>

<script setup lang="ts">
import type { DurationInputEmits, DurationInputProps, DurationUnit } from '../types.js';

const UNIT_MS: Record<DurationUnit, number> = { seconds: 1000, minutes: 60_000, hours: 3_600_000 };

const props = defineProps<DurationInputProps>();

const emit = defineEmits<DurationInputEmits>();

const { t } = useI18n();

const unit = ref(unitOf(props.modelValue));

const amount = computed(() => (props.modelValue ? props.modelValue / UNIT_MS[unit.value] : null));

const unitOptions = computed(() => (['seconds', 'minutes', 'hours'] as const).map((value) => ({ value, label: t(`components.automation_nodes.unit_${value}`) })));

function unitOf(ms: number | undefined): DurationUnit {
  if (!ms) return props.defaultUnit ?? 'minutes';
  if (ms % UNIT_MS.hours === 0) return 'hours';
  if (ms % UNIT_MS.minutes === 0) return 'minutes';
  return 'seconds';
}

function setAmount(value: number | null | undefined) {
  const ms = value ? Math.round(value * UNIT_MS[unit.value]) : undefined;
  emit('update:modelValue', ms && props.max ? Math.min(ms, props.max) : ms);
}

function setUnit(value: DurationUnit) {
  const current = amount.value;
  unit.value = value;
  if (current) setAmount(current);
}

watch(
  () => props.modelValue,
  (ms) => {
    if (ms && !Number.isInteger(ms / UNIT_MS[unit.value])) unit.value = unitOf(ms);
  },
);
</script>
