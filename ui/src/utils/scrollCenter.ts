export const SCROLL_SLACK = 1;

export function centerInScroller(scroller: HTMLElement, item: HTMLElement, behavior: ScrollBehavior): void {
  if (scroller.scrollWidth - scroller.clientWidth <= SCROLL_SLACK) return;
  const offset = item.getBoundingClientRect().left - scroller.getBoundingClientRect().left;
  scroller.scrollTo({ left: scroller.scrollLeft + offset + item.offsetWidth / 2 - scroller.clientWidth / 2, behavior });
}
