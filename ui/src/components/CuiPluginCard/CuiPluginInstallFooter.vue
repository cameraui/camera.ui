<template>
  <div class="flex items-center gap-2 h-8">
    <Tag v-if="version" severity="secondary" :value="`v${version}`" class="text-xs" rounded />
    <CuiPluginInstallLabel :install class="ml-auto" />
    <CuiPluginInstallStatus :install />
    <slot />
  </div>
</template>

<script setup lang="ts">
import type { CuiPluginInstallProps } from './types.js';

const props = defineProps<CuiPluginInstallProps>();

const version = computed(() => props.install.info?.version ?? (props.install.version === 'latest' ? undefined : props.install.version));
</script>
