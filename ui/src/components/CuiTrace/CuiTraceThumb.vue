<template>
  <button
    v-tooltip.top="{ value: hint }"
    type="button"
    class="shrink-0 rounded-lg overflow-hidden bg-black border-2 transition cursor-pointer"
    :class="active ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100 hover:border-white/40'"
    :style="{ width: `${TRACE_THUMB_WIDTH}px`, aspectRatio: aspect }"
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
import { TRACE_THUMB_WIDTH } from './types.js';

import type { CuiTraceThumbProps } from './types.js';

withDefaults(defineProps<CuiTraceThumbProps>(), { aspect: '16 / 9' });
</script>
