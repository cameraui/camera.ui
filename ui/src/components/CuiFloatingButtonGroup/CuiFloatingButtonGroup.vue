<template>
  <div
    ref="group"
    class="cui-fab-group z-10 flex"
    :class="[
      contained ? 'absolute' : 'fixed',
      direction === 'vertical' ? 'flex-col' : 'flex-row',
      { 'cui-fab-group--hidden': isHidden, 'cui-fab-group--bar': ownsBar, 'cui-fab-group--rail': inRail, 'cui-fab-group--covered': inRail && tabsUnfolded },
    ]"
    :style="position"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
import { pageScrollY } from '@/common/pageScroll.js';
import { FAB_RAIL_KEY } from '../CuiFloatingButton/types.js';
import { fabBarGroups, fabEdgeOffset } from './layout.js';

import type { CuiFloatingButtonGroupProps } from './types.js';

const props = withDefaults(defineProps<CuiFloatingButtonGroupProps>(), {
  direction: 'vertical',
  side: 'right',
});

const { disableScroll } = useRouteMeta();
const { verticalBars, edgeToEdge } = useSharedCuiStates();
const { toolbarBottom, tabsUnfolded } = useFoldable();

const pageY = ref(pageScrollY());

const group = useTemplateRef<HTMLElement>('group');

const { width: areaWidth } = useElementSize(() => (props.contained ? group.value?.parentElement : undefined));

const scrollHidden = useScrollHide(() => props.scrollY ?? pageY.value, gestureArea);

const scrollHides = computed(() => props.scrollY !== undefined || !disableScroll.value);

const inRail = computed(() => verticalBars.value && !edgeToEdge.value && !props.contained && props.side === 'right');

provide(FAB_RAIL_KEY, inRail);

const ownsBar = computed(() => !!group.value && fabBarGroups.value.includes(group.value));

const groupBottom = useRailBottom(group);

watchEffect((onCleanup) => {
  if (!inRail.value) return;
  toolbarBottom.value = groupBottom.value;
  onCleanup(() => (toolbarBottom.value = 0));
});

const isHidden = computed(() => {
  if (props.hidden) return true;
  if (fabBarGroups.value.length) return !ownsBar.value;
  return scrollHides.value && scrollHidden.value && !props.forceVisible && !inRail.value;
});

const position = computed(() => {
  if (props.contained) return { bottom: '0.75rem', [props.side]: '0.75rem', '--cui-fab-room': `calc(${areaWidth.value}px - 0.5rem)` };
  const edge = props.offset ?? (edgeToEdge.value ? '1.25rem' : fabEdgeOffset(props.side));
  return {
    bottom: 'var(--cui-fab-bottom)',
    [props.side]: edge,
    '--cui-fab-edge': edge,
  };
});

function gestureArea() {
  if (disableScroll.value) return props.list;
  return props.contained ? group.value?.parentElement : document.getElementById('container');
}

function syncPageY() {
  // ios springs back from past the page end, that is no scroll up
  const end = Math.max(document.documentElement.scrollHeight - window.innerHeight, 0);
  pageY.value = Math.min(pageScrollY(), end);
}

useEventListener(window, 'scroll', useThrottleFn(syncPageY, 100, true), { passive: true });
</script>

<style scoped>
.cui-fab-group {
  transform: translateZ(0);
  will-change: transform, opacity;
  transition:
    bottom 200ms ease-in-out,
    left 200ms ease-in-out,
    right 200ms ease-in-out,
    transform 200ms ease-in-out,
    opacity 200ms ease-in-out;
}

.cui-fab-group--rail {
  top: max(var(--cui-rail-top), calc(var(--cui-top-bar, 0px) + 0.125rem)) !important;
  z-index: 17;
  bottom: auto !important;
  right: calc(var(--cui-rail-axis) - 1.75rem) !important;
  left: auto !important;
  width: 3.5rem;
  flex-direction: column;
  align-items: center;
  gap: 0.125rem;
  padding: 0.125rem;
  border: 1px solid var(--border-color);
  border-radius: 9999px;
  background: var(--bottombar-background);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.08);
  transition:
    background 0.2s ease,
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    opacity 0.2s ease;
  transform: none;
  will-change: auto;
}

html.vertical-bars-leading .cui-fab-group--rail {
  right: auto !important;
  left: calc(var(--cui-rail-axis) - 1.75rem) !important;
}

[data-mode='light'] .dark-mode .cui-fab-group--rail {
  --bottombar-background: var(--p-surface-0);
  --border-color: var(--p-surface-200);
  --text-color: var(--p-surface-700);
}

.cui-fab-group--covered,
.cui-fab-group--rail:not(:has(.cui-icon-3xl)) {
  border-color: transparent;
  background: none;
  box-shadow: none;
}

.cui-fab-group--rail :deep(.cui-icon-3xl) {
  width: 3.125rem;
  height: 3.125rem;
  padding: 0;
  scale: none;
}

.cui-fab-group--rail :deep(.cui-icon-3xl) > .p-button {
  width: 100%;
  height: 100%;
  box-shadow: none;
}

.cui-fab-group--rail :deep(.cui-icon-3xl) > .p-button svg {
  width: 1.5rem;
  height: 1.5rem;
}

.cui-fab-group--rail :deep(.cui-icon-3xl) > .cui-fab-subtle {
  opacity: 1;
}

.cui-fab-group--rail :deep(.cui-icon-3xl) > .p-button-secondary:not(.cui-fab-tonal) {
  border-color: transparent;
  background: transparent;
  color: var(--text-color);
}

.cui-fab-group--rail :deep(.cui-icon-3xl) > .p-button-secondary:not(.cui-fab-tonal):active {
  background: color-mix(in srgb, var(--text-color) 12%, transparent);
}

.cui-fab-group--rail :deep(.cui-floating-bar) {
  --cui-floating-bar-lift: 0px !important;
  position: fixed;
  right: calc(var(--cui-rail-width) + 0.75rem);
  bottom: var(--cui-fab-bottom);
  width: min(32rem, calc(100vw - var(--cui-rail-width) - 1.5rem));
}

html.vertical-bars-leading .cui-fab-group--rail :deep(.cui-floating-bar) {
  right: 0.75rem;
}

.cui-fab-group--rail :deep(.cui-icon-3xl) {
  transition: opacity 0.2s ease;
}

.cui-fab-group--covered :deep(.cui-icon-3xl) {
  opacity: 0;
  pointer-events: none;
}

.cui-fab-group--hidden {
  transform: translateZ(0) scale(0);
  opacity: 0;
  pointer-events: none;
}
</style>

<style>
.cui-fab-group:has(> .cui-fab-menu--open) > :not(.cui-fab-menu) {
  display: none;
}

.cui-fab-group:has(> .cui-fab-bar-host) > :not(.cui-fab-bar-host) {
  transition:
    opacity 0.2s ease 0.1s,
    scale 0.3s ease-in-out,
    visibility 0s;
}

.cui-fab-group--bar:not(.cui-fab-group--rail) > :not(.cui-fab-bar-host) {
  opacity: 0;
  scale: 0.6;
  visibility: hidden;
  transition:
    opacity 0.15s ease,
    scale 0.2s ease,
    visibility 0s 0.2s;
}
</style>
