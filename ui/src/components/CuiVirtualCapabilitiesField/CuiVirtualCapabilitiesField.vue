<template>
  <div v-if="options.length" class="flex flex-col field-gap">
    <label for="virtualCapabilities" class="cui-label">{{ $t('sensors.virtual.capabilities') }}</label>
    <MultiSelect
      id="virtualCapabilities"
      v-model="capabilities"
      :options="options"
      option-label="label"
      option-value="value"
      :placeholder="$t('sensors.virtual.capabilities_none')"
      class="w-full"
    />
    <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">
      {{ $t('sensors.virtual.capabilities_hint') }}
    </Message>
  </div>
</template>

<script setup lang="ts">
import { VIRTUAL_SENSOR_CAPABILITIES } from '@shared/types';

import type { CuiVirtualCapabilitiesFieldProps } from './types.js';

const props = defineProps<CuiVirtualCapabilitiesFieldProps>();
const capabilities = defineModel<string[]>({ required: true });

const { t } = useI18n();

const options = computed(() =>
  (VIRTUAL_SENSOR_CAPABILITIES[props.type]?.offered ?? []).map((capability) => ({
    label: t(`sensor_types.capability.${capability}`),
    value: capability,
  })),
);
</script>
