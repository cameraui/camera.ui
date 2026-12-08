<template>
  <Button
    v-if="inBar"
    v-tooltip.top="tooltipProps"
    v-bind="buttonProps"
    :text="!tonal"
    rounded
    :label
    class="cui-fab-bar-button"
    :class="{ 'text-color': buttonProps?.severity === 'secondary' && !tonal, 'cui-fab-tonal': tonal }"
    @click="$emit('click', $event)"
  >
    <template v-if="icon" #icon>
      <component :is="icon" v-bind="iconProps" />
    </template>
  </Button>
  <div v-else class="transition-all duration-300 ease-in-out cui-icon-3xl hover:scale-110" v-tooltip.left="tooltipProps">
    <Button v-bind="buttonProps" rounded @click="$emit('click', $event)" :label="label" class="shadow-lg" :class="{ 'cui-fab-subtle': subtle, 'cui-fab-tonal': tonal }">
      <template v-if="icon" #icon>
        <component :is="icon" v-bind="iconProps" />
      </template>
    </Button>
  </div>
</template>

<script setup lang="ts">
import { FAB_BAR_KEY } from './types.js';

import type { CuiFloatingButtonEmits, CuiFloatingButtonProps } from './types.js';

defineProps<CuiFloatingButtonProps>();

defineEmits<CuiFloatingButtonEmits>();

const inBar = inject(FAB_BAR_KEY, ref(false));
</script>

<style scoped>
.cui-fab-subtle:not(:hover, :active, :focus-visible) {
  opacity: 0.6;
}

.cui-fab-tonal {
  --cui-fab-tonal: color-mix(in srgb, var(--p-primary-color) 16%, var(--p-button-secondary-background));
  background: var(--cui-fab-tonal);
  border-color: var(--cui-fab-tonal);
  color: var(--p-primary-color);
}

.cui-fab-tonal:not(:disabled):hover,
.cui-fab-tonal:not(:disabled):active {
  --cui-fab-tonal: color-mix(in srgb, var(--p-primary-color) 26%, var(--p-button-secondary-background));
  color: var(--p-primary-color);
}

.cui-fab-bar-button {
  width: 2.5rem;
  height: 2.5rem;
  flex-shrink: 0;
}
</style>
