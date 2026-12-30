<template>
  <Card class="cui-card group cursor-pointer select-none" @click="$emit('click', $event)">
    <template #content>
      <div class="flex items-center gap-3">
        <CuiSelectMark v-if="selectionMode" :selected />

        <div class="flex items-center justify-center w-10 h-10 rounded-lg shrink-0" :style="{ backgroundColor: `${triggerColor}20`, color: triggerColor }">
          <component :is="triggerIcon" class="w-5 h-5" />
        </div>

        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="font-medium text-sm truncate text-color">{{ flow.name }}</span>
            <i-mdi:lock-outline v-if="locked" v-tooltip="locked" class="w-4 h-4 shrink-0 text-muted" />
            <i-mdi:alert-circle v-if="flow.requiresUpdate" v-tooltip="t('automations.page.requires_update')" class="w-4 h-4 shrink-0 text-orange-500" />
          </div>
          <div class="text-xs mt-0.5" :class="lastRunFailed ? 'text-red-500' : 'text-muted'">
            <span v-tooltip.bottom="lastRunTooltip" class="block truncate">
              {{ flow.lastRun ? t('automations.run.last_run', { time: formatDateTime(flow.lastRun.timestamp) }) : t('common.time.never') }}
            </span>
          </div>
        </div>

        <template v-if="!selectionMode">
          <span v-if="can('automations:read')" class="cui-entry-tools -my-2">
            <CuiEntryMore @click="$emit('more', $event)" />
          </span>
          <ToggleSwitch
            v-if="can('automations:write') && !flow.lockedBy"
            :model-value="flow.enabled"
            class="shrink-0"
            @click.stop
            @update:model-value="$emit('toggle', $event)"
          />
        </template>
      </div>
    </template>
  </Card>
</template>

<script setup lang="ts">
import { lockReason } from '@/common/automationLock.js';
import { formatDateTime } from '@/common/format.js';
import { getNodeDefinition } from './nodeDefinitions.js';
import { CATEGORY_COLORS } from './types.js';

import type { CuiAutomationFlowCardEmits, CuiAutomationFlowCardProps } from './types.js';

const props = defineProps<CuiAutomationFlowCardProps>();

defineEmits<CuiAutomationFlowCardEmits>();

const { t } = useI18n();

const triggerNode = computed(() => {
  return props.flow.nodes.find((n) => n.type?.startsWith('trigger-'));
});

const triggerDef = computed(() => {
  if (!triggerNode.value?.type) return undefined;
  return getNodeDefinition(triggerNode.value.type);
});

const triggerIcon = computed(() => triggerDef.value?.icon);
const triggerColor = computed(() => triggerDef.value?.color ?? CATEGORY_COLORS.trigger);

const locked = computed(() => props.flow.lockedBy && lockReason(props.flow.lockedBy));

const lastRunFailed = computed(() => props.flow.lastRun?.status === 'error');

const lastRunTooltip = computed(() => {
  if (!props.flow.lastRun) return undefined;
  const time = formatDateTime(props.flow.lastRun.timestamp);
  return { value: lastRunFailed.value && props.flow.lastRun.error ? `${time}\n${props.flow.lastRun.error}` : time };
});
</script>
