<template>
  <DefineBody>
    <div class="cui-edit-panel__body" @pointerdown.capture="setupDragIn" @dragstart="startDrop" @dragstop="stopDrop" @touchmove="holdScroll">
      <slot />
    </div>
  </DefineBody>

  <Teleport to="#container" defer>
    <Transition name="cui-edit-panel">
      <aside
        v-if="floating && visible"
        ref="asideRef"
        class="cui-edit-panel"
        :class="{ 'cui-edit-panel--dropping': dropping }"
        :style="{ right: `${right}px`, top: `max(calc(var(--cui-top-bar) + 1rem), ${top + 16}px)`, bottom, width: `min(${EDIT_PANEL_WIDTH}, calc(100vw - 2rem))` }"
        :aria-label="title"
      >
        <header class="cui-edit-panel__head">
          <span class="cui-edit-panel__title">{{ title }}</span>
          <Button text rounded severity="secondary" class="cui-icon-lg" :aria-label="t('components.form.button.close')" @click="visible = false">
            <template #icon>
              <i-mdi:close />
            </template>
          </Button>
        </header>
        <ReuseBody />
      </aside>
    </Transition>
  </Teleport>

  <CuiBottomSheet v-if="!floating" v-model="visible" :lowered :title>
    <ReuseBody />
  </CuiBottomSheet>
</template>

<script setup lang="ts">
import { GridStack } from 'gridstack';

import { EDIT_PANEL_WIDTH } from './layout.js';

import type { CuiEditPanelProps } from './types.js';

const props = defineProps<CuiEditPanelProps>();
const visible = defineModel<boolean>({ required: true });

const { t } = useI18n();

const [DefineBody, ReuseBody] = createReusableTemplate();

const DRAG_PX = 6;

const asideRef = useTemplateRef<HTMLElement>('asideRef');
let pressedAt: { x: number; y: number } | undefined;

const dropping = ref(false);
const lowered = ref(false);

function setupDragIn() {
  if (visible.value) GridStack.setupDragIn(props.dragIn, { appendTo: 'body', helper: 'clone' });
}

function holdScroll(event: TouchEvent) {
  const armed = (event.target as Element).closest('.ui-draggable-armed');
  if ((armed || dropping.value) && event.cancelable) event.preventDefault();
}

function startDrop(event: Event) {
  if (!(event instanceof CustomEvent)) {
    event.preventDefault();
    return;
  }
  dropping.value = true;
  if (!props.floating) lowered.value = true;
}

function stopDrop() {
  if (!dropping.value) return;
  dropping.value = false;
  if (lowered.value) visible.value = false;
}

onKeyStroke('Escape', () => {
  if (props.floating) visible.value = false;
});

useEventListener(window, 'pointerdown', (event) => (pressedAt = { x: event.clientX, y: event.clientY }), { capture: true, passive: true });

onClickOutside(asideRef, (event) => {
  const target = event.target as Element;
  if (props.ignore && target.closest(props.ignore)) return;
  if (!target.closest('#app')) return;
  if (pressedAt && Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) > DRAG_PX) return;
  visible.value = false;
});

watch(visible, (open) => {
  if (open) lowered.value = false;
});

onMounted(setupDragIn);
onUpdated(setupDragIn);
</script>

<style scoped>
.cui-edit-panel {
  position: fixed;
  bottom: calc(var(--cui-bottom-bar) + var(--cui-bottom-gap) + 0.5rem);
  z-index: 20;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: var(--p-overlay-modal-border-radius);
  border: 1px solid var(--border-color);
  background: var(--p-content-background);
  box-shadow: 0 24px 64px rgb(0 0 0 / 0.35);
  transition: opacity 0.2s ease;
}

.cui-edit-panel .cui-edit-panel__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 1.25rem 1.25rem;
}

.cui-edit-panel--dropping {
  opacity: 0.15;
  pointer-events: none;
}

.cui-edit-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.75rem 0.75rem 0.5rem 1.5rem;
}

.cui-edit-panel__title {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-color);
}

.cui-edit-panel__body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.cui-edit-panel-enter-active,
.cui-edit-panel-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.25s ease;
}

.cui-edit-panel-enter-from,
.cui-edit-panel-leave-to {
  opacity: 0;
  transform: translateX(1.5rem);
}
</style>

<style>
.cui-edit-panel__heading {
  margin: 0.5rem 0.5rem 0.25rem;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-secondary-color);
}

.cui-edit-panel__hint {
  padding: 0 0.5rem;
  font-size: 0.75rem;
  color: var(--text-secondary-color);
}

.cui-edit-panel__row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.5rem;
  border-radius: 1rem;
  background: transparent;
  text-align: left;
  cursor: pointer;
  user-select: none;
  -webkit-touch-callout: none;
}

.cui-edit-panel__row:not(:disabled):hover {
  background: var(--p-content-hover-background);
}

.cui-edit-panel__row:not(:disabled):active {
  background: var(--p-button-secondary-hover-background);
}

.cui-edit-panel__row:disabled {
  cursor: default;
  opacity: 0.6;
}

.cui-edit-panel__row.ui-draggable-dragging {
  z-index: 1100;
  background: var(--p-content-background);
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.3);
  cursor: grabbing;
}

.cui-edit-panel__row:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: -2px;
}

.cui-edit-panel__preview {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 3.25rem;
  height: 3.25rem;
  overflow: hidden;
  border-radius: 1rem;
  background: var(--p-content-hover-background);
  color: var(--text-secondary-color);
  pointer-events: none;
}

.cui-edit-panel__preview--wide {
  width: 5.75rem;
}

.cui-edit-panel__preview > svg {
  width: 1.375rem;
  height: 1.375rem;
}

.cui-edit-panel__grip {
  flex-shrink: 0;
  width: 1.25rem;
  height: 1.25rem;
  color: var(--text-secondary-color);
}
</style>
