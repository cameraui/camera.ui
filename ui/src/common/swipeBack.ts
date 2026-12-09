export interface SwipeBack {
  offset: number;
  duration: number;
  release: () => void;
}

const EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';

let pending: SwipeBack | undefined;

export function holdSwipeBack(swipe: SwipeBack): void {
  pending = swipe;
}

export function takeSwipeBack(): SwipeBack | undefined {
  const swipe = pending;
  pending = undefined;
  return swipe;
}

export function animateSwipeBack({ offset, duration }: SwipeBack, finished: Promise<void>): void {
  const root = document.documentElement;
  const timing = { duration, easing: EASING, fill: 'both' } as const;
  const clip = `inset(0 0 0 ${offset}px)`;
  const animations = [
    root.animate(
      { transform: ['translateX(0)', `translateX(calc(100% - ${offset}px))`], clipPath: [clip, clip] },
      { ...timing, pseudoElement: '::view-transition-old(root)' },
    ),
    root.animate({ transform: [`translateX(${offset}px)`, 'translateX(100%)'] }, { ...timing, pseudoElement: '::view-transition-old(cui-topbar)' }),
    ...['root', 'cui-topbar'].map((name) =>
      root.animate({ transform: ['translateX(-30%)', 'translateX(0)'], opacity: [0, 1] }, { ...timing, pseudoElement: `::view-transition-new(${name})` }),
    ),
  ];
  finished.finally(() => {
    for (const animation of animations) animation.cancel();
  });
}
