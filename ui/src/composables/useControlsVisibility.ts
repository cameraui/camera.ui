import type { MaybeRefOrGetter } from 'vue';

const INITIAL_MS = 1500;
const LEAVE_MS = 1000;
const TOUCH_IDLE_MS = 3000;

export interface ControlsVisibilityOptions {
  held?: () => boolean;
}

export function useControlsVisibility(target: MaybeRefOrGetter<HTMLElement | null | undefined>, { held = () => false }: ControlsVisibilityOptions = {}) {
  const initial = ref(true);
  const pointerInside = ref(false);
  const touchShown = ref(false);

  const leave = useTimeoutFn(() => (pointerInside.value = false), LEAVE_MS, { immediate: false });
  const touchIdle = useTimeoutFn(
    () => {
      if (!held()) touchShown.value = false;
    },
    TOUCH_IDLE_MS,
    { immediate: false },
  );
  useTimeoutFn(() => (initial.value = false), INITIAL_MS);

  const visible = computed(() => initial.value || touchShown.value || pointerInside.value);

  useEventListener(
    target,
    'pointerenter',
    (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      leave.stop();
      pointerInside.value = true;
    },
    { passive: true },
  );

  useEventListener(
    target,
    'pointerleave',
    (event: PointerEvent) => {
      if (event.pointerType !== 'touch') leave.start();
    },
    { passive: true },
  );

  useEventListener(
    target,
    'pointerdown',
    (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      touchIdle.stop();
      window.addEventListener('pointerup', release, true);
      window.addEventListener('pointercancel', release, true);
    },
    { capture: true, passive: true },
  );

  watch(held, (isHeld) => {
    if (!isHeld) restartIdle();
  });

  tryOnScopeDispose(() => {
    window.removeEventListener('pointerup', release, true);
    window.removeEventListener('pointercancel', release, true);
  });

  function reveal(): void {
    touchShown.value = true;
    touchIdle.start();
  }

  function release(): void {
    window.removeEventListener('pointerup', release, true);
    window.removeEventListener('pointercancel', release, true);
    restartIdle();
  }

  function restartIdle(): void {
    if (touchShown.value) touchIdle.start();
  }

  function hide(): void {
    leave.stop();
    touchIdle.stop();
    initial.value = false;
    pointerInside.value = false;
    touchShown.value = false;
  }

  return { visible, reveal, hide };
}
