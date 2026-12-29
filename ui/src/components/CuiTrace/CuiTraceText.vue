<template>
  <details v-if="text" class="trace-text">
    <summary>
      {{ label }}
      <i-tabler:chevron-down class="trace-text-arrow w-4 h-4 shrink-0" />
    </summary>
    <pre>{{ text }}</pre>
  </details>
  <CuiTraceRow v-else :label empty />
</template>

<script setup lang="ts">
import type { CuiTraceTextProps } from './types.js';

defineProps<CuiTraceTextProps>();
</script>

<style scoped>
.trace-text {
  border-bottom: 1px solid var(--border-color);
  font-size: 0.8125rem;
  line-height: 1.25rem;
}

.trace-text:last-child {
  border-bottom: none;
}

summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.4375rem 0;
  color: var(--text-secondary-color);
  cursor: pointer;
  list-style: none;
}

summary::-webkit-details-marker {
  display: none;
}

summary:hover {
  color: var(--text-color);
}

.trace-text-arrow {
  transition: transform 0.15s ease;
}

.trace-text[open] .trace-text-arrow {
  transform: rotate(180deg);
}

pre {
  max-height: 320px;
  margin-bottom: 0.625rem;
  padding: 0.5rem 0.75rem;
  overflow: auto;
  border-radius: 0.5rem;
  background: var(--ground-background);
  font-size: 11px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
