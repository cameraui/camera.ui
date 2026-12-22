import type { CuiCameraCardModels, CuiCameraCardProps } from '@/components/CuiCameraCard/types.js';
import type { CameraActivity } from '@/components/CuiFloorplan/utils.js';
import type { CameraActivityMode } from '@camera.ui/sdk';
import type { CamviewTileFrame, DBCamera, DBCamviewLayoutCamera, DBCamviewViewSize, DBHomeCameraFollow } from '@shared/types';

export const MAX_TILE_CAMERAS = 32;
export const MAX_VIEW_TILES = 64;

export interface GsLayoutItem {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CardState {
  accept: 'camera';
  index: number;
  removed?: boolean;
  lastDroppedCamera?: DBCamera;
  colSpan?: number;
  rowSpan?: number;
  x?: number;
  y?: number;
  activityMode?: CameraActivityMode;
  snapshotInterval?: number;
  group?: DBCamera[];
  rotate?: number;
  follow?: DBHomeCameraFollow;
}

export type TilePatch = Partial<Pick<CardState, 'activityMode' | 'snapshotInterval' | 'group' | 'rotate' | 'follow'>>;

export interface ViewDnDCardProps {
  camera?: DBCamera;
  activityMode?: CameraActivityMode;
  snapshotInterval?: number;
  group?: DBCamera[];
  rotate?: number;
  follow?: DBHomeCameraFollow;
  activity?: Map<string, CameraActivity>;
  holdGroup?: boolean;
  selecting?: boolean;
  selected?: boolean;
  cameras: DBCamera[];
  droppedCameras: DBCamera[];
  mode: 'normal' | 'edit' | 'rearrange';
  cameraCardProps?: Omit<CuiCameraCardProps, 'cameraInfo'>;
  cameraCardModels?: CuiCameraCardModels;
}

export interface ViewDnDCardEmits {
  (e: 'drop', camera: DBCamera): void;
  (e: 'removePlace'): void;
  (e: 'update', patch: TilePatch): void;
  (e: 'select'): void;
  (e: 'remove', camera: DBCamera): void;
  (e: 'expand', camera: DBCamera, expanded: boolean): void;
  (e: 'fullscreen', camera: DBCamera, active: boolean): void;
}

export interface ViewDnDPanelProps {
  cameras: DBCamera[];
  droppedCameras: DBCamera[];
  canFill: boolean;
  canAddPlace: boolean;
  floating: boolean;
  right: number;
  top: number;
}

export interface ViewDnDPanelEmits {
  (e: 'changeViewSize'): void;
  (e: 'fitAspect'): void;
  (e: 'fill'): void;
  (e: 'clear'): void;
  (e: 'add', camera: DBCamera): void;
  (e: 'addPlace'): void;
  (e: 'dragStart', camera?: DBCamera): void;
  (e: 'dragEnd'): void;
}

export interface CuiCameraViewDnDProps {
  cameras: DBCamera[];
  viewSize?: DBCamviewViewSize;
  cards: CardState[];
  editMode?: boolean;
  editable?: boolean;
  rearrangeMode?: boolean;
  canFill?: boolean;
  selecting?: boolean;
  selectedIds?: Set<string>;
  cameraCardProps: Omit<CuiCameraCardProps, 'cameraInfo'>;
  cameraCardModels?: CuiCameraCardModels;
  fullscreenInsetBottom?: string;
  scrollEnd?: string;
  holdGroups?: boolean;
}

export interface CuiCameraViewDnDEmits {
  (e: 'drop', index: number, camera: DBCamera): void;
  (e: 'update', index: number, patch: TilePatch): void;
  (e: 'select', camera: DBCamera): void;
  (e: 'remove', camera: DBCamera): void;
  (e: 'changeViewSize'): void;
  (e: 'fill'): void;
  (e: 'clear'): void;
  (e: 'expand', camera: DBCamera, expanded: boolean): void;
  (e: 'fullscreen', camera: DBCamera, active: boolean): void;
  (e: 'rearrange', cameras: DBCamviewLayoutCamera[]): void;
  (e: 'layout', frames: CamviewTileFrame[]): void;
  (e: 'add', camera: DBCamera, frame?: GsLayoutItem): void;
  (e: 'addPlace', frame?: GsLayoutItem): void;
  (e: 'edit'): void;
  (e: 'removePlace', index: number): void;
  (e: 'removeEmpty'): void;
}

type NativeType = null | undefined | number | string | boolean | symbol | ((...args: any[]) => any);
type InferDefault<P, T> = ((props: P) => T & {}) | (T extends NativeType ? T : never);
type InferDefaults<T> = {
  [K in keyof T]?: InferDefault<T, T[K]>;
};

export const CUI_CAMERA_VIEW_DND_DEFAULTS: InferDefaults<CuiCameraViewDnDProps> = {
  editMode: false,
  editable: false,
  rearrangeMode: false,
  canFill: false,
  selecting: false,
  holdGroups: false,
  viewSize: 1,
};

export interface ViewGridInfo {
  cols: number;
  rows: number;
}

// smallest scale that keeps 16:9, 8:3, 4:3 and 1:1 cells exact
export const GRID_SCALE = 16;

const BASE_GRID_INFO: Record<number, ViewGridInfo> = {
  1: { cols: 1, rows: 1 },
  4: { cols: 2, rows: 2 },
  6: { cols: 3, rows: 3 },
  7: { cols: 4, rows: 4 },
  9: { cols: 3, rows: 3 },
  10: { cols: 4, rows: 4 },
  12: { cols: 6, rows: 6 },
  13: { cols: 4, rows: 4 },
  15: { cols: 12, rows: 12 },
  16: { cols: 4, rows: 4 },
  20: { cols: 6, rows: 6 },
  26: { cols: 12, rows: 12 },
  32: { cols: 8, rows: 8 },
  40: { cols: 8, rows: 8 },
  46: { cols: 7, rows: 7 },
  52: { cols: 8, rows: 8 },
  58: { cols: 8, rows: 8 },
  64: { cols: 8, rows: 8 },
};

export const VIEW_GRID_INFO: Record<number, ViewGridInfo> = Object.fromEntries(
  Object.entries(BASE_GRID_INFO).map(([k, v]) => [k, { cols: v.cols * GRID_SCALE, rows: v.rows * GRID_SCALE }]),
);

const scaleLayout = (items: GsLayoutItem[]): GsLayoutItem[] => items.map((i) => ({ x: i.x * GRID_SCALE, y: i.y * GRID_SCALE, w: i.w * GRID_SCALE, h: i.h * GRID_SCALE }));

type LargeTile = [x: number, y: number, size: number];

function gridLayout(side: number, large: LargeTile[] = []): GsLayoutItem[] {
  const covered = new Set<number>();
  for (const [x, y, size] of large) {
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) covered.add((y + dy) * side + x + dx);
    }
  }

  const items: GsLayoutItem[] = [];
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const tile = large.find(([lx, ly]) => lx === x && ly === y);
      if (tile) items.push({ x, y, w: tile[2], h: tile[2] });
      else if (!covered.has(y * side + x)) items.push({ x, y, w: 1, h: 1 });
    }
  }
  return items;
}

