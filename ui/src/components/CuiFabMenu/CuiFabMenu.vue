<template>
  <div
    ref="rootRef"
    class="cui-fab-menu flex flex-col items-center"
    :class="{ 'cui-fab-menu--open': expanded, 'cui-fab-bar-host': bar, 'cui-fab-menu--bar': barOpen && !inRail }"
  >
    <CuiFabBar v-if="count !== undefined" :open :count :close-label="closeText" :origin="rootRef" @close="open = false">
      <slot />
    </CuiFabBar>
    <Transition v-else name="cui-fab-menu" @before-enter="expanded = true" @after-leave="expanded = false">
      <div v-if="open" class="flex flex-col items-center">
        <slot />
      </div>
    </Transition>
    <CuiFloatingButton
      v-if="!hideTrigger"
      class="cui-fab-menu__trigger"
      :inert="barOpen && !inRail"
      :tooltip-props="{ value: open ? closeText : label }"
      :button-props="{
        severity: 'secondary',
        disabled,
        loading,
        'aria-expanded': open,
        'aria-label': open ? closeText : label,
      }"
      :subtle="subtle && !open"
      :icon="CuiDotsIcon"
      :icon-props="{ open: open && (!bar || inRail) }"
      @click="open = !open"
    />
  </div>
</template>

<script setup lang="ts">
import CuiDotsIcon from '../CuiDotsIcon/CuiDotsIcon.vue';
import { FAB_RAIL_KEY } from '../CuiFloatingButton/types.js';
import CuiFabBar from './CuiFabBar.vue';

import type { CuiFabMenuEmits, CuiFabMenuProps } from './types.js';

const props = defineProps<CuiFabMenuProps>();
const emit = defineEmits<CuiFabMenuEmits>();
const open = defineModel<boolean>('open', { default: false });

const { t } = useI18n();

const rootRef = useTemplateRef<HTMLElement>('rootRef');
const expanded = ref(open.value);
const inRail = inject(FAB_RAIL_KEY, ref(false));

const bar = computed(() => props.count !== undefined);
const barOpen = computed(() => bar.value && open.value);
const closeText = computed(() => props.closeLabel ?? t('common.action.close'));

useEventListener(
  document,
  'pointerdown',
  (event) => {
    if (!props.dismissable || !open.value) return;
    const target = event.target as Element;
    if (rootRef.value?.contains(target) || !target.closest('#app')) return;
    open.value = false;
  },
  { capture: true, passive: true },
);

useEventListener(document, 'keydown', (event: KeyboardEvent) => {
  if (!open.value) return;
  if (event.key === 'Escape') {
    if (props.dismissable || bar.value) open.value = false;
    return;
  }
  if (!bar.value || isTyping(event.target)) return;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a') {
    event.preventDefault();
    emit('selectAll');
  } else if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault();
    emit('delete');
  }
});

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return Boolean(el?.closest('input, textarea, select, [contenteditable="true"]'));
}
</script>

<style scoped>
.cui-fab-menu-enter-active,
.cui-fab-menu-leave-active {
  transition:
    opacity 0.15s ease,
    transform 0.15s ease;
  transform-origin: bottom center;
}

.cui-fab-menu-enter-from,
.cui-fab-menu-leave-to {
  opacity: 0;
  transform: translateY(0.5rem) scale(0.9);
}

.cui-fab-menu__trigger {
  transition:
    opacity 0.2s ease 0.1s,
    scale 0.3s ease-in-out;
}

.cui-fab-menu--bar > .cui-fab-menu__trigger {
  opacity: 0;
  transition:
    opacity 0.12s ease,
    scale 0.3s ease-in-out;
}
</style>
