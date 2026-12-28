<template>
  <div class="absolute inset-0 z-5 bg-black flex items-center justify-center pointer-events-none">
    <CuiMediaNotice :title="$t('live.player.in_pip')" :compact="compact">
      <template #icon><i-fluent:picture-in-picture-16-regular /></template>
    </CuiMediaNotice>
  </div>
</template>

<script setup lang="ts">
import type { CuiPipCoverProps } from './types.js';

defineProps<CuiPipCoverProps>();
</script>
