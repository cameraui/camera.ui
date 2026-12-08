import type { MaybeRefOrGetter } from 'vue';

const TOP_PX = 10;
const HIDE_AFTER_PX = 24;
const REVEAL_AFTER_PX = 24;

export function useScrollHide(y: MaybeRefOrGetter<number>, area: () => Element | null | undefined) {
  let lastY = toValue(y);
  let travelled = 0;
  let touch: { x: number; y: number } | undefined;
  const hidden = ref(lastY > TOP_PX);

  function travel(delta: number) {
    if (delta === 0) return;
    if (Math.sign(delta) !== Math.sign(travelled)) travelled = 0;
    travelled += delta;
    if (travelled > HIDE_AFTER_PX) hidden.value = true;
    else if (travelled < -REVEAL_AFTER_PX) hidden.value = false;
  }

  function swipe(target: EventTarget | null, delta: number) {
    const hides = delta > 0;
    if (hides === hidden.value) return;
    if (target instanceof Element && area()?.contains(target) && !target.closest('.cui-topnavbar') && !isTaken(target, delta)) travel(delta);
  }

  watch(
    () => toValue(y),
    (now) => {
      const delta = now - lastY;
      lastY = now;
      if (now <= TOP_PX) {
        hidden.value = false;
        travelled = 0;
        return;
      }
      travel(delta);
    },
  );

  useEventListener(
    window,
    'wheel',
    (event: WheelEvent) => {
      if (!event.defaultPrevented && Math.abs(event.deltaY) > Math.abs(event.deltaX)) swipe(event.target, event.deltaY);
    },
    { passive: true },
  );

  useEventListener(
    window,
    'touchstart',
    (event: TouchEvent) => {
      const point = event.touches[0];
      touch = event.touches.length === 1 && point ? { x: point.clientX, y: point.clientY } : undefined;
    },
    { passive: true },
  );

  useEventListener(
    window,
    'touchmove',
    (event: TouchEvent) => {
      const point = event.touches[0];
      if (!touch || !point || event.touches.length > 1) return;
      const dx = touch.x - point.clientX;
      const dy = touch.y - point.clientY;
      touch = { x: point.clientX, y: point.clientY };
      if (Math.abs(dy) > Math.abs(dx)) swipe(event.target, dy);
    },
    { passive: true },
  );

  return hidden;
}

function isTaken(target: Element, delta: number) {
  for (let el: Element | null = target; el; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (style.touchAction === 'none') return true;
    const scrolls = el === document.scrollingElement ? !['hidden', 'clip'].includes(style.overflowY) : ['auto', 'scroll'].includes(style.overflowY);
    if (!scrolls) continue;
    if (delta > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
  }
  return false;
}
