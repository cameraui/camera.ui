<template>
  <CuiTopNavbar :left-offset="leftOffset" animate>
    <template #left>
      <CuiTopNavbarItem v-if="!smBreakpoint" v-tooltip.bottom="{ value: t('common.action.back') }" @click="goBack('/automations')">
        <template #icon>
          <i-weui:back-filled class="w-5 h-5" />
        </template>
      </CuiTopNavbarItem>

      <span v-if="!editing" class="min-w-0 truncate text-sm font-medium text-color">{{ flow.name }}</span>
      <InputText
        v-else
        :model-value="flow.name"
        class="text-sm font-medium h-8 min-w-0 w-40 sm:w-72"
        :placeholder="t('automations.page.name_placeholder')"
        @update:model-value="$emit('update:name', String($event ?? ''))"
      />
    </template>

    <template #right>
      <ToggleSwitch v-if="editable" :model-value="flow.enabled" class="shrink-0 mr-1" @update:model-value="$emit('toggle-enabled')" />

      <CuiTopNavbarItem v-if="showHistory" v-tooltip.bottom="{ value: t('common.section.history') }" @click="$emit('show-history')">
        <template #icon>
          <i-mdi:history width="100%" height="100%" />
        </template>
      </CuiTopNavbarItem>

      <CuiTopNavbarItem v-if="editable" :menu-open="menuRef?.isOpen" @click="(event) => menuRef?.toggleMenu(event)">
        <template #icon>
          <i-carbon:settings width="100%" height="100%" />
        </template>
      </CuiTopNavbarItem>
    </template>
  </CuiTopNavbar>

  <CuiMenu
    ref="menuRef"
    :items="menuItems"
    :popover="{
      pt: {
        root: { class: 'w-[18rem]' },
      },
    }"
  />
</template>

<script setup lang="ts">
import TrashIcon from '~icons/mdi/delete-outline';

import type { CuiAutomationToolbarEmits, CuiAutomationToolbarProps } from './types.js';

const props = defineProps<CuiAutomationToolbarProps>();

const emit = defineEmits<CuiAutomationToolbarEmits>();

const { goBack } = useBackNavigation();
const { t } = useI18n();
const { smBreakpoint } = useSharedCuiBreakpoint();

const menuRef = useTemplateRef('menuRef');

const menuItems = computed(() => [
  {
    key: 'suppressDuplicates',
    label: t('automations.option.suppress_duplicates'),
    description: t('automations.option.suppress_duplicates_hint'),
    toggle: true,
    hide: !props.editing,
    toggleState: props.flow.suppressDuplicates,
    onClick: () => emit('toggle-suppress-duplicates'),
  },
  {
    key: 'singleExecution',
    label: t('automations.option.single_execution'),
    description: t('automations.option.single_execution_hint'),
    toggle: true,
    hide: !props.editing,
    toggleState: props.flow.singleExecution,
    onClick: () => emit('toggle-single-execution'),
  },
  {
    key: 'restartOnTrigger',
    label: t('automations.option.restart_on_trigger'),
    description: t('automations.option.restart_on_trigger_hint'),
    toggle: true,
    hide: !props.editing,
    toggleState: props.flow.restartOnTrigger ?? false,
    onClick: () => emit('toggle-restart-on-trigger'),
  },
  {
    key: 'delete',
    label: t('automations.delete.action'),
    icon: TrashIcon,
    hide: !props.deletable,
    buttonProps: { severity: 'danger' },
    onClick: () => emit('delete'),
  },
]);
</script>
