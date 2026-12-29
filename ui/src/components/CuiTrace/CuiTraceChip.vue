<template>
  <span class="trace-chip" :class="muted ? 'text-muted' : 'text-color'">
    <span v-if="color" class="w-2 h-2 mt-1.5 rounded-full shrink-0" :style="{ background: color }" />
    <span class="min-w-0 self-baseline"><slot /></span>
  </span>
</template>

<script setup lang="ts">
import type { CuiTraceChipProps } from './types.js';

defineProps<CuiTraceChipProps>();
</script>

<style scoped>
.trace-chip {
  display: inline-flex;
  align-items: flex-start;
  gap: 0.375rem;
  max-width: 100%;
  padding: 0.0625rem 0.5rem;
  border: 1px solid var(--border-color);
  border-radius: 0.5rem;
  font-size: 0.75rem;
}
</style>
