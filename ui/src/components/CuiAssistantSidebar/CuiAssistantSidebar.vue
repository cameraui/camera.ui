<template>
  <nav
    ref="sidebarRef"
    class="cui-assistant-sidebar fixed transition-all duration-200 overflow-hidden flex flex-col z-4"
    :class="isOverlay ? 'cui-panel-start' : { 'cui-panel-docked': isOpen }"
    :style="{
      ...edgeStyle,
      paddingBottom: `calc(var(--safe-area-inset-top) + ${topbarOffset}px + var(--cui-bottom-bar) + var(--cui-bottom-gap))`,
    }"
  >
    <div class="flex h-full min-h-0 flex-col" :style="{ width: `${ASSISTANT_SIDEBAR_WIDTH}px` }">
      <div class="flex items-center gap-2 px-3 pt-3 pb-1">
        <span class="pl-1 text-sm font-semibold text-color">{{ $t('views.assistant.conversations') }}</span>
        <Button
          v-tooltip.bottom="{ value: $t('views.assistant.new_conversation') }"
          type="button"
          severity="secondary"
          text
          rounded
          class="cui-icon-md ml-auto shrink-0"
          @click="emit('create')"
        >
          <template #icon>
            <i-mdi:plus width="100%" height="100%" />
          </template>
        </Button>
        <Button
          v-if="collapsible"
          v-tooltip.bottom="{ value: $t('views.assistant.hide_sidebar') }"
          type="button"
          severity="secondary"
          text
          rounded
          class="cui-icon-md shrink-0"
          @click="emit('close')"
        >
          <template #icon>
            <i-mdi:dock-left width="100%" height="100%" />
          </template>
        </Button>
      </div>

      <IconField class="mx-3 mt-2 mb-1">
        <InputIcon>
          <i-carbon:search class="w-4 h-4" />
        </InputIcon>
        <InputText v-model="search" :placeholder="$t('views.assistant.search_placeholder')" class="w-full" />
      </IconField>

      <div v-if="loading" class="flex justify-center py-6">
        <ProgressSpinner class="w-[24px] h-[24px] m-0" stroke-width="5" />
      </div>

      <div v-else-if="!groups.length" class="px-4 py-6 text-[13px] text-muted">
        {{ search ? $t('views.assistant.no_matches') : $t('views.assistant.no_conversations') }}
      </div>

      <div v-else ref="listRef" class="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-3">
        <template v-for="group in groups" :key="group.key">
          <span class="cui-assistant-group px-2 pt-3.5 pb-1 text-[11.5px] font-medium text-muted">{{ $t(`views.assistant.group_${group.key}`) }}</span>
          <div
            v-for="thread in group.threads"
            :key="thread.id"
            class="cui-assistant-item group relative flex items-center gap-2 rounded-lg py-1.5 pl-3 pr-2 text-[13.5px] cursor-pointer select-none"
            :class="{ active: thread.id === activeId }"
            :data-thread-id="thread.id"
            @click="emit('select', thread.id)"
          >
            <span class="min-w-0 flex-1 truncate">{{ thread.title }}</span>
            <CuiEntryMore @click="menu.openFrom" />
          </div>
        </template>
      </div>

      <div v-if="threads.length" class="cui-assistant-sidebar-foot px-3 pt-2">
        <Button
          severity="danger"
          outlined
          type="button"
          class="cui-button-small w-full"
          :label="$t('views.assistant.delete_all_conversations')"
          @click="emit('deleteAll')"
        />
      </div>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { groupThreads } from '@/common/assistantThreads.js';

import { ASSISTANT_SIDEBAR_WIDTH } from './types.js';

import type { CuiAssistantSidebarEmits, CuiAssistantSidebarProps } from './types.js';

const props = withDefaults(defineProps<CuiAssistantSidebarProps>(), {
  loading: false,
  collapsible: true,
});
const emit = defineEmits<CuiAssistantSidebarEmits>();

const { topbarOffset } = useSharedCuiStates();

const sidebarRef = useTemplateRef<HTMLElement>('sidebarRef');
const listRef = useTemplateRef<HTMLElement>('listRef');
const search = ref('');

const menu = useAssistantThreadMenu(listRef, { threads: () => props.threads, remove: (threadId) => emit('delete', threadId) });

const { edgeStyle } = useEdgeSidebar({ width: ASSISTANT_SIDEBAR_WIDTH, isOpen: () => props.isOpen, isOverlay: () => props.isOverlay });

const groups = computed(() => {
  const needle = search.value.trim().toLowerCase();
  return groupThreads(props.threads.filter((thread) => !needle || thread.title.toLowerCase().includes(needle)));
});

onClickOutside(sidebarRef, (event) => {
  if (!props.isOpen || !props.isOverlay) return;
  const target = event.target as HTMLElement;
  if (!target.closest('#app') || target.closest('#assistant-sidebar-toggle')) return;
  emit('close');
});
</script>

<style scoped>
.cui-assistant-sidebar {
  background: var(--subnavbar-background);
  border-right-style: solid;
  border-right-color: var(--border-color);
  height: 100%;
}

.cui-assistant-item {
  color: var(--text-color-faded);
}

.cui-assistant-item:hover {
  background: var(--subnavbar-item-hover-background);
}

.cui-assistant-item.active {
  background: var(--subnavbar-item-active-background);
  color: var(--text-color);
  font-weight: 500;
}

.cui-assistant-item.active::before {
  content: '';
  position: absolute;
  left: 3px;
  top: 9px;
  bottom: 9px;
  width: 2px;
  border-radius: 9999px;
  background: var(--p-primary-color);
}

.cui-assistant-sidebar-foot {
  border-top: 1px solid var(--border-color);
}
</style>
