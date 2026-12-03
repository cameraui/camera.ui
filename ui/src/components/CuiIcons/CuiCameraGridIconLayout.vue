<template>
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 970 550" role="img" aria-hidden="true" :fill="color" fill-rule="evenodd">
    <path :d="path" />
  </svg>
</template>

<script setup lang="ts">
import { DEFAULT_LAYOUTS, VIEW_GRID_INFO } from '@/components/CuiCameraViewDnD/types.js';

import type { CuiIconProps } from './types.js';

const FRAME = 'M9 1a8 8 0 0 0-8 8v532a8 8 0 0 0 8 8h952a8 8 0 0 0 8-8V9a8 8 0 0 0-8-8H9Z';
const GAP = 8;

const props = withDefaults(defineProps<CuiIconProps & { size: number }>(), {
  color: 'currentColor',
});

const { color, size } = toRefs(props);

const path = computed(() => {
  const { cols, rows } = VIEW_GRID_INFO[size.value];
  const unitX = (952 + GAP) / cols;
  const unitY = (532 + GAP) / rows;
  let d = FRAME;
  for (const { x, y, w, h } of DEFAULT_LAYOUTS[size.value] ?? []) {
    const width = w * unitX - GAP;
    const height = h * unitY - GAP;
    d += `M${9 + x * unitX} ${9 + y * unitY}h${width}v${height}h${-width}Z`;
  }
  return d;
});
</script>
