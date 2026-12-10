<template>
  <div class="cui-entry-facts">
    <div v-for="fact in facts" :key="fact.label" class="cui-entry-fact">
      <span class="text-muted-color whitespace-nowrap shrink-0">{{ fact.label }}</span>
      <span class="font-medium text-color truncate text-right min-w-0">{{ fact.value }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CuiEntryFactsProps } from './types.js';

defineProps<CuiEntryFactsProps>();
</script>

<style scoped>
.cui-entry-facts {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 0.5rem 1rem;
  font-size: 0.8125rem;
  background: var(--p-card-background);
}

.cui-entry-fact {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-height: 1.75rem;
}
</style>
