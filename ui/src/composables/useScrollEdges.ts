import type { MaybeRefOrGetter } from 'vue';

export function useScrollEdges(target: MaybeRefOrGetter<HTMLElement | null | undefined>) {
  const atStart = ref(true);
  const atEnd = ref(true);

  useResizeObserver(target, measure);
  useEventListener(target, 'scroll', measure, { passive: true });

  function measure() {
    const el = toValue(target);
    if (!el) return;
    atStart.value = el.scrollLeft <= 1;
    atEnd.value = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
  }

  return { atStart, atEnd };
}
