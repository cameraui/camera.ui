<template>
  <RouterLink v-if="to" :to="to" class="cui-row-link inline-flex max-w-full" @click.stop>
    <Chip :label="label" class="text-xs font-normal whitespace-nowrap" />
  </RouterLink>
  <Chip v-else :label="label" class="text-xs font-normal whitespace-nowrap" />
</template>

<script setup lang="ts">
import type { CuiLinkChipProps } from './types.js';

defineProps<CuiLinkChipProps>();
</script>
