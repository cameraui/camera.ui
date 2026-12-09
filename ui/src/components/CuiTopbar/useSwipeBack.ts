import { holdSwipeBack, takeSwipeBack } from '@/common/swipeBack.js';
import { isCapacitor } from '@/connection/index.js';

const EDGE_PX = 24;
const DECIDE_PX = 10;
const COMMIT_RATIO = 0.4;
const FLICK_PX = 40;
// px per ms
const FLICK_SPEED = 0.5;
const SETTLE_MS = 250;
const SLIDE_MS = 300;
const MIN_SLIDE_MS = 150;
const SETTLE_CLASS = 'cui-swipe-settle';

export function useSwipeBack(onBack: () => void): void {
  const { isIos, isPWA } = useCuiUserAgent();
  const router = useRouter();
  const routerStore = useRouterStore();

  const enabled = isIos.value && (isCapacitor || isPWA.value);

  let start: { x: number; y: number } | undefined;
  let dragging = false;
  let offset = 0;
  let last = { x: 0, time: 0 };
  let speed = 0;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;
  let page: HTMLElement | null = null;
  let pinned: HTMLElement[] = [];

  function grabPage(): void {
    page = document.getElementById('container');
    const fixed = Array.from(page?.querySelectorAll<HTMLElement>('.fixed') ?? []).filter((el) => getComputedStyle(el).position === 'fixed');
    const outer = fixed.filter((el) => !fixed.some((other) => other !== el && other.contains(el)));
    pinned = [...Array.from(document.querySelectorAll<HTMLElement>('.cui-topbar')), ...outer];
  }

  function place(x: number, keep = false): void {
    offset = x;
    const value = x || keep ? `${x}px` : '';
    if (page) {
      page.style.left = value;
      page.style.boxShadow = x ? '-8px 0 24px rgb(0 0 0 / 0.25)' : '';
    }
    for (const el of pinned) el.style.translate = value && `${value} 0`;
  }

  function finishSettle(): void {
    if (!settleTimer) return;
    clearTimeout(settleTimer);
    settleTimer = undefined;
    document.documentElement.classList.remove(SETTLE_CLASS);
    place(0);
  }

  function settle(): void {
    document.documentElement.classList.add(SETTLE_CLASS);
    place(0, true);
    clearTimeout(settleTimer);
    settleTimer = setTimeout(finishSettle, SETTLE_MS);
  }

  function commit(): void {
    const duration = Math.max(MIN_SLIDE_MS, Math.round(SLIDE_MS * (1 - offset / window.innerWidth)));
    holdSwipeBack({ offset, duration, release: () => place(0) });
    const stop = router.afterEach((_to, _from, failure) => {
      stop();
      const swipe = takeSwipeBack();
      if (!swipe) return;
      if (failure) settle();
      else nextTick(swipe.release);
    });
    onBack();
  }

  useEventListener(
    window,
    'touchstart',
    (event: TouchEvent) => {
      start = undefined;
      const touch = event.touches[0];
      if (!enabled || event.touches.length !== 1 || !touch || touch.clientX > EDGE_PX || routerStore.isTransitioning) return;
      if (!(event.target as Element).closest('#container, .cui-topbar')) return;
      start = { x: touch.clientX, y: touch.clientY };
      last = { x: touch.clientX, time: event.timeStamp };
      speed = 0;
    },
    { capture: true, passive: true },
  );

  useEventListener(
    window,
    'touchmove',
    (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!start || !touch) return;
      if (event.touches.length > 1) {
        start = undefined;
        if (dragging) {
          dragging = false;
          settle();
        }
        return;
      }

      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (!dragging) {
        if (Math.hypot(dx, dy) < DECIDE_PX) return;
        if (dx <= Math.abs(dy)) {
          start = undefined;
          return;
        }
        finishSettle();
        grabPage();
        dragging = true;
      }

      // the edge owns the touch now, tab swipes and drags below must not see it
      event.stopPropagation();
      event.preventDefault();
      speed = (touch.clientX - last.x) / Math.max(1, event.timeStamp - last.time);
      last = { x: touch.clientX, time: event.timeStamp };
      place(Math.max(0, dx));
    },
    { capture: true, passive: false },
  );

  useEventListener(
    window,
    ['touchend', 'touchcancel'],
    (event: TouchEvent) => {
      start = undefined;
      if (!dragging) return;
      dragging = false;
      const back = event.type === 'touchend' && (offset > window.innerWidth * COMMIT_RATIO || (offset > FLICK_PX && speed > FLICK_SPEED));
      if (back) commit();
      else settle();
    },
    { capture: true },
  );

  tryOnScopeDispose(finishSettle);
}
