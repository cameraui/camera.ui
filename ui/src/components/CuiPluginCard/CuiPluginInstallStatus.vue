<template>
  <ProgressSpinner v-if="install.status === 'running'" class="w-4! h-4! m-0 shrink-0" stroke-width="6" />
  <Badge v-else class="min-w-3 w-3 h-3 shrink-0" :style="{ background: install.status === 'failed' ? 'red' : 'gray' }" />
</template>

<script setup lang="ts">
import type { CuiPluginInstallProps } from './types.js';

defineProps<CuiPluginInstallProps>();
</script>