const BASE_LAYOUTS: Record<number, GsLayoutItem[]> = {
  1: [{ x: 0, y: 0, w: 1, h: 1 }],
  4: gridLayout(2),
  6: [
    { x: 0, y: 0, w: 2, h: 2 },
    { x: 2, y: 0, w: 1, h: 1 },
    { x: 2, y: 1, w: 1, h: 1 },
    { x: 0, y: 2, w: 1, h: 1 },
    { x: 1, y: 2, w: 1, h: 1 },
    { x: 2, y: 2, w: 1, h: 1 },
  ],
  7: [
    { x: 0, y: 0, w: 2, h: 2 },
    { x: 2, y: 0, w: 2, h: 2 },
    { x: 0, y: 2, w: 2, h: 2 },
    { x: 2, y: 2, w: 1, h: 1 },
    { x: 3, y: 2, w: 1, h: 1 },
    { x: 2, y: 3, w: 1, h: 1 },
    { x: 3, y: 3, w: 1, h: 1 },
  ],
  9: gridLayout(3),
  10: [
    { x: 0, y: 0, w: 2, h: 2 },
    { x: 0, y: 2, w: 2, h: 2 },
    { x: 2, y: 0, w: 1, h: 1 },
    { x: 3, y: 0, w: 1, h: 1 },
    { x: 2, y: 1, w: 1, h: 1 },
    { x: 3, y: 1, w: 1, h: 1 },
    { x: 2, y: 2, w: 1, h: 1 },
    { x: 3, y: 2, w: 1, h: 1 },
    { x: 2, y: 3, w: 1, h: 1 },
    { x: 3, y: 3, w: 1, h: 1 },
  ],
  12: [
    { x: 0, y: 0, w: 3, h: 3 },
    { x: 3, y: 0, w: 3, h: 3 },
    { x: 0, y: 3, w: 3, h: 3 },
    { x: 3, y: 3, w: 1, h: 1 },
    { x: 4, y: 3, w: 1, h: 1 },
    { x: 5, y: 3, w: 1, h: 1 },
    { x: 3, y: 4, w: 1, h: 1 },
    { x: 4, y: 4, w: 1, h: 1 },
    { x: 5, y: 4, w: 1, h: 1 },
    { x: 3, y: 5, w: 1, h: 1 },
    { x: 4, y: 5, w: 1, h: 1 },
    { x: 5, y: 5, w: 1, h: 1 },
  ],
  13: [
    { x: 0, y: 0, w: 2, h: 2 },
    { x: 2, y: 0, w: 1, h: 1 },
    { x: 3, y: 0, w: 1, h: 1 },
    { x: 2, y: 1, w: 1, h: 1 },
    { x: 3, y: 1, w: 1, h: 1 },
    { x: 0, y: 2, w: 1, h: 1 },
    { x: 1, y: 2, w: 1, h: 1 },
    { x: 2, y: 2, w: 1, h: 1 },
    { x: 3, y: 2, w: 1, h: 1 },
    { x: 0, y: 3, w: 1, h: 1 },
    { x: 1, y: 3, w: 1, h: 1 },
    { x: 2, y: 3, w: 1, h: 1 },
    { x: 3, y: 3, w: 1, h: 1 },
  ],
  15: [
    { x: 0, y: 0, w: 6, h: 6 },
    { x: 6, y: 0, w: 6, h: 6 },
    { x: 0, y: 6, w: 3, h: 3 },
    { x: 3, y: 6, w: 3, h: 3 },
    { x: 0, y: 9, w: 3, h: 3 },
    { x: 3, y: 9, w: 3, h: 3 },
    { x: 6, y: 6, w: 2, h: 2 },
    { x: 8, y: 6, w: 2, h: 2 },
    { x: 10, y: 6, w: 2, h: 2 },
    { x: 6, y: 8, w: 2, h: 2 },
    { x: 8, y: 8, w: 2, h: 2 },
    { x: 10, y: 8, w: 2, h: 2 },
    { x: 6, y: 10, w: 2, h: 2 },
    { x: 8, y: 10, w: 2, h: 2 },
    { x: 10, y: 10, w: 2, h: 2 },
  ],
  16: gridLayout(4),
  20: [
    { x: 0, y: 0, w: 3, h: 3 },
    { x: 0, y: 3, w: 3, h: 3 },
    { x: 3, y: 0, w: 1, h: 1 },
    { x: 4, y: 0, w: 1, h: 1 },
    { x: 5, y: 0, w: 1, h: 1 },
    { x: 3, y: 1, w: 1, h: 1 },
    { x: 4, y: 1, w: 1, h: 1 },
    { x: 5, y: 1, w: 1, h: 1 },
    { x: 3, y: 2, w: 1, h: 1 },
    { x: 4, y: 2, w: 1, h: 1 },
    { x: 5, y: 2, w: 1, h: 1 },
    { x: 3, y: 3, w: 1, h: 1 },
    { x: 4, y: 3, w: 1, h: 1 },
    { x: 5, y: 3, w: 1, h: 1 },
    { x: 3, y: 4, w: 1, h: 1 },
    { x: 4, y: 4, w: 1, h: 1 },
    { x: 5, y: 4, w: 1, h: 1 },
    { x: 3, y: 5, w: 1, h: 1 },
    { x: 4, y: 5, w: 1, h: 1 },
    { x: 5, y: 5, w: 1, h: 1 },
  ],
  26: [
    { x: 0, y: 0, w: 3, h: 3 },
    { x: 3, y: 0, w: 3, h: 3 },
    { x: 0, y: 3, w: 3, h: 3 },
    { x: 3, y: 3, w: 3, h: 3 },
    { x: 6, y: 0, w: 2, h: 2 },
    { x: 8, y: 0, w: 2, h: 2 },
    { x: 10, y: 0, w: 2, h: 2 },
    { x: 6, y: 2, w: 2, h: 2 },
    { x: 8, y: 2, w: 2, h: 2 },
    { x: 10, y: 2, w: 2, h: 2 },
    { x: 6, y: 4, w: 2, h: 2 },
    { x: 8, y: 4, w: 2, h: 2 },
    { x: 10, y: 4, w: 2, h: 2 },
    { x: 0, y: 6, w: 2, h: 2 },
    { x: 2, y: 6, w: 2, h: 2 },
    { x: 4, y: 6, w: 2, h: 2 },
    { x: 0, y: 8, w: 2, h: 2 },
    { x: 2, y: 8, w: 2, h: 2 },
    { x: 4, y: 8, w: 2, h: 2 },
    { x: 0, y: 10, w: 2, h: 2 },
    { x: 2, y: 10, w: 2, h: 2 },
    { x: 4, y: 10, w: 2, h: 2 },
    { x: 6, y: 6, w: 3, h: 3 },
    { x: 9, y: 6, w: 3, h: 3 },
    { x: 6, y: 9, w: 3, h: 3 },
    { x: 9, y: 9, w: 3, h: 3 },
  ],
  32: gridLayout(8, [
    [0, 0, 3],
    [3, 0, 3],
    [0, 3, 3],
    [3, 3, 3],
  ]),
  40: gridLayout(8, [
    [0, 0, 2],
    [2, 0, 2],
    [0, 2, 2],
    [2, 2, 2],
    [4, 4, 2],
    [6, 4, 2],
    [4, 6, 2],
    [6, 6, 2],
  ]),
  46: gridLayout(7, [[0, 0, 2]]),
  52: gridLayout(8, [
    [0, 0, 2],
    [2, 0, 2],
    [0, 2, 2],
    [2, 2, 2],
  ]),
  58: gridLayout(8, [
    [0, 0, 2],
    [0, 2, 2],
  ]),
  64: gridLayout(8),
};

export const DEFAULT_LAYOUTS: Record<number, GsLayoutItem[]> = Object.fromEntries(Object.entries(BASE_LAYOUTS).map(([k, items]) => [k, scaleLayout(items)]));
