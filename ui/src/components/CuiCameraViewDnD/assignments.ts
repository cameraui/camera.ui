import type { DBCamera } from '@shared/types';
import type { CardState } from './types.js';

export function assignCameraToSlot(cards: CardState[], index: number, camera?: DBCamera): void {
  const target = cards[index];
  if (!target || target.lastDroppedCamera?._id === camera?._id) return;

  if (camera) {
    const previous = cards.find((card) => card.lastDroppedCamera?._id === camera._id);
    if (previous) previous.lastDroppedCamera = target.lastDroppedCamera;
  }
  target.lastDroppedCamera = camera;
}
