import type { UseSwipeDirection } from '@vueuse/core';
import type { Ref } from 'vue';

export interface UseTabSwipeOptions {
  exclude?: string[];
}

const INTERACTIVE_ELEMENTS = ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'];
const DEFAULT_EXCLUDE = ['.p-datatable', '.ace_editor', '.no-tab-swipe'];

export function useTabSwipe(target: Ref<HTMLElement | null>, onTabSwipe: (direction: 'left' | 'right') => void, options: UseTabSwipeOptions = {}): void {
  const { isTouch } = useSharedCuiUserAgent();

  const excludeSelectors = [...DEFAULT_EXCLUDE, ...(options.exclude ?? [])];
  let allowSwipe = true;

  function handlesHorizontalDrag(el: HTMLElement): boolean {
    let node: HTMLElement | null = el;
    while (node && node !== target.value) {
      const style = getComputedStyle(node);
      if (style.touchAction === 'none' || style.touchAction.startsWith('pan-y')) return true;
      if (node.scrollWidth > node.clientWidth + 1 && (style.overflowX === 'auto' || style.overflowX === 'scroll')) return true;
      node = node.parentElement;
    }
    return false;
  }

  function onSwipeStart(e: TouchEvent | PointerEvent) {
    const eventTarget = e.target as HTMLElement;
    allowSwipe = !(
      INTERACTIVE_ELEMENTS.includes(eventTarget.tagName) ||
      excludeSelectors.some((selector) => eventTarget.closest(selector)) ||
      handlesHorizontalDrag(eventTarget)
    );
  }

  function onSwipeEnd(_event: TouchEvent | PointerEvent, direction: UseSwipeDirection) {
    if (allowSwipe && (direction === 'left' || direction === 'right')) onTabSwipe(direction);
  }

  if (isTouch.value) useSwipe(target, { threshold: 50, onSwipeStart, onSwipeEnd });
  else usePointerSwipe(target, { threshold: 50, onSwipeStart, onSwipeEnd });
}
