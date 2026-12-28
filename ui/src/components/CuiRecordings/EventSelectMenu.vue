<template>
  <CuiFabMenu
    v-model:open="open"
    :count
    :hide-trigger
    :label="$t('recordings.page.select_events')"
    :close-label="$t('common.action.cancel_selection')"
    @select-all="!allSelected && emit('toggleAll')"
    @delete="emit('delete')"
  >
    <CuiFloatingButton
      v-if="count"
      :tooltip-props="{ value: $t('common.action.delete_selected') }"
      :button-props="{ severity: 'danger', disabled: busy }"
      :icon="DeleteIcon"
      :icon-props="{ width: '100%', height: '100%' }"
      @click="emit('delete')"
    />
    <CuiFloatingButton
      :tooltip-props="{ value: allSelected ? $t('common.action.deselect_all') : $t('common.action.select_all') }"
      :button-props="{ severity: allSelected ? 'primary' : 'secondary' }"
      :icon="SelectAllIcon"
      :icon-props="{ width: '100%', height: '100%' }"
      @click="emit('toggleAll')"
    />
  </CuiFabMenu>
</template>

<script setup lang="ts">
import SelectAllIcon from '~icons/fluent/select-all-on-20-filled';
import DeleteIcon from '~icons/mdi/delete-outline';

import type { EventSelectMenuEmits, EventSelectMenuProps } from './types.js';

defineProps<EventSelectMenuProps>();

const emit = defineEmits<EventSelectMenuEmits>();

const open = defineModel<boolean>('open', { default: false });
</script>
