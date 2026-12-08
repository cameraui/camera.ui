<template>
  <div class="cui-swipe">
    <div class="cui-swipe__under" aria-hidden="true">
      <span class="cui-swipe__right">
        <i-mdi:check class="w-5 h-5" />
        {{ rightLabel }}
      </span>
      <span class="cui-swipe__left">
        {{ leftLabel }}
        <i-mdi:delete-outline class="w-5 h-5" />
      </span>
    </div>
    <div class="cui-swipe__row">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CuiSwipeRowProps } from './types.js';

defineProps<CuiSwipeRowProps>();
</script>

<style scoped>
.cui-swipe {
  position: relative;
  overflow: hidden;
  touch-action: pan-y;
}

.cui-swipe__row {
  position: relative;
  transform: translate3d(var(--swipe-x, 0px), 0, 0);
  transition: transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.cui-swipe[data-swipe] > .cui-swipe__row {
  background: var(--cui-swipe-background, var(--ground-background));
}

.cui-swipe.cui-swipe-dragging > .cui-swipe__row {
  transition: none;
}

.cui-swipe__under {
  position: absolute;
  inset: 0;
  display: none;
  align-items: center;
  overflow: hidden;
  padding: 0 1.25rem;
  color: white;
  font-size: 0.875rem;
  font-weight: 500;
  transition:
    left 220ms cubic-bezier(0.2, 0.8, 0.2, 1),
    right 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.cui-swipe.cui-swipe-dragging > .cui-swipe__under {
  transition: none;
}

.cui-swipe__under > span {
  display: none;
  align-items: center;
  gap: 0.5rem;
}

.cui-swipe[data-swipe='right'] > .cui-swipe__under {
  display: flex;
  right: max(0px, calc(100% - var(--swipe-x, 0px) - 1rem));
  background: var(--p-primary-color);
}

.cui-swipe[data-swipe='left'] > .cui-swipe__under {
  display: flex;
  left: max(0px, calc(100% + var(--swipe-x, 0px) - 1rem));
  justify-content: flex-end;
  background: var(--p-red-500);
}

.cui-swipe[data-swipe='right'] .cui-swipe__right,
.cui-swipe[data-swipe='left'] .cui-swipe__left {
  display: flex;
}
</style>
