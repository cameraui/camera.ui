<template>
  <div class="flex flex-col items-center justify-center gap-2 px-4 text-center">
    <span class="cui-media-notice__icon flex">
      <slot name="icon" />
    </span>
    <template v-if="!compact">
      <p v-if="title" class="max-w-xs text-sm font-medium text-white/90">{{ title }}</p>
      <p v-if="hint" class="max-w-xs text-xs text-white/60">{{ hint }}</p>
      <slot />
    </template>
  </div>
</template>

<script setup lang="ts">
import type { CuiMediaNoticeProps } from './types.js';

defineProps<CuiMediaNoticeProps>();
</script>

<style scoped>
.cui-media-notice__icon :slotted(svg) {
  width: 50px;
  height: 50px;
  color: rgb(255 255 255 / 0.8);
}
</style>
