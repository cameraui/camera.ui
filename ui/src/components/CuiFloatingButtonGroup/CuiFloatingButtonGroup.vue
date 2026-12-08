<template>
  <div
    ref="group"
    class="cui-fab-group z-10 flex"
    :class="[contained ? 'absolute' : 'fixed', direction === 'vertical' ? 'flex-col' : 'flex-row', { 'cui-fab-group--hidden': isHidden, 'cui-fab-group--bar': ownsBar }]"
    :style="position"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
import { pageScrollY } from '@/common/pageScroll.js';
import { fabBarGroups, fabEdgeOffset } from './layout.js';

import type { CuiFloatingButtonGroupProps } from './types.js';

const props = withDefaults(defineProps<CuiFloatingButtonGroupProps>(), {
  direction: 'vertical',
  side: 'right',
});

const { disableScroll } = useRouteMeta();

const pageY = ref(pageScrollY());

const group = useTemplateRef<HTMLElement>('group');

const scrollHidden = useScrollHide(() => props.scrollY ?? pageY.value, gestureArea);

const scrollHides = computed(() => props.scrollY !== undefined || !disableScroll.value);

const ownsBar = computed(() => !!group.value && fabBarGroups.value.includes(group.value));

const isHidden = computed(() => {
  if (props.hidden) return true;
  if (fabBarGroups.value.length) return !ownsBar.value;
  return scrollHides.value && scrollHidden.value && !props.forceVisible;
});

const position = computed(() => {
  if (props.contained) return { bottom: '0.75rem', [props.side]: '0.75rem' };
  const edge = props.offset ?? fabEdgeOffset(props.side);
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

.cui-fab-group--bar > :not(.cui-fab-bar-host) {
  opacity: 0;
  scale: 0.6;
  visibility: hidden;
  transition:
    opacity 0.15s ease,
    scale 0.2s ease,
    visibility 0s 0.2s;
}
</style>
