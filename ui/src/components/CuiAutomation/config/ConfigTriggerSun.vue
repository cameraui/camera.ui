<template>
  <div class="flex flex-col gap-4">
    <Message v-if="noLocation" severity="warn" size="small">
      {{ t('automation_triggers.sun.no_location') }}
      <RouterLink :to="{ name: 'SettingsSystem' }" class="underline">{{ t('automation_triggers.sun.set_location') }}</RouterLink>
    </Message>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automation_triggers.sun.event') }}</label>
      <Select
        :model-value="data.event"
        :options="sunEventOptions"
        option-label="label"
        option-value="value"
        class="w-full"
        @update:model-value="update('event', $event)"
      />
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automation_triggers.sun.offset') }}</label>
      <CuiNumberStepper
        :model-value="data.offsetMinutes"
        :min="-720"
        :max="720"
        :suffix="` ${t('common.duration.unit_minutes_short')}`"
        fluid
        @update:model-value="update('offsetMinutes', $event ?? 0)"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('automation_triggers.sun.offset_hint') }}</Message>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ServerQuery } from '@/api/routes/server.js';

import { useSunEventOptions } from './useSunEventOptions.js';

import type { ConfigNodeUpdateEmits, ConfigTriggerSunProps } from '../types.js';

defineProps<ConfigTriggerSunProps>();

const emit = defineEmits<ConfigNodeUpdateEmits>();

const { t } = useI18n();
const sunEventOptions = useSunEventOptions();

const { data: location, isFetched } = new ServerQuery().getServerLocationQuery();
const noLocation = computed(() => isFetched.value && !location.value);

function update(key: string, value: unknown) {
  emit('update:data', { [key]: value });
}
</script>
