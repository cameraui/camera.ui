const SLIDE_OFFSET = 32;
const SLIDE = { duration: 250, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' };

export async function slideTab<T>(order: readonly T[], from: T, to: T, apply: () => unknown): Promise<void> {
  const step = order.indexOf(to) - order.indexOf(from);
  await apply();
  if (!step || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  await nextTick();
  const offset = step > 0 ? SLIDE_OFFSET : -SLIDE_OFFSET;
  document.querySelectorAll<HTMLElement>('.cui-tab-slide').forEach((element) => {
    element.animate({ opacity: [0, 1], transform: [`translateX(${offset}px)`, 'none'] }, SLIDE);
  });
}
