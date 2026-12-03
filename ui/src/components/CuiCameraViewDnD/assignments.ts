import type { DBCamera, DBCamviewLayoutCamera } from '@shared/types';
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

export function swapCameraSlots(assignments: DBCamviewLayoutCamera[], from: number, to: number, capacity: number): DBCamviewLayoutCamera[] {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= capacity || to >= capacity || from === to) return assignments;
  if (!assignments.some(({ index }) => index === from)) return assignments;

  return assignments
    .map((assignment) => {
      if (assignment.index === from) return { ...assignment, index: to };
      if (assignment.index === to) return { ...assignment, index: from };
      return assignment;
    })
    .sort((a, b) => a.index - b.index);
}
