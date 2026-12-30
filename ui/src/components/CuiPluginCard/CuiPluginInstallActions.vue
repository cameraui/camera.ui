<template>
  <div v-if="install.status === 'failed' && can('plugins_install:write')" class="flex items-center gap-1">
    <Button
      v-tooltip.top="{ value: $t('common.action.retry') }"
      severity="secondary"
      text
      rounded
      class="cui-icon-md"
      :disabled="busy"
      @click="run(installSetupPluginsFn)"
    >
      <template #icon>
        <RestartIcon width="100%" height="100%" />
      </template>
    </Button>
    <Button
      v-tooltip.top="{ value: $t('common.action.hide') }"
      severity="secondary"
      text
      rounded
      class="cui-icon-md"
      :disabled="busy"
      @click="run(clearFailedInstallsFn)"
    >
      <template #icon>
        <TrashIcon width="100%" height="100%" />
      </template>
    </Button>
  </div>
</template>

<script setup lang="ts">
import RestartIcon from '~icons/iconamoon/restart-bold';
import TrashIcon from '~icons/mdi/delete-outline';

import { clearFailedInstallsFn, installSetupPluginsFn } from '@/api/routes/plugins.js';

import type { CuiPluginInstallProps } from './types.js';

const props = defineProps<CuiPluginInstallProps>();

const toast = useCuiToast();

const busy = ref(false);

async function run(action: (pluginNames: string[]) => Promise<void>) {
  busy.value = true;
  try {
    await action([props.install.pluginName]);
  } catch (error: any) {
    toast.add({ severity: 'error', detail: error?.response?.data?.message ?? error?.message ?? String(error), life: 5000 });
  } finally {
    busy.value = false;
  }
}
</script>
