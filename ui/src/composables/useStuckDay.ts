export function useStuckDay(listRef: Readonly<Ref<HTMLElement | null>>, groups: Ref<unknown[]>) {
  const stuckDay = ref<string>();

  function update() {
    const list = listRef.value;
    if (!list) return;

    const top = list.getBoundingClientRect().top;
    let day: string | undefined;
    for (const section of Array.from(list.querySelectorAll<HTMLElement>('[data-day]'))) {
      if (section.getBoundingClientRect().top > top) break;
      day = section.firstElementChild!.getBoundingClientRect().bottom <= top ? section.dataset.day : undefined;
    }
    stuckDay.value = day;
  }

  useEventListener(listRef, 'scroll', update, { passive: true });

  watch(groups, update, { flush: 'post' });

  return stuckDay;
}
