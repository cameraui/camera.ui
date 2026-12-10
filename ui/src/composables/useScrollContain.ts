import type { MaybeElementRef } from '@vueuse/core';

export function useScrollContain(target: MaybeElementRef) {
  let lastX = 0;
  let lastY = 0;

  const root = () => unrefElement(target) as HTMLElement | undefined;

  useEventListener(
    root,
    'touchstart',
    (event: TouchEvent) => {
      lastX = event.touches[0].clientX;
      lastY = event.touches[0].clientY;
    },
    { passive: true },
  );

  useEventListener(
    root,
    'touchmove',
    (event: TouchEvent) => {
      const { clientX, clientY } = event.touches[0];
      const dx = clientX - lastX;
      const dy = clientY - lastY;
      lastX = clientX;
      lastY = clientY;
      if (!event.cancelable || Math.abs(dy) <= Math.abs(dx)) return;
      const container = root();
      if (container && !canScroll(event.target as Element, container, dy)) event.preventDefault();
    },
    { passive: false },
  );
}

function canScroll(from: Element, root: Element, dy: number): boolean {
  for (let el: Element | null = from; el && root.contains(el); el = el.parentElement) {
    const { overflowY } = getComputedStyle(el);
    if (overflowY !== 'auto' && overflowY !== 'scroll') continue;
    if (dy > 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
  }
  return false;
}
