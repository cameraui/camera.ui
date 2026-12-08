import { isCapacitor } from '@/connection/runtime.js';

let haptics: typeof import('@capacitor/haptics') | undefined;
let tickSession: ReturnType<typeof setTimeout> | undefined;

if (isCapacitor) {
  Promise.all([import('@capacitor/core'), import('@capacitor/haptics')])
    .then(([{ Capacitor }, module]) => {
      if (Capacitor.isPluginAvailable('Haptics')) haptics = module;
    })
    .catch(() => {});
}

export function hapticImpact(strength: 'light' | 'medium' = 'light'): void {
  if (!haptics) {
    navigator.vibrate?.(strength === 'medium' ? 15 : 10);
    return;
  }
  const { Haptics, ImpactStyle } = haptics;
  Haptics.impact({ style: strength === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light }).catch(() => {});
}

export function installSwitchHaptics(): void {
  document.addEventListener(
    'change',
    (event) => {
      if (event.target instanceof HTMLInputElement && event.target.getAttribute('role') === 'switch') hapticImpact();
    },
    { capture: true, passive: true },
  );
}

export function hapticTick(): void {
  if (!haptics) return;
  const { Haptics } = haptics;
  if (tickSession) clearTimeout(tickSession);
  else Haptics.selectionStart().catch(() => {});
  Haptics.selectionChanged().catch(() => {});
  tickSession = setTimeout(() => {
    tickSession = undefined;
    Haptics.selectionEnd().catch(() => {});
  }, 1000);
}
