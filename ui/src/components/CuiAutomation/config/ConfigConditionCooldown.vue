<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.cooldown_period') }}</label>
      <DurationInput :model-value="data.periodMs" @update:model-value="update('periodMs', $event)" />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('components.automation_nodes.cooldown_period_hint') }}</Message>
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.cooldown_key') }}</label>
      <VariableInput :model-value="data.key ?? ''" :node-id="nodeId" placeholder="{{event.cameraId}}" @update:model-value="update('key', $event)" />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('components.automation_nodes.cooldown_key_hint') }}</Message>
    </div>
  </div>
</template>

<script setup lang="ts">
import DurationInput from './DurationInput.vue';
import VariableInput from './VariableInput.vue';

import type { ConfigConditionCooldownProps, ConfigNodeUpdateEmits } from '../types.js';

defineProps<ConfigConditionCooldownProps>();

const emit = defineEmits<ConfigNodeUpdateEmits>();

const { t } = useI18n();

function update(key: string, value: unknown) {
  emit('update:data', { [key]: value });
}
</script>
