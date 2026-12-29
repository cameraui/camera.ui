<template>
  <div class="trace-row" :class="{ 'trace-row-wide': !label }">
    <span v-if="label" class="text-muted hyphens-auto">{{ label }}</span>
    <div class="flex flex-wrap items-center gap-1 min-w-0 min-h-6 text-color">
      <span v-if="empty" class="text-muted">–</span>
      <slot v-else />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CuiTraceRowProps } from './types.js';

defineProps<CuiTraceRowProps>();
</script>

<style scoped>
.trace-row {
  display: grid;
  grid-template-columns: 7rem minmax(0, 1fr);
  gap: 0.75rem;
  align-items: baseline;
  padding: 0.4375rem 0;
  border-bottom: 1px solid var(--border-color);
  font-size: 0.8125rem;
  line-height: 1.25rem;
}

.trace-row-wide {
  grid-template-columns: minmax(0, 1fr);
}

.trace-row:last-child {
  border-bottom: none;
}
</style>
