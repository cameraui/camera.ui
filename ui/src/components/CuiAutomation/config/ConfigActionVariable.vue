<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automations.step.variable_name') }}</label>
      <InputText :model-value="data.variableName" placeholder="myVariable" @update:model-value="update('variableName', $event)" />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ readHint }}</Message>
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automation_actions.variable.scope') }}</label>
      <Select :model-value="scope" :options="scopes" option-label="label" option-value="value" class="w-full" @update:model-value="setScope" />
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automation_actions.variable.operator') }}</label>
      <Select
        :model-value="data.operator ?? '='"
        :options="operators"
        option-label="label"
        option-value="value"
        class="w-full"
        @update:model-value="update('operator', $event)"
      />
    </div>

    <div v-if="data.operator !== 'clear'" class="flex flex-col field-gap">
      <label class="cui-label">{{ t('common.field.value') }}</label>
      <VariableInput
        :model-value="data.value"
        :node-id="nodeId"
        :placeholder="t('automation_actions.variable.value_placeholder')"
        @update:model-value="update('value', $event)"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('automation_actions.variable.value_hint') }}</Message>
    </div>

    <div v-if="scope !== 'run' && data.operator !== 'clear'" class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automation_actions.variable.forget_after') }}</label>
      <DurationInput :model-value="data.ttlMs" :placeholder="t('automation_actions.variable.forget_after_placeholder')" @update:model-value="update('ttlMs', $event)" />
    </div>
  </div>
</template>

<script setup lang="ts">
import DurationInput from './DurationInput.vue';
import { VARIABLE_PREFIX } from './flowSchema.js';
import VariableInput from './VariableInput.vue';

import type { ConfigActionVariableProps, ConfigNodeUpdateEmits } from '../types.js';

const props = defineProps<ConfigActionVariableProps>();

const emit = defineEmits<ConfigNodeUpdateEmits>();

const { t } = useI18n();

const operators = [
  { label: t('automation_actions.variable.set'), value: '=' },
  { label: t('automation_actions.variable.add'), value: '+=' },
  { label: t('automation_actions.variable.subtract'), value: '-=' },
  { label: t('automation_actions.variable.clear'), value: 'clear' },
];

const scopes = [
  { label: t('automation_actions.variable.scope_run'), value: 'run' },
  { label: t('automation_actions.variable.scope_automation'), value: 'automation' },
  { label: t('automation_actions.variable.scope_global'), value: 'global' },
];

const scope = computed(() => props.data.scope ?? 'run');

const readHint = computed(() => t('automation_actions.variable.read_hint', { template: `{{${VARIABLE_PREFIX[scope.value]}${props.data.variableName || 'name'}}}` }));

function setScope(value: 'run' | 'automation' | 'global') {
  emit('update:data', { scope: value, ttlMs: undefined });
}

function update(key: string, value: unknown) {
  emit('update:data', { [key]: value });
}
</script>
