import { enterNativePip, exitNativePip, nativePip, pipOwnPlayer, placeNativePip, releaseNativePip, removePipPlayer, setPipPlayer } from '@/common/pipService.js';

import type { PipContent, PipReturn } from '@/common/pipService.js';

export interface PipPlayerOptions {
  element: () => HTMLElement | null | undefined;
  main: () => boolean;
  playing: () => 'live' | 'recording' | undefined;
  loading: () => boolean;
  aspectRatio: () => string;
  hasPrivacyZones: () => boolean;
  content: () => PipContent | undefined;
  handOver: () => void;
  takeBack: (at: PipReturn) => void;
}

let created = 0;
let loadMs = 400;

export function usePipPlayer({ element, main, playing, loading, aspectRatio, hasPrivacyZones, content, handOver, takeBack }: PipPlayerOptions) {
  const { uiSettings } = storeToRefs(useUiStore());
  const { isLocked } = useAppLock();
  const id = ++created;
  const active = ref(false);
  const covered = ref(false);
  const returning = ref(false);
  const loadingSince = ref(0);

  const startsOnLeave = computed(() => {
    const kind = playing();
    if (!kind || isLocked.value) return false;
    const { live, recordings, privacyZones, appLock } = uiSettings.value.pip;
    if (pipOwnPlayer.value && !privacyZones && hasPrivacyZones()) return false;
    return (kind === 'live' ? live : recordings) && (appLock || !isAppLockEnabled());
  });

  function toggle(): void {
    if (covered.value) exitNativePip();
    else enterNativePip(id);
  }

  function setCovered(next: boolean): void {
    covered.value = next;
    returning.value = !next;
  }

  function resume(at: PipReturn): void {
    if (at.positionMs === undefined || at.reportedAt === undefined || at.paused) {
      takeBack(at);
      return;
    }
    const speed = content()?.recording?.speed ?? 1;
    const now = Date.now();
    // the window plays on while the player loads, start where it will be by then
    takeBack({ ...at, positionMs: Math.min(at.positionMs + (now - at.reportedAt + loadMs) * speed, now) });
    loadingSince.value = now;
  }

  function visibleFrame(): DOMRect | undefined {
    const frame = element()?.getBoundingClientRect();
    const top = frame && document.elementFromPoint(frame.x + frame.width / 2, frame.y + frame.height / 2);
    return top && element()?.contains(top) ? frame : undefined;
  }

  function freeAncestors(free: boolean): void {
    for (let node = element()?.parentElement; node && node !== document.body; node = node.parentElement) {
      node.classList.toggle('native-pip-path', free);
    }
  }

  watchEffect(() => {
    if (!nativePip.value) return;
    const [width, height] = aspectRatio().split('/').map(Number);
    setPipPlayer(id, {
      main: main(),
      ready: startsOnLeave.value,
      width: width || 16,
      height: height || 9,
      show: (shown) => (active.value = shown),
      cover: setCovered,
      frame: () => element()?.getBoundingClientRect(),
      visibleFrame,
      content,
      handOver,
      takeBack: resume,
    });
  });

  watchEffect(() => {
    if (!loadingSince.value || loading()) return;
    loadMs = Math.min(Date.now() - loadingSince.value, 2000);
    loadingSince.value = 0;
  });

  watchEffect(() => {
    if (!returning.value || loading()) return;
    returning.value = false;
    releaseNativePip(id);
  });

  watch(active, freeAncestors, { flush: 'sync' });

  useResizeObserver(element, () => {
    if (covered.value || returning.value) placeNativePip(id);
  });

  onScopeDispose(() => removePipPlayer(id));

  return { active: readonly(active), covered: readonly(covered), toggle };
}
