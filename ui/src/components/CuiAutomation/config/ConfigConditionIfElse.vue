<template>
  <div class="flex flex-col gap-4">
    <div v-if="sourceLabel" class="cui-banner cui-banner-info">
      <i-mdi:information-outline class="w-5 h-5 shrink-0" />
      <span>{{ t('automations.step.connected_to', { source: sourceLabel }) }}</span>
    </div>
    <div v-else class="cui-banner cui-banner-warn">
      <i-mdi:alert-outline class="w-5 h-5 shrink-0" />
      <span>{{ t('automations.step.not_connected') }}</span>
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automations.step.variable') }}</label>
      <VariableInput
        :model-value="data.leftOperand"
        :node-id="nodeId"
        :placeholder="t('automations.step.variable_placeholder')"
        @update:model-value="update('leftOperand', $event)"
      />
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automation_conditions.if_else.operator') }}</label>
      <Select
        :model-value="data.operator"
        :options="operators"
        option-label="label"
        option-value="value"
        class="w-full"
        @update:model-value="update('operator', $event)"
      />
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('common.field.value') }}</label>
      <VariableInput
        :model-value="data.rightOperand"
        :node-id="nodeId"
        :placeholder="t('automations.step.value_placeholder')"
        @update:model-value="update('rightOperand', $event)"
      />
      <div v-if="suggestedValues.length" class="flex flex-col gap-2 mt-1">
        <span class="text-muted text-xs">{{ t('automations.step.suggested_values') }}</span>
        <div class="flex flex-wrap gap-2">
          <Button
            v-for="option in suggestedValues"
            :key="option.value"
            severity="secondary"
            outlined
            size="small"
            :label="option.label"
            @click="update('rightOperand', option.value)"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useAllSensors } from '@camera.ui/browser';

import { getNodeDefinition } from '../nodeDefinitions.js';
import { findFlowVariable, flowValueOptions, sensorSpecsLookup } from './flowSchema.js';
import VariableInput from './VariableInput.vue';

import type { AutomationFlow, ConfigConditionIfElseProps, ConfigNodeUpdateEmits } from '../types.js';

const props = defineProps<ConfigConditionIfElseProps>();

const emit = defineEmits<ConfigNodeUpdateEmits>();

const { t } = useI18n();

const store = useAutomationsStore();
const { sensors } = useAllSensors({ sensorIds: [] });
const sensorSpecs = sensorSpecsLookup(sensors);

const operators = [
  { label: `== (${t('automation_conditions.if_else.operator_equals')})`, value: '==' },
  { label: `!= (${t('automation_conditions.if_else.operator_not_equals')})`, value: '!=' },
  { label: `> (${t('automation_conditions.if_else.operator_greater')})`, value: '>' },
  { label: `< (${t('automation_conditions.if_else.operator_less')})`, value: '<' },
  { label: `>= (${t('automation_conditions.if_else.operator_greater_equal')})`, value: '>=' },
  { label: `<= (${t('automation_conditions.if_else.operator_less_equal')})`, value: '<=' },
  { label: t('automation_conditions.if_else.operator_contains'), value: 'contains' },
  { label: t('automation_conditions.if_else.operator_startsWith'), value: 'startsWith' },
  { label: t('automation_conditions.if_else.operator_endsWith'), value: 'endsWith' },
];

const sourceNode = computed(() => store.getDraftSourceNode(props.nodeId));

const sourceLabel = computed(() => {
  if (!sourceNode.value?.type) return '';
  const def = getNodeDefinition(sourceNode.value.type);
  return def ? t(def.labelKey) : sourceNode.value.type;
});

const suggestedValues = computed(() => {
  const variable = findFlowVariable(store.draft as AutomationFlow | null, props.nodeId, props.data.leftOperand, sensorSpecs);
  return flowValueOptions(variable, t).filter((option) => option.value !== props.data.rightOperand);
});

function update(key: string, value: unknown) {
  emit('update:data', { [key]: value });
}
</script>
