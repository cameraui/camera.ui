<template>
  <div ref="hostRef" class="cui-fab-bar-host">
    <Transition name="cui-floating-bar" @before-enter="onBeforeEnter">
      <div v-if="open" class="cui-floating-bar" role="toolbar" :aria-label="label">
        <slot />
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { FAB_BAR_KEY } from '../CuiFloatingButton/types.js';
import { fabBarGroups } from '../CuiFloatingButtonGroup/layout.js';

import type { CuiFloatingBarProps } from './types.js';

const props = defineProps<CuiFloatingBarProps>();

const hostRef = useTemplateRef<HTMLElement>('hostRef');

provide(FAB_BAR_KEY, ref(true));

watch([() => props.open, hostRef], ([open, host], _, onCleanup) => {
  const group = host?.closest<HTMLElement>('.cui-fab-group');
  if (!open || !group) return;
  fabBarGroups.value = [...fabBarGroups.value, group];
  onCleanup(() => {
    const index = fabBarGroups.value.indexOf(group);
    fabBarGroups.value = fabBarGroups.value.filter((_, at) => at !== index);
  });
});

function onBeforeEnter(el: Element): void {
  const group = props.origin?.offsetParent as HTMLElement | null | undefined;
  if (!props.origin || !group) return;
  (el as HTMLElement).style.setProperty('--cui-floating-bar-lift', `${props.origin.offsetTop + props.origin.offsetHeight - group.clientHeight}px`);
}
</script>

<style scoped>
.cui-fab-bar-host {
  display: contents;
}

.cui-floating-bar {
  position: absolute;
  right: -0.5rem;
  bottom: 0;
  z-index: 1;
  width: min(32rem, var(--cui-fab-room, calc(100vw - var(--cui-nav-left, 0px) - var(--cui-fab-edge, 1.25rem) - 0.25rem)));
  height: 3.25rem;
  padding: 0 0.375rem;
  display: flex;
  align-items: center;
  gap: 0.125rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 1.625rem;
  background: var(--p-content-background);
  color: var(--p-text-color);
  box-shadow: 0 8px 24px rgb(15 23 42 / 0.18);
  clip-path: inset(-2.5rem round 4.125rem);
}

.dark-mode .cui-floating-bar {
  border-color: var(--p-surface-800);
}

.cui-floating-bar-enter-active {
  transition:
    transform 0.34s cubic-bezier(0.32, 0.72, 0, 1),
    clip-path 0.34s cubic-bezier(0.32, 0.72, 0, 1),
    opacity 0.12s linear;
}

.cui-floating-bar-leave-active {
  transition:
    transform 0.26s cubic-bezier(0.4, 0, 0.2, 1),
    clip-path 0.26s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.1s linear 0.16s;
}

.cui-floating-bar-enter-from,
.cui-floating-bar-leave-to {
  opacity: 0;
  transform: translateY(var(--cui-floating-bar-lift, 0px));
  clip-path: inset(calc(100% - 2.75rem) 0.75rem 0.25rem calc(100% - 3.25rem) round 1.25rem);
}

.cui-floating-bar-enter-active > :deep(*) {
  transition: opacity 0.2s ease 0.1s;
}

.cui-floating-bar-leave-active > :deep(*) {
  transition: opacity 0.1s ease;
}

.cui-floating-bar-enter-from > :deep(*),
.cui-floating-bar-leave-to > :deep(*) {
  opacity: 0;
}
</style>
