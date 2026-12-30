<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automation_triggers.system.category') }}</label>
      <Select :model-value="data.category" :options="categories" option-label="label" option-value="value" class="w-full" @update:model-value="onCategoryChange" />
    </div>

    <div v-if="data.category === 'plugin'" class="flex flex-col field-gap">
      <label class="cui-label">{{ t('common.noun.plugin') }}</label>
      <Select
        :model-value="data.targetId"
        :options="pluginOptions"
        option-label="label"
        option-value="value"
        :placeholder="t('automations.step.select_plugin')"
        :loading="pluginsLoading"
        class="w-full"
        @update:model-value="onTargetChange"
      />
    </div>

    <div v-if="data.category === 'camera'" class="flex flex-col field-gap">
      <label class="cui-label">{{ t('common.noun.camera') }}</label>
      <Select
        :model-value="data.targetId"
        :options="cameraOptions"
        option-label="label"
        option-value="value"
        :placeholder="t('automations.step.select_camera')"
        class="w-full"
        @update:model-value="onTargetChange"
      />
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automation_triggers.system.event_type') }}</label>
      <Select
        :model-value="data.eventType"
        :options="eventOptions"
        option-label="label"
        option-value="value"
        :placeholder="t('automation_triggers.system.event_type_placeholder')"
        :disabled="data.category !== 'system' && !data.targetId"
        class="w-full"
        @update:model-value="update('eventType', $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { PluginsQuery } from '@/api/routes/plugins.js';
import { SYSTEM_EVENT_KEYS } from '../types.js';
import { useCameraOptions } from './useCameraOptions.js';

import type { AccessRight } from '@camera.ui/sdk';
import type { ConfigNodeUpdateEmits, ConfigTriggerSystemProps } from '../types.js';

const EVENT_RIGHTS: Record<string, AccessRight> = {
  'plugin:notification': 'system_notifications:read',
  'sensor:added': 'sensors:read',
  'sensor:deleted': 'sensors:read',
};

const pluginsQuery = new PluginsQuery();

const props = defineProps<ConfigTriggerSystemProps>();

const emit = defineEmits<ConfigNodeUpdateEmits>();

const { t } = useI18n();

const { cameraOptions } = useCameraOptions();

const { data: pluginsData, isBusy: pluginsLoading } = pluginsQuery.getPluginsQuery({ page: 1, pageSize: -1 });

const pluginOptions = computed(() => {
  if (!pluginsData.value?.result) return [];
  return pluginsData.value.result.map((p) => ({
    label: p.pluginName,
    value: p.id,
  }));
});

const categories = computed(() => [
  { label: t('common.noun.system'), value: 'system' },
  ...(can('plugins:read') ? [{ label: t('common.noun.plugin'), value: 'plugin' }] : []),
  { label: t('common.noun.camera'), value: 'camera' },
]);

const eventOptions = computed(() =>
  Object.entries(SYSTEM_EVENT_KEYS[props.data.category] ?? {})
    .filter(([value]) => !EVENT_RIGHTS[value] || can(EVENT_RIGHTS[value]))
    .map(([value, key]) => ({ label: t(key), value })),
);

function onCategoryChange(value: unknown) {
  emit('update:data', { category: value, eventType: '', targetId: '' });
}

function onTargetChange(value: unknown) {
  emit('update:data', { targetId: value, eventType: '' });
}

function update(key: string, value: unknown) {
  emit('update:data', { [key]: value });
}
</script>
