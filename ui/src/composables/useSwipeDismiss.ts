import { hapticImpact } from '@/common/haptics.js';

import type { CSSProperties, MaybeRefOrGetter } from 'vue';

const DECIDE_PX = 10;
const DISMISS_PX = 120;
const FLICK_PX = 40;
// px per ms
const FLICK_SPEED = 0.6;
const SETTLE_MS = 200;
const CORNER_PX = 20;
const DIM = 0.5;
const INTERACTIVE = 'button, a, input, select, textarea, [role="button"], [role="slider"]';

export interface SwipeDismissOptions {
  enabled: (event: TouchEvent) => boolean;
  onDismiss: () => void;
}

export function useSwipeDismiss(gestureArea: MaybeRefOrGetter<HTMLElement | null | undefined>, { enabled, onDismiss }: SwipeDismissOptions) {
  const offset = ref(0);
  const dragging = ref(false);
  const settling = ref(false);

  let start: { x: number; y: number } | undefined;
  let last = { y: 0, time: 0 };
  let speed = 0;
  let armed = false;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;

  const style = computed<CSSProperties | undefined>(() => {
    if (!dragging.value && !settling.value && offset.value === 0) return undefined;
    const shrink = Math.min(offset.value / 600, 1) * 0.15;
    const dim = Math.min(offset.value / 400, 1) * DIM;
    return {
      overflow: 'hidden',
      borderRadius: `${Math.min(offset.value / 4, CORNER_PX)}px`,
      boxShadow: `0 0 0 100vmax rgb(0 0 0 / ${dim})`,
      transform: `translateY(${offset.value}px) scale(${1 - shrink})`,
      transformOrigin: 'top center',
      transition: dragging.value ? 'none' : ['transform', 'border-radius', 'box-shadow'].map((property) => `${property} ${SETTLE_MS}ms ease`).join(', '),
    };
  });

  function settle(to: number): void {
    dragging.value = false;
    settling.value = true;
    offset.value = to;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      settling.value = false;
      offset.value = 0;
    }, SETTLE_MS);
  }

  function reset(): void {
    clearTimeout(settleTimer);
    start = undefined;
    dragging.value = false;
    settling.value = false;
    offset.value = 0;
  }

  useEventListener(
    gestureArea,
    'touchstart',
    (event: TouchEvent) => {
      const touch = event.touches[0];
      start = undefined;
      if (event.touches.length !== 1 || !touch || !enabled(event)) return;
      if ((event.target as Element).closest(INTERACTIVE)) return;
      start = { x: touch.clientX, y: touch.clientY };
      last = { y: touch.clientY, time: event.timeStamp };
      speed = 0;
    },
    { passive: true },
  );

  useEventListener(
    gestureArea,
    'touchmove',
    (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!start || !touch) return;
      if (event.touches.length > 1) {
        start = undefined;
        if (dragging.value) settle(0);
        return;
      }

      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (!dragging.value) {
        if (Math.hypot(dx, dy) < DECIDE_PX) return;
        if (dy <= Math.abs(dx)) {
          start = undefined;
          return;
        }
        clearTimeout(settleTimer);
        settling.value = false;
        dragging.value = true;
        armed = false;
      }

      speed = (touch.clientY - last.y) / Math.max(1, event.timeStamp - last.time);
      last = { y: touch.clientY, time: event.timeStamp };
      offset.value = Math.max(0, dy);
      const past = offset.value > DISMISS_PX;
      if (past === armed) return;
      armed = past;
      hapticImpact();
    },
    { passive: true },
  );

  useEventListener(gestureArea, ['touchend', 'touchcancel'], () => {
    start = undefined;
    if (!dragging.value) return;
    const dismissed = offset.value > DISMISS_PX || (offset.value > FLICK_PX && speed > FLICK_SPEED);
    if (!dismissed) {
      settle(0);
      return;
    }
    dragging.value = false;
    onDismiss();
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => settle(0), 1000);
  });

  watch(() => toValue(gestureArea), reset);

  tryOnScopeDispose(() => clearTimeout(settleTimer));

  return { style };
}
