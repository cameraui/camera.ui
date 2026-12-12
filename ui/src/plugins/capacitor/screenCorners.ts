import { setDisplayCorners } from '@/common/sheetOutline.js';

import type { DisplayCorners } from '@/common/sheetOutline.js';

interface ScreenCornersPlugin {
  get(): Promise<DisplayCorners>;
}

export async function registerScreenCorners() {
  if (!__CAPACITOR__) return;
  const { registerPlugin } = await import('@capacitor/core');
  const corners = await registerPlugin<ScreenCornersPlugin>('ScreenCorners')
    .get()
    .catch(() => null);
  setDisplayCorners(corners);
}
