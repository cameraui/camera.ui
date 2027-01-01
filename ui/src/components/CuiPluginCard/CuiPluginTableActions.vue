<template>
  <div ref="rootRef" class="flex items-center justify-end gap-1">
    <CuiPluginConsoleButton v-if="showsProgress" @click="openProgress" />

    <Button
      v-else-if="updatable && !progress"
      v-tooltip.top="{ value: $t('plugins.card.update_to', { version: pluginUpdate?.latestVersion }) }"
      text
      rounded
      class="cui-icon-md"
      @click="handleInlineUpdate"
    >
      <template #icon>
        <UpdateIcon width="100%" height="100%" />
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

const { pluginUpdate, progress, showsProgress, updatable, isLoading, items, handleInlineUpdate, openProgress } = usePluginActions(plugin, () => emit('startSelection'));

const rootRef = useTemplateRef<HTMLElement>('rootRef');
const rowRef = computed(() => rootRef.value?.closest('tr') ?? undefined);

const entryMenu = useEntryMenu(rowRef, {
  enabled: () => !props.selectionMode,
  items: () => items.value,
});
</script>

<style scoped></style>
