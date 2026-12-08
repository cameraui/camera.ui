<template>
  <div ref="rootRef" class="flex items-center justify-end gap-1">
    <Button
      v-if="pluginUpdate?.updateAvailable || updating"
      v-tooltip.top="{
        value: updating
          ? $t(queued ? 'components.plugin_card.update_queued' : 'components.plugin_card.update_running')
          : $t('components.plugin_card.update_now', { version: pluginUpdate?.latestVersion }),
      }"
      text
      rounded
      class="cui-icon-md"
      @click="handleInlineUpdate"
    >
      <template #icon>
        <ProgressSpinner v-if="updating" class="w-4! h-4! m-0" stroke-width="6" />
        <UpdateIcon v-else width="100%" height="100%" />
      </template>
    </Button>

    <CuiEntryMore :disabled="isLoading" @click="entryMenu.openFrom" />
  </div>
</template>

<script setup lang="ts">
import UpdateIcon from '~icons/material-symbols/deployed-code-update';

import { usePluginActions } from './usePluginActions.js';

import type { CameraUiPlugin } from '@shared/types';

const props = defineProps<{ plugin: CameraUiPlugin; selectionMode?: boolean }>();

const emit = defineEmits<{ startSelection: [] }>();

const { plugin } = toRefs(props);

const { pluginUpdate, queued, updating, isLoading, items, handleInlineUpdate } = usePluginActions(plugin, () => emit('startSelection'));

const rootRef = useTemplateRef<HTMLElement>('rootRef');
const rowRef = computed(() => rootRef.value?.closest('tr') ?? undefined);

const entryMenu = useEntryMenu(rowRef, {
  enabled: () => !props.selectionMode,
  items: () => items.value,
});
</script>

<style scoped></style>
