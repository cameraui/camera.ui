<template>
  <div
    class="automation-node relative card-background rounded-lg border-2 shadow-lg min-w-[180px] max-w-[220px] select-none"
    :class="[{ 'ring-2 ring-primary': selected }, runStatus && RUN_STATUS_CLASS[runStatus]]"
    :style="{ borderColor: color }"
  >
    <div v-if="warning" v-tooltip.top="warning" class="absolute -top-2 -right-2 z-10 flex items-center justify-center w-5 h-5 rounded-full bg-amber-500 text-white">
      <i-mdi:exclamation-thick class="w-3.5 h-3.5" />
    </div>
    <div class="flex items-center gap-2 px-3 py-2.5">
      <div class="flex items-center justify-center w-8 h-8 rounded-lg shrink-0" :style="{ backgroundColor: `${color}20`, color }">
        <component :is="icon" class="w-4.5 h-4.5" />
      </div>
      <div class="flex-1 min-w-0">
        <div class="text-xs font-semibold truncate text-color">{{ label }}</div>
        <div v-if="subtitle" class="text-[10px] text-muted truncate mt-0.5">{{ subtitle }}</div>
      </div>
    </div>

    <Handle v-if="showInput" type="target" :position="Position.Top" :connectable="maxInputs" class="!w-5 !h-5 !border-2" :style="handleStyle" />

    <slot name="handles">
      <Handle v-if="showOutput" type="source" :position="Position.Bottom" class="!w-5 !h-5 !border-2" :style="handleStyle" />
    </slot>
  </div>
</template>

<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core';

import { BASE_NODE_DEFAULTS } from './types.js';

import type { BaseNodeProps, NodeRunStatus } from './types.js';

const RUN_STATUS_CLASS: Record<NodeRunStatus, string> = {
  completed: 'ring-4 ring-green-500/70',
  error: 'ring-4 ring-red-500/70',
  running: 'ring-4 ring-amber-500/70 animate-pulse',
  stopped: 'ring-4 ring-surface-400/70',
  skipped: 'opacity-40',
  idle: 'opacity-40',
};

withDefaults(defineProps<BaseNodeProps>(), BASE_NODE_DEFAULTS);

const handleStyle = {
  backgroundColor: 'var(--text-muted-color)',
  borderColor: 'var(--card-background)',
};
</script>

<style scoped>
.automation-node {
  transition:
    box-shadow 0.15s ease,
    border-color 0.15s ease;
}

.automation-node:hover {
  box-shadow:
    0 4px 12px rgba(0, 0, 0, 0.15),
    0 0 0 1px var(--border-color);
}
</style>
