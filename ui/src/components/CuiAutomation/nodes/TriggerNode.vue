<template>
  <BaseNode
    :icon="definition!.icon"
    :label="label"
    :subtitle="subtitle"
    :color="definition?.color ?? '#22c55e'"
    :selected="selected"
    :warning="nodeWarning"
    :run-status="runStatus"
    :show-input="false"
    :show-output="true"
  />
</template>

<script setup lang="ts">
import { useNodeIssues } from '../config/flowValidation.js';
import { getNodeDefinition } from '../nodeDefinitions.js';
import BaseNode from './BaseNode.vue';
import { useNodeRunStatus } from './useNodeRunStatus.js';
import { useNodeSummary } from './useNodeSummary.js';

import type { NodeProps } from '@vue-flow/core';
import type { AutomationNodeData } from '../types.js';

const props = defineProps<NodeProps<AutomationNodeData>>();

const { t } = useI18n();

const nodeWarning = useNodeIssues(() => props.id);
const runStatus = useNodeRunStatus(() => props.id);

const definition = computed(() => getNodeDefinition(props.type));
const label = computed(() => (definition.value ? t(definition.value.labelKey) : props.type));
const subtitle = useNodeSummary(() => props.data, props.type);
</script>
