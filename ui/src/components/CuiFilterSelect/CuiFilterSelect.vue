<template>
  <div class="shrink-0" data-cui-usable>
    <Button
      :severity="selected ? undefined : 'secondary'"
      outlined
      class="cui-button-small"
      aria-haspopup="menu"
      :aria-label="selected ? `${label}: ${selected.label}` : label"
      @click="menuRef?.toggleMenu($event)"
    >
      <span class="max-w-40 truncate">{{ selected?.label ?? label }}</span>
      <i-mdi:chevron-down class="w-4 h-4 shrink-0 transition-transform duration-200" :class="{ 'rotate-180': menuRef?.isOpen }" />
    </Button>

    <CuiMenu ref="menuRef" :items="items" :max-height="MENU_HEIGHT" :popover="{ pt: { root: { class: 'min-w-56' } } }" />
  </div>
</template>

<script setup lang="ts">
import type CuiMenu from '@/components/CuiMenu/CuiMenu.vue';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { CuiFilterSelectProps } from './types.js';

const props = defineProps<CuiFilterSelectProps>();

const model = defineModel<string>();

const MENU_HEIGHT = 360;

const menuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('menuRef');

const selected = computed(() => props.options.find(({ value }) => value === model.value));

const items = computed<MenuItem[]>(() => [
  { key: 'all', label: props.allLabel, active: !model.value, onClick: () => (model.value = undefined) },
  ...props.options.map(({ value, label, group }) => ({
    key: value,
    label,
    group,
    active: value === model.value,
    onClick: () => (model.value = value),
  })),
]);
</script>
