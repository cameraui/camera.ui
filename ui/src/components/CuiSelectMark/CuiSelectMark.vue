<template>
  <span
    role="checkbox"
    :aria-checked="partial ? 'mixed' : selected"
    class="w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors shrink-0"
    :class="selected || partial ? 'bg-primary border-primary' : overlay ? 'bg-black/40 border-white/80' : 'border-surface-400 dark:border-surface-500'"
  >
    <i-mdi:check v-if="selected" class="w-4 h-4 text-white" />
    <i-mdi:minus v-else-if="partial" class="w-4 h-4 text-white" />
  </span>
</template>

<script setup lang="ts">
import type { CuiSelectMarkProps } from './types.js';

defineProps<CuiSelectMarkProps>();
</script>
