<template>
  <span class="text-sm" :class="install.status === 'failed' ? 'text-red-500' : 'text-muted'">{{ label }}</span>
</template>

<script setup lang="ts">
import type { CuiPluginInstallProps } from './types.js';

const props = defineProps<CuiPluginInstallProps>();

const { t } = useI18n();

const label = computed(() => {
  const { action, status } = props.install;
  return action === 'uninstall' ? t(`plugins.uninstall_status.${status}`) : t(`plugins.install_status.${status}`);
});
</script>
