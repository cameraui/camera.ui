import type { CuiCameraSetupExposed } from './types.js';

export function cameraSetupControls(setup: Readonly<ShallowRef<CuiCameraSetupExposed | null>>) {
  async function onCancel(): Promise<null | undefined> {
    return setup.value?.back() ? null : undefined;
  }

  return {
    confirmText: computed(() => setup.value?.confirmText),
    cancelText: computed(() => setup.value?.cancelText),
    onCancel,
  };
}
