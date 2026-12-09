import DetailsIcon from '~icons/mdi/tune-variant';

import type { MaybeElementRef } from '@vueuse/core';
import type { TileMenu } from './frame/types.js';

export function useTileMenu(root: MaybeElementRef, opener: () => HTMLElement | null | undefined, menu: () => TileMenu | undefined): void {
  const { t } = useI18n();

  useEntryMenu(root, {
    longPress: false,
    enabled: () => !!menu() && !!opener(),
    items: () => {
      const extra = menu();
      return [
        { key: 'details', label: t('components.sensor_tile.details'), icon: DetailsIcon, onClick: () => opener()?.click() },
        ...(Array.isArray(extra) ? extra : []),
      ];
    },
  });
}
