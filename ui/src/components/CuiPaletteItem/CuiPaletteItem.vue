<template>
  <div class="cui-palette-item" :style="{ '--cui-palette-color': color ?? 'var(--p-primary-color)' }">
    <div class="cui-palette-icon flex items-center justify-center w-8 h-8 rounded-lg shrink-0">
      <component :is="icon" class="w-4.5 h-4.5" />
    </div>
    <div class="flex flex-col flex-1 min-w-0">
      <span class="text-[13px] font-medium truncate text-color leading-tight">{{ label }}</span>
      <span v-if="hint" class="text-[11px] text-muted truncate mt-0.5 leading-tight">{{ hint }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CuiPaletteItemProps } from './types.js';

defineProps<CuiPaletteItemProps>();
</script>

<style scoped>
.cui-palette-item {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.625rem 0.75rem;
  border-radius: 12px;
  border: 1px solid var(--border-color);
  background: var(--card-background);
  transition: border-color 0.15s ease;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.cui-palette-item:hover {
  border-color: var(--cui-palette-color);
}

.cui-palette-icon {
  color: var(--cui-palette-color);
  background-color: color-mix(in srgb, var(--cui-palette-color) 15%, transparent);
}
</style>
