import type { Ref } from 'vue';

const GAP = 4;

export function useStatusClearance(body: Readonly<Ref<HTMLElement | null>>): void {
  const { barEdge, statusBottom, railWidth } = useFoldable();

  const active = computed(() => barEdge.value !== null && statusBottom.value > 0);
  const observed = computed(() => (active.value ? body.value : null));
  const content = shallowRef<HTMLElement[]>([]);

  let shortened: HTMLElement[] = [];
  let frame = 0;

  function reset(): void {
    for (const el of shortened) {
      el.style.maxWidth = '';
      el.style.marginLeft = '';
    }
    shortened = [];
  }

  function update(): void {
    reset();
    const root = observed.value;
    const dialog = root?.closest<HTMLElement>('.p-dialog-maximized');
    if (!root || !dialog) return;

    content.value = childElements(root);
    const frameRect = dialog.getBoundingClientRect();
    const scale = frameRect.width / dialog.offsetWidth || 1;
    const overlaps: [HTMLElement, number][] = [];

    const visit = (el: HTMLElement): void => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const top = (rect.top - frameRect.top) / scale + root.scrollTop;
      if (top >= statusBottom.value) return;

      const start = (rect.left - frameRect.left) / scale;
      const end = start + rect.width / scale;
      const overlap = barEdge.value === 'leading' ? railWidth.value + GAP - start : end - (dialog.offsetWidth - railWidth.value - GAP);
      if (overlap <= 0) return;

      if (stacksChildren(el)) childElements(el).forEach(visit);
      else overlaps.push([el, overlap]);
    };
    content.value.forEach(visit);

    for (const [el, overlap] of overlaps) {
      el.style.maxWidth = `calc(100% - ${overlap}px)`;
      if (barEdge.value === 'leading') el.style.marginLeft = `${overlap}px`;
      shortened.push(el);
    }
  }

  function schedule(): void {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
  }

  watch([observed, barEdge, statusBottom, railWidth], schedule, { flush: 'post', immediate: true });
  useMutationObserver(observed, schedule, { childList: true, subtree: true });
  useResizeObserver(content, schedule);

  onScopeDispose(() => cancelAnimationFrame(frame));
}

function childElements(el: HTMLElement): HTMLElement[] {
  return Array.from(el.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
}

function stacksChildren(el: HTMLElement): boolean {
  if (!el.childElementCount || el.matches('.p-iconfield')) return false;
  const { display, flexDirection } = getComputedStyle(el);
  return display === 'block' || display === 'contents' || (display === 'flex' && flexDirection.startsWith('column'));
}
