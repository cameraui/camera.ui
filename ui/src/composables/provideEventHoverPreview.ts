import { EventHoverPreviewKey, useEventHoverPreview } from '@camera.ui/nvr';

import type { EventHoverPreview } from '@camera.ui/nvr';
import type { PrivacyZone } from '@camera.ui/sdk';

export function provideEventHoverPreview(cacheSize: number, privacyOf?: (cameraId: string) => PrivacyZone[] | undefined): EventHoverPreview | undefined {
  if (typeof VideoDecoder === 'undefined') return;
  const hoverPreview = useEventHoverPreview({ cacheSize, privacyOf });
  provide(EventHoverPreviewKey, hoverPreview);
  tryOnScopeDispose(() => hoverPreview.dispose());
  return hoverPreview;
}
