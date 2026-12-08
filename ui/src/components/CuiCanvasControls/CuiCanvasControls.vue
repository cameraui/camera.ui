<template>
  <div class="cui-canvas-controls flex flex-col overflow-hidden">
    <button
      v-for="item in items"
      :key="item.label"
      v-tooltip="{ value: item.label }"
      type="button"
      class="cui-canvas-control"
      :class="{ 'cui-canvas-control--active': item.active }"
      :disabled="item.disabled"
      :aria-label="item.label"
      @pointerdown.stop
      @click.stop="item.onClick()"
    >
      <component :is="item.icon" class="w-4 h-4" />
    </button>
  </div>
</template>

<script setup lang="ts">
import type { CuiCanvasControlsProps } from './types.js';

defineProps<CuiCanvasControlsProps>();
</script>

<style scoped>
.cui-canvas-controls {
  background: var(--card-background);
  border: 1px solid var(--border-color);
  border-radius: 8px;
}

.cui-canvas-control {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  color: var(--text-color);
  cursor: pointer;
}

.cui-canvas-control + .cui-canvas-control {
  border-top: 1px solid var(--border-color);
}

.cui-canvas-control:hover:not(:disabled) {
  background: var(--content-background);
}

.cui-canvas-control:disabled {
  color: var(--text-muted-color);
  opacity: 0.5;
  cursor: default;
}

.cui-canvas-control--active {
  color: var(--p-primary-color);
}
</style>
