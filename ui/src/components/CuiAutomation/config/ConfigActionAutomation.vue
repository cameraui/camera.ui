<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.automation_mode') }}</label>
      <Select :model-value="data.mode" :options="modes" option-label="label" option-value="value" class="w-full" @update:model-value="update('mode', $event)" />
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.automation_target') }}</label>
      <Select
        :model-value="data.automationId"
        :options="targetOptions"
        option-label="label"
        option-value="value"
        option-disabled="disabled"
        :placeholder="t('components.automation_nodes.automation_target_placeholder')"
        :loading="isLoading"
        filter
        class="w-full"
        @update:model-value="update('automationId', $event)"
      />
      <Message v-if="data.mode === 'run'" severity="secondary" variant="simple" size="small" class="cui-input-hint">
        {{ t('components.automation_nodes.automation_target_hint') }}
      </Message>
    </div>

    <template v-if="data.mode === 'run'">
      <CuiToggleRow :label="t('components.automation_nodes.automation_wait')" :hint="t('components.automation_nodes.automation_wait_hint')">
        <ToggleSwitch :model-value="data.wait" @update:model-value="update('wait', $event)" />
      </CuiToggleRow>

      <div v-for="(entry, index) in data.inputs" :key="index" class="flex flex-col gap-2">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted">{{ t('components.automation_nodes.automation_input') }} #{{ index + 1 }}</span>
          <Button severity="danger" text rounded class="cui-icon-sm" @click="removeInput(index)">
            <template #icon><i-mdi:close width="100%" height="100%" /></template>
          </Button>
        </div>
        <div class="flex flex-col field-gap">
          <label class="cui-label">{{ t('components.automation_nodes.automation_input_key') }}</label>
          <InputText :model-value="entry.key" placeholder="name" @update:model-value="updateInput(index, 'key', String($event ?? ''))" />
        </div>
        <div class="flex flex-col field-gap">
          <label class="cui-label">{{ t('components.automation_nodes.condition_value') }}</label>
          <VariableInput :model-value="entry.value" :node-id="nodeId" placeholder="{{event.cameraName}}" @update:model-value="updateInput(index, 'value', $event)" />
        </div>
        <Divider v-if="index < data.inputs.length - 1" />
      </div>

      <Button severity="secondary" outlined class="cui-button-small" :label="t('components.automation_nodes.automation_input_add')" @click="addInput" />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('components.automation_nodes.automation_input_hint') }}</Message>
    </template>
  </div>
</template>

<script setup lang="ts">
import { AutomationsQuery } from '@/api/routes/automations.js';

import VariableInput from './VariableInput.vue';

import type { ConfigActionAutomationProps, ConfigNodeUpdateEmits } from '../types.js';

const props = defineProps<ConfigActionAutomationProps>();

const emit = defineEmits<ConfigNodeUpdateEmits>();

const { t } = useI18n();
const store = useAutomationsStore();
const { data: automations, isLoading } = new AutomationsQuery().getAutomationsQuery();

const modes = [
  { label: t('components.automation_nodes.automation_mode_run'), value: 'run' },
  { label: t('components.automation_nodes.automation_mode_enable'), value: 'enable' },
  { label: t('components.automation_nodes.automation_mode_disable'), value: 'disable' },
];

const targetOptions = computed(() =>
  (automations.value ?? [])
    .filter((flow) => flow._id !== store.activeFlowId)
    .map((flow) => ({
      label: flow.name,
      value: flow._id,
      disabled: props.data.mode === 'run' && !flow.nodes.some((node) => node.type === 'trigger-manual'),
    })),
);

function addInput() {
  emit('update:data', { inputs: [...props.data.inputs, { key: '', value: '' }] });
}

function removeInput(index: number) {
  emit('update:data', { inputs: props.data.inputs.filter((_, i) => i !== index) });
}

function updateInput(index: number, key: 'key' | 'value', value: string) {
  emit('update:data', { inputs: props.data.inputs.map((entry, i) => (i === index ? { ...entry, [key]: value } : entry)) });
}

function update(key: string, value: unknown) {
  emit('update:data', { [key]: value });
}
</script>
