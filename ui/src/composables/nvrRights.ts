import { getPluginFn } from '@/api/routes/plugins.js';
import { NVR_PLUGIN_NAME } from '@/common/constants.js';

import type { NvrRight } from '@camera.ui/nvr';

const CHECK_TIMEOUT_MS = 10_000;
const RECHECK_MS = 30_000;

const outdated = ref(false);

export function nvrUpdatePending(): boolean {
  return outdated.value && !hasFullAccess();
}

export function canUseNvr(right: NvrRight, cameraId?: string): boolean {
  return can(right, cameraId) && !nvrUpdatePending();
}

export function watchNvrVersion(): void {
  const authStore = useAuthStore();
  const connection = useConnection();

  async function check(): Promise<void> {
    try {
      const plugin = await getPluginFn({ pluginName: NVR_PLUGIN_NAME, signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });
      outdated.value = plugin.namesRights === false;
    } catch {
      outdated.value = false;
    }
  }

  const { pause, resume } = useIntervalFn(check, RECHECK_MS, { immediate: false });

  watch(
    // a server before 2.7 names no rights and lets everyone at the recordings
    () => connection.isOnline.value && authStore.isLoggedIn && !!authStore.user?.access && !authStore.access.full,
    (needed) => {
      if (needed) check();
      else outdated.value = false;
    },
    { immediate: true },
  );

  watch(outdated, (pending) => (pending ? resume() : pause()));
}
