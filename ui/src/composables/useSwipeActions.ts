import { hapticImpact } from '@/common/haptics.js';
import { swallowReleaseClick } from '@/utils/longPress.js';

import type { MaybeElementRef } from '@vueuse/core';

const LOCK_PX = 10;
const COMMIT_RATIO = 0.3;
const SETTLE_MS = 220;
const RUBBER_BAND = 6;

export interface SwipeActionsOptions {
  selector: string;
  enabled?: () => boolean;
  left?: (entry: HTMLElement) => void;
  right?: (entry: HTMLElement) => void;
}

interface Drag {
  entry: HTMLElement;
  id: number;
  x: number;
  y: number;
  dx: number;
  width: number;
  locked: boolean;
  armed: boolean;
}

export function useSwipeActions(target: MaybeElementRef, options: SwipeActionsOptions) {
  let drag: Drag | undefined;

  const root = () => unrefElement(target) as HTMLElement | undefined;

  useEventListener(root, 'pointerdown', onPointerDown, { passive: true });
  useEventListener(root, 'pointermove', onPointerMove, { passive: true });
  useEventListener(root, ['pointerup', 'pointercancel'], onPointerUp, { passive: true });

  function onPointerDown(event: PointerEvent): void {
    if (event.pointerType !== 'touch' || !event.isPrimary || options.enabled?.() === false) return;
    const entry = (event.target as Element | null)?.closest?.<HTMLElement>(options.selector);
    if (!entry || !root()?.contains(entry)) return;
    drag = { entry, id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, width: 0, locked: false, armed: false };
  }

  function onPointerMove(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.locked) {
      if (Math.abs(dy) > LOCK_PX && Math.abs(dy) >= Math.abs(dx)) {
        drag = undefined;
        return;
      }
      if (Math.abs(dx) < LOCK_PX) return;
      drag.locked = true;
      drag.width = drag.entry.offsetWidth;
      drag.entry.classList.add('cui-swipe-dragging');
    }
    const allowed = dx < 0 ? options.left : options.right;
    drag.dx = allowed ? dx : dx / RUBBER_BAND;
    const armed = Boolean(allowed) && Math.abs(dx) > drag.width * COMMIT_RATIO;
    if (armed !== drag.armed) {
      drag.armed = armed;
      hapticImpact();
    }
    drag.entry.dataset.swipe = dx < 0 ? 'left' : 'right';
    drag.entry.style.setProperty('--swipe-x', `${drag.dx}px`);
  }

  function onPointerUp(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.id) return;
    const { entry, dx, width, locked, armed } = drag;
    drag = undefined;
    if (!locked) return;
    if (event.type === 'pointerup') swallowReleaseClick();
    entry.classList.remove('cui-swipe-dragging');

    const commit = event.type === 'pointerup' && armed;
    if (commit && dx < 0 && options.left) {
      entry.style.setProperty('--swipe-x', `${-width}px`);
      const left = options.left;
      setTimeout(() => {
        left(entry);
        setTimeout(() => entry.isConnected && settle(entry), SETTLE_MS);
      }, SETTLE_MS);
      return;
    }
    if (commit && dx > 0) options.right?.(entry);
    settle(entry);
  }

  function settle(entry: HTMLElement): void {
    entry.style.setProperty('--swipe-x', '0px');
    setTimeout(() => {
      if (drag?.entry !== entry) delete entry.dataset.swipe;
    }, SETTLE_MS);
  }
}
