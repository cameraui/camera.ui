<template>
  <CuiEditPanel
    v-model="visible"
    :title="t('views.home_dashboard.library')"
    :floating
    :right
    :top
    :bottom="DOCK_CLEARANCE"
    drag-in=".home-drag-in"
    ignore=".home-header, .home-panel-toggle"
  >
    <SelectButton v-model="tab" :options="tabs" option-label="label" option-value="value" :allow-empty="false" fluid />

    <template v-if="tab === 'widgets'">
      <IconField>
        <InputIcon>
          <i-carbon:search class="w-4 h-4" />
        </InputIcon>
        <InputText v-model.trim="search" :placeholder="t('views.home_dashboard.library_search')" class="w-full" />
      </IconField>
      <span class="cui-edit-panel__hint">{{ floating ? t('views.home_dashboard.library_hint_drag') : t('views.home_dashboard.library_hint_tap') }}</span>

      <section v-for="section in filtered" :key="section.key" class="flex flex-col gap-1">
        <h3 class="cui-edit-panel__heading">{{ section.label }}</h3>
        <button
          v-for="item in section.items"
          :key="item.widget.id"
          type="button"
          class="cui-edit-panel__row"
          :class="{ 'home-drag-in': !item.shown }"
          :data-gs-widget="item.shown ? undefined : dragNode(item)"
          :disabled="item.shown"
          @click="add(item)"
        >
          <span class="cui-edit-panel__preview">
            <component :is="item.icon" />
          </span>
          <span class="flex-1 min-w-0">
            <span class="block truncate text-sm font-semibold text-color">{{ item.label }}</span>
            <span v-if="item.detail" class="block truncate text-xs text-muted">{{ item.detail }}</span>
          </span>
          <span v-if="item.shown" class="text-xs text-muted shrink-0">{{ t('views.home_dashboard.on_page') }}</span>
          <i-mdi:drag v-else class="cui-edit-panel__grip" />
        </button>
      </section>

      <span v-if="!filtered.length" class="text-sm text-muted text-center py-4">{{ t('views.home_dashboard.library_empty') }}</span>
    </template>

    <template v-else>
      <slot name="page" />
      <CuiToggleRow :label="t('views.home_dashboard.show_dock')" :hint="t('views.home_dashboard.show_dock_hint')">
        <ToggleSwitch :model-value="showsDock(page)" @update:model-value="emit('show-dock', $event)" />
      </CuiToggleRow>
      <CuiToggleRow v-if="isRoomPage(page.id)" :label="t('views.home_dashboard.auto_add')" :hint="t('views.home_dashboard.auto_add_hint')">
        <ToggleSwitch :model-value="page.autoAdd" @update:model-value="emit('auto-add', $event)" />
      </CuiToggleRow>
      <Button severity="danger" outlined fluid :label="t('views.home_dashboard.clear_page')" @click="emit('clear')" />
      <Button v-if="page.id !== HOME_PAGE" severity="danger" outlined fluid :label="t('views.home_dashboard.reset_page')" @click="emit('reset')" />
    </template>
  </CuiEditPanel>
</template>

<script setup lang="ts">
import { DOCK_CLEARANCE, initialSize } from './layout.js';
import { HOME_PAGE, isRoomPage, showsDock } from './pages.js';

import type { CuiHomeEditPanelEmits, CuiHomeEditPanelProps, HomeLibraryItem } from './types.js';

const props = defineProps<CuiHomeEditPanelProps>();
const emit = defineEmits<CuiHomeEditPanelEmits>();
const visible = defineModel<boolean>({ required: true });

const { t } = useI18n();

const tab = ref<'widgets' | 'page'>('widgets');
const search = ref('');

const tabs = computed(() => [
  { value: 'widgets', label: t('views.home_dashboard.tab_widgets') },
  { value: 'page', label: t('views.home_dashboard.tab_page') },
]);

const filtered = computed(() => {
  const query = search.value.toLowerCase();
  if (!query) return props.sections;
  return props.sections
    .map((section) => ({ ...section, items: section.items.filter((item) => [item.label, item.detail].some((text) => text?.toLowerCase().includes(query))) }))
    .filter((section) => section.items.length);
});

function dragNode(item: HomeLibraryItem): string {
  return JSON.stringify({ id: item.widget.id, ...initialSize(item.spec, props.breakpoint) });
}

function add(item: HomeLibraryItem) {
  emit('add', item.widget, initialSize(item.spec, props.breakpoint));
  if (!props.floating) visible.value = false;
}
</script>

<style scoped>
.home-drag-in:not(:disabled) {
  cursor: grab;
}
</style>
