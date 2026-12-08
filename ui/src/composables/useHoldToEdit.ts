import { forwardMouse } from '@/common/gridstackDrag.js';
import { hapticImpact } from '@/common/haptics.js';
import { blockCallouts, isPressClaimed, swallowReleaseClick } from '@/utils/longPress.js';

import type { MaybeRefOrGetter } from 'vue';
import type { ScreenPoint } from '@/common/gridstackDrag.js';

const HOLD_MS = 500;
const SLOP_PX = 8;
const OWN_PRESS = 'input, textarea, select, [contenteditable="true"], .ui-resizable-handle';

export interface HoldToEditOptions {
  enabled: () => boolean;
  onHold: () => void | Promise<void>;
}

interface Press {
  event: PointerEvent;
  item: HTMLElement;
}

export function useHoldToEdit(grid: MaybeRefOrGetter<HTMLElement | null | undefined>, { enabled, onHold }: HoldToEditOptions) {
  let press: Press | undefined;
  let lifted = false;

  const { start, stop } = useTimeoutFn(lift, HOLD_MS, { immediate: false });

  useEventListener(grid, 'pointerdown', (event: PointerEvent) => {
    drop();
    if (!enabled() || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const target = event.target as Element;
    const item = target.closest<HTMLElement>('.grid-stack-item');
    if (!item || target.closest(OWN_PRESS)) return;
    press = { event, item };
    if (event.pointerType !== 'mouse') blockCallouts(true);
    start();
  });

  useEventListener(grid, 'pointermove', (event: PointerEvent) => {
    if (!press || event.pointerId !== press.event.pointerId) return;
    if (Math.hypot(event.clientX - press.event.clientX, event.clientY - press.event.clientY) > SLOP_PX) drop();
  });

  useEventListener(grid, ['pointerup', 'pointercancel'], (event: PointerEvent) => {
    if (press && event.pointerId === press.event.pointerId) drop();
  });

  useEventListener(
    document,
    'dragstart',
    (event: Event) => {
      if (lifted && event instanceof DragEvent) event.preventDefault();
    },
    { capture: true },
  );

  tryOnScopeDispose(drop);

  function drop() {
    stop();
    press = undefined;
    blockCallouts(false);
  }

  async function lift() {
    const held = press;
    press = undefined;
    if (!held || isPressClaimed(held.event)) {
      drop();
      return;
    }

    let at: ScreenPoint = held.event;
    let released = false;
    let grabbed = false;
    lifted = true;
    const release = () => {
      released = true;
      lifted = false;
      blockCallouts(false);
      swallowReleaseClick();
    };

    if (held.event.pointerType === 'mouse') {
      window.addEventListener('mouseup', release, { capture: true, once: true });
    } else {
      const target = held.event.target as EventTarget;
      const move = (event: Event) => {
        const touch = (event as TouchEvent).touches[0];
        if (!touch) return;
        if (event.cancelable) event.preventDefault();
        at = touch;
        if (grabbed) forwardMouse('mousemove', at);
      };
      const end = (event: Event) => {
        target.removeEventListener('touchmove', move);
        target.removeEventListener('touchend', end);
        target.removeEventListener('touchcancel', end);
        release();
        if (grabbed) forwardMouse('mouseup', (event as TouchEvent).changedTouches[0] ?? at);
      };
      target.addEventListener('touchmove', move, { passive: false });
      target.addEventListener('touchend', end);
      target.addEventListener('touchcancel', end);
    }

    hapticImpact('medium');
    await onHold();
    await nextTick();
    if (released || !held.item.isConnected) return;

    grabbed = true;
    forwardMouse('mousedown', at, held.item.querySelector('.grid-stack-item-content') ?? held.item);
    held.item.classList.add('ui-draggable-armed');
  }
}
