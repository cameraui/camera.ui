import { camviewLayoutFieldsSchema, patchPreferencesCamviewViewsLayout, userPreferencesCamviewViewsLayout } from '@shared/types';
import { describe, expect, it } from 'vitest';

import { dbUserSchema } from '../../server/src/api/database/record-schemas.js';
import { assignCameraToSlot, swapCameraSlots } from '../src/components/CuiCameraViewDnD/assignments.js';

import type { DBCamera } from '@shared/types';
import type { CardState } from '../src/components/CuiCameraViewDnD/types.js';

const preset = { name: 'Cameras', type: 'view' } as const;
const assignments = (capacity: number) => Array.from({ length: capacity }, (_, index) => ({ cameraId: `camera-${index}`, index }));

describe('Camview layout validation', () => {
  it.each([1, 4, 6, 7, 9, 10, 12, 13, 15, 16, 20, 26, 64] as const)('accepts every slot in the %i-camera preset', (viewSize) => {
    const result = userPreferencesCamviewViewsLayout.safeParse({ ...preset, viewSize, cameras: assignments(viewSize) });
    expect(result.success).toBe(true);
  });

  it('accepts a rectangular custom grid with gaps and rejects assignments outside it', () => {
    const layout = { ...preset, viewSize: 64, grid: { rows: 3, columns: 5 }, cameras: [{ cameraId: 'camera-14', index: 14 }] };
    expect(camviewLayoutFieldsSchema.safeParse(layout).success).toBe(true);
    expect(camviewLayoutFieldsSchema.safeParse({ ...layout, cameras: [{ cameraId: 'camera-15', index: 15 }] }).success).toBe(false);
    expect(camviewLayoutFieldsSchema.safeParse({ ...layout, cameras: [] }).success).toBe(true);
  });

  it.each([0, -1, 9, 2.5])('rejects invalid custom dimensions (%s)', (dimension) => {
    const layout = { ...preset, viewSize: 64, cameras: [] };
    expect(camviewLayoutFieldsSchema.safeParse({ ...layout, grid: { rows: dimension, columns: 2 } }).success).toBe(false);
    expect(camviewLayoutFieldsSchema.safeParse({ ...layout, grid: { rows: 2, columns: dimension } }).success).toBe(false);
  });

  it('rejects unsupported presets, duplicate assignments, and excess slots', () => {
    const layout = { ...preset, viewSize: 64 };
    expect(camviewLayoutFieldsSchema.safeParse({ ...layout, viewSize: 65, cameras: [] }).success).toBe(false);
    expect(camviewLayoutFieldsSchema.safeParse({ ...layout, cameras: assignments(65) }).success).toBe(false);
    expect(camviewLayoutFieldsSchema.safeParse({ ...layout, cameras: [{ cameraId: 'a', index: 1 }, { cameraId: 'b', index: 1 }] }).success).toBe(false);
    expect(camviewLayoutFieldsSchema.safeParse({ ...layout, cameras: [{ cameraId: 'a', index: 1 }, { cameraId: 'a', index: 2 }] }).success).toBe(false);
  });

  it('accepts an 8 × 8 custom layout and requires the 64-slot layout type for custom dimensions', () => {
    const grid = { rows: 8, columns: 8 };
    expect(camviewLayoutFieldsSchema.safeParse({ ...preset, viewSize: 64, grid, cameras: assignments(64) }).success).toBe(true);
    expect(camviewLayoutFieldsSchema.safeParse({ ...preset, viewSize: 26, grid, cameras: [] }).success).toBe(false);
    expect(camviewLayoutFieldsSchema.safeParse({ ...preset, viewSize: 64, grid, type: 'dnd', cameras: [] }).success).toBe(false);
  });

  it.each([-1, 1.5, 64])('rejects invalid slot indexes (%s)', (index) => {
    const layout = { ...preset, viewSize: 64, cameras: [{ cameraId: 'a', index }] };
    expect(camviewLayoutFieldsSchema.safeParse(layout).success).toBe(false);
  });

  it('requires a layout resize to account for existing assignments when applying a partial patch', () => {
    const layout = { ...preset, viewSize: 64, grid: { rows: 8, columns: 8 }, cameras: assignments(64) };
    const patch = patchPreferencesCamviewViewsLayout.parse({ grid: { rows: 2, columns: 3 } });
    expect(camviewLayoutFieldsSchema.safeParse({ ...layout, ...patch }).success).toBe(false);

    const resize = patchPreferencesCamviewViewsLayout.parse({ viewSize: 4, grid: null, cameras: assignments(4) });
    expect(camviewLayoutFieldsSchema.safeParse({ ...layout, ...resize }).success).toBe(true);
  });

  it('round-trips legacy layouts and new grid dimensions through the user record schema', () => {
    const legacy = { _id: 'legacy', ...preset, viewSize: 26, cameras: [{ cameraId: 'entrance', index: 25, x: 3, y: 4, colSpan: 2, rowSpan: 3 }] };
    const legacyDnd = { _id: 'dnd', name: 'Drag and drop', type: 'dnd', viewSize: 1, cameras: assignments(4) };
    const custom = { _id: 'custom', ...preset, viewSize: 64, grid: { rows: 2, columns: 3 }, cameras: assignments(6) };
    const views = [legacy, legacyDnd, custom];
    const stored = dbUserSchema.parse({
      _id: 'user', username: 'user', password: 'hash', role: 'user', preferences: { camview: { views } },
    });
    expect(stored.preferences.camview.views).toEqual(views);
  });
});

describe('Camview slot editing', () => {
  it('assigns, swaps, moves and removes cameras without duplicates', () => {
    const first = { _id: 'first', name: 'First' } as DBCamera;
    const second = { _id: 'second', name: 'Second' } as DBCamera;
    const slots: CardState[] = Array.from({ length: 64 }, (_, index) => ({ accept: 'camera', index }));
    const placed = () => slots.flatMap((slot) => slot.lastDroppedCamera ? [[slot.index, slot.lastDroppedCamera._id]] : []);

    assignCameraToSlot(slots, 0, first);
    assignCameraToSlot(slots, 63, second);
    expect(placed()).toEqual([[0, 'first'], [63, 'second']]);
    assignCameraToSlot(slots, 0, second);
    expect(placed()).toEqual([[0, 'second'], [63, 'first']]);
    assignCameraToSlot(slots, 8, first);
    assignCameraToSlot(slots, 64, second);
    expect(placed()).toEqual([[0, 'second'], [8, 'first']]);
    assignCameraToSlot(slots, 0);
    expect(placed()).toEqual([[8, 'first']]);
  });
});

describe('Camview fixed-grid rearrangement', () => {
  const saved = [{ cameraId: 'a', index: 0 }, { cameraId: 'b', index: 14 }];

  it('moves a camera into an empty slot and keeps the saved assignments intact until commit', () => {
    expect(swapCameraSlots(saved, 0, 63, 64)).toEqual([{ cameraId: 'b', index: 14 }, { cameraId: 'a', index: 63 }]);
    expect(saved[0]).toEqual({ cameraId: 'a', index: 0 });
  });

  it('swaps two occupied slots within a custom grid', () => {
    expect(swapCameraSlots(saved, 0, 14, 15)).toEqual([{ cameraId: 'b', index: 0 }, { cameraId: 'a', index: 14 }]);
  });

  it('ignores invalid moves and empty sources', () => {
    expect(swapCameraSlots(saved, 0, 15, 15)).toBe(saved);
    expect(swapCameraSlots(saved, 2, 3, 15)).toBe(saved);
    expect(swapCameraSlots(saved, 14, 14, 15)).toBe(saved);
  });
});
