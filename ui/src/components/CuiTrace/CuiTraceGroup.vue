<template>
  <section class="not-first:mt-5">
    <h3 class="mb-1 text-[11px] font-semibold tracking-wide uppercase text-muted">{{ label }}</h3>
    <slot />
  </section>
</template>

<script setup lang="ts">
import type { CuiTraceLabelProps } from './types.js';

defineProps<CuiTraceLabelProps>();
</script>
