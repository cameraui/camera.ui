import type { MaybeRefOrGetter } from 'vue';
import type { CameraStep } from './useCameraRotation.js';

export interface CardSwipeOptions {
  enabled: () => boolean;
  onSwipe: (step: CameraStep) => void;
  threshold?: number;
}

export function useCardSwipe(target: MaybeRefOrGetter<HTMLElement | null | undefined>, { enabled, onSwipe, threshold = 40 }: CardSwipeOptions) {
  let mouseStart: { x: number; y: number } | undefined;
  let swiped = false;

  useSwipe(target, {
    threshold,
    onSwipeEnd: (_, direction) => {
      if (!enabled()) return;
      if (direction === 'left') onSwipe('next');
      else if (direction === 'right') onSwipe('previous');
    },
  });

  useEventListener(
    target,
    'pointerdown',
    (event: PointerEvent) => {
      const onButton = (event.target as Element).closest('button');
      mouseStart = enabled() && event.pointerType === 'mouse' && event.button === 0 && !onButton ? { x: event.clientX, y: event.clientY } : undefined;
    },
    { capture: true, passive: true },
  );

  useEventListener(
    target,
    'pointerup',
    (event: PointerEvent) => {
      if (!mouseStart) return;
      const dx = event.clientX - mouseStart.x;
      const dy = event.clientY - mouseStart.y;
      mouseStart = undefined;
      if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy)) return;
      onSwipe(dx < 0 ? 'next' : 'previous');
      swiped = true;
      setTimeout(() => {
        swiped = false;
      });
    },
    { capture: true, passive: true },
  );

  useEventListener(target, 'dragstart', (event: DragEvent) => {
    if (mouseStart) event.preventDefault();
  });

  // the click that ends a mouse swipe opens nothing
  useEventListener(
    target,
    'click',
    (event: MouseEvent) => {
      if (!swiped) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true },
  );
}
