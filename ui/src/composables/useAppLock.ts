import { nativePipActive } from '@/common/pipService.js';
import { i18n } from '@/i18n/index.js';

const LOCK_AFTER_BG_MS = 5 * 60 * 1000;
const SETTINGS_PREFS_KEY = 'cameraui:settings-prefs:v1';
const UNLOCKED_FLAG = 'cameraui:unlocked';

export function isAppLockEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SETTINGS_PREFS_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { appLock?: boolean };
    return parsed?.appLock === true;
  } catch {
    return false;
  }
}

function wasUnlocked(): boolean {
  try {
    return sessionStorage.getItem(UNLOCKED_FLAG) === '1';
  } catch {
    return false;
  }
}

function markUnlocked(): void {
  try {
    sessionStorage.setItem(UNLOCKED_FLAG, '1');
  } catch {
    // sessionStorage unavailable
  }
}

function clearUnlocked(): void {
  try {
    sessionStorage.removeItem(UNLOCKED_FLAG);
  } catch {
    // no-op
  }
}

const _isLocked = ref(__CAPACITOR__ && isAppLockEnabled() && !wasUnlocked());
const _isAvailable = ref(false);
let _bgTimestamp: number | null = null;
let _initialised = false;

export function useAppLock() {
  return {
    isLocked: _isLocked,
    isAvailable: _isAvailable,
    unlock,
    init: initOnce,
  };
}

export async function unlock(): Promise<boolean> {
  if (!__CAPACITOR__) {
    _isLocked.value = false;
    markUnlocked();
    return true;
  }
  try {
    await verifyBiometricIdentity(i18n.global.t('login.app_lock.unlock_reason'));
    _isLocked.value = false;
    _bgTimestamp = null;
    markUnlocked();
    return true;
  } catch {
    return false;
  }
}

async function initOnce(): Promise<void> {
  if (_initialised || !__CAPACITOR__) return;
  _initialised = true;

  _isAvailable.value = (await checkBiometryAvailable()).available;

  // biometrics gone since the lock was enabled, don't trap the user in a lock loop
  if (!_isAvailable.value) {
    _isLocked.value = false;
    return;
  }

  const { App } = await import('@capacitor/app');
  let appActive = true;
  App.addListener('appStateChange', ({ isActive }) => {
    appActive = isActive;
    if (isActive) onReturn();
    else onLeave();
  });
  // Android only reports the app as left once its small window is closed too
  watch(nativePipActive, (active) => {
    if (active) onLeave();
    else if (appActive) onReturn();
  });
}

function lockApplies(): boolean {
  if (isAppLockEnabled() && _isAvailable.value) return true;
  _isLocked.value = false;
  _bgTimestamp = null;
  clearUnlocked();
  return false;
}

function onLeave(): void {
  if (lockApplies()) _bgTimestamp ??= Date.now();
}

function onReturn(): void {
  if (!lockApplies()) return;
  // clear the unlocked flag too, so a later bundle switch sees the lock
  if (_bgTimestamp && Date.now() - _bgTimestamp > LOCK_AFTER_BG_MS) {
    _isLocked.value = true;
    clearUnlocked();
  }
  _bgTimestamp = null;
}
