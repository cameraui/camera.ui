import { DEFAULT_LAYOUTS, GRID_SCALE, MAX_VIEW_TILES, VIEW_GRID_INFO } from './types.js';

import type { CamviewLayoutOverride, CamviewTileFrame, DBCamera, DBCamviewLayout } from '@shared/types';
import type { CardState, GsLayoutItem } from './types.js';

export type TileContent = Pick<CardState, 'lastDroppedCamera' | 'activityMode' | 'snapshotInterval' | 'group' | 'rotate' | 'follow'>;

export interface StoredTiles {
  frames?: CamviewTileFrame[];
  overrides?: CamviewLayoutOverride[];
}

export function tileOf(card: Partial<CardState>): TileContent {
  return {
    lastDroppedCamera: card.lastDroppedCamera,
    activityMode: card.activityMode,
    snapshotInterval: card.snapshotInterval,
    group: card.group,
    rotate: card.rotate,
    follow: card.follow,
  };
}

export function tileCameras(camera: DBCamera | undefined, group: DBCamera[] | undefined): DBCamera[] {
  return camera ? [camera, ...(group ?? [])] : [];
}

export function frameOf(card: CardState): GsLayoutItem {
  return { x: card.x ?? 0, y: card.y ?? card.index, w: card.colSpan ?? 1, h: card.rowSpan ?? 1 };
}

export function framesOf(cards: CardState[]): CamviewTileFrame[] {
  return cards.filter((card) => !card.removed).map((card) => ({ index: card.index, ...frameOf(card) }));
}

export function overlaps(a: GsLayoutItem, b: GsLayoutItem): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function smallestFrame(frames: GsLayoutItem[]): GsLayoutItem | undefined {
  return frames.reduce<GsLayoutItem | undefined>((small, frame) => (!small || frame.w * frame.h < small.w * small.h ? frame : small), undefined);
}

export function freeFrame(taken: GsLayoutItem[], size: Pick<GsLayoutItem, 'w' | 'h'>, cols: number): GsLayoutItem {
  const w = Math.min(size.w, cols);
  for (let y = 0; ; y++) {
    for (let x = 0; x + w <= cols; x++) {
      const frame = { x, y, w, h: size.h };
      if (!taken.some((other) => overlaps(frame, other))) return frame;
    }
  }
}

export function arrangeTiles(
  start: Map<string, GsLayoutItem>,
  id: string,
  at: Pick<GsLayoutItem, 'x' | 'y'>,
  spot?: GsLayoutItem,
): Map<string, GsLayoutItem> | undefined {
  const own = start.get(id);
  if (!own) return undefined;
  const others = [...start].filter(([key]) => key !== id);
  const [over, frame] = others.find(([, other]) => holds(other, at)) ?? [];
  if (over && frame) return new Map(start).set(id, frame).set(over, own);
  if (spot && !others.some(([, other]) => overlaps(other, spot))) return new Map(start).set(id, spot);
  return holds(own, at) ? start : undefined;
}

export function addSpot(at: Pick<GsLayoutItem, 'x' | 'y'>, taken: GsLayoutItem[], cols: number, rows: number): GsLayoutItem | undefined {
  if (taken.length >= MAX_VIEW_TILES) return undefined;
  const size = smallestFrame(taken) ?? { w: GRID_SCALE, h: GRID_SCALE };
  const w = Math.min(size.w, cols);
  const h = Math.min(size.h, rows);
  const cell = { x: Math.floor(at.x), y: Math.floor(at.y) };
  const centered = { x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2) };
  let best: GsLayoutItem | undefined;
  let bestDistance = Infinity;
  for (let y = Math.max(0, cell.y - h + 1); y <= Math.min(cell.y, rows - h); y++) {
    for (let x = Math.max(0, cell.x - w + 1); x <= Math.min(cell.x, cols - w); x++) {
      const frame = { x, y, w, h };
      const distance = Math.abs(x - centered.x) + Math.abs(y - centered.y);
      if (distance >= bestDistance || taken.some((other) => overlaps(frame, other))) continue;
      best = frame;
      bestDistance = distance;
    }
  }
  return best;
}

export function isTemplate(cards: CardState[], size: number, mobile: boolean): boolean {
  const defaults = DEFAULT_LAYOUTS[size] ?? [];
  return cards.every((card) => {
    if (card.removed) return false;
    if (mobile) return card.y === card.index;
    const frame = defaults[card.index];
    return frame !== undefined && frame.x === card.x && frame.y === card.y && frame.w === card.colSpan && frame.h === card.rowSpan;
  });
}

export function placeCards(cards: CardState[], size: number, { frames, overrides }: StoredTiles, mobile: boolean): void {
  const saved = new Map(frames?.map((frame) => [frame.index, frame]));
  const moved = new Map(overrides?.map((override) => [override.index, override]));
  const defaults = DEFAULT_LAYOUTS[size] ?? [];
  const taken: GsLayoutItem[] = [];
  const homeless: CardState[] = [];

  const frameFor = (card: CardState): GsLayoutItem | undefined => {
    const stored = frames ? saved.get(card.index) : moved.get(card.index);
    if (stored) return stored;
    if (frames && !card.lastDroppedCamera) return undefined;
    return mobile ? { x: 0, y: card.index, w: 1, h: 1 } : defaults[card.index];
  };

  for (const card of cards) {
    card.removed = undefined;
    const frame = frameFor(card);
    if (!card.lastDroppedCamera) continue;
    if (frame) {
      setFrame(card, frame, mobile);
      taken.push(frameOf(card));
    } else {
      homeless.push(card);
    }
  }

  const empty: CardState[] = [];
  for (const card of cards) {
    if (card.lastDroppedCamera) continue;
    const frame = frameFor(card);
    const blocked = !mobile && !frames && frame !== undefined && taken.some((other) => overlaps(frame, other));
    if (frame && !blocked) {
      setFrame(card, frame, mobile);
      empty.push(card);
    } else {
      card.removed = true;
    }
  }

  taken.push(...empty.map(frameOf));
  const tileSize = smallestFrame(taken) ?? { w: GRID_SCALE, h: GRID_SCALE };
  const cols = VIEW_GRID_INFO[size]?.cols ?? GRID_SCALE;
  for (const card of homeless) {
    const place = empty.shift();
    if (place) place.removed = true;
    const frame = place ? frameOf(place) : mobile ? { x: 0, y: Math.max(-1, ...taken.map((other) => other.y)) + 1, w: 1, h: 1 } : freeFrame(taken, tileSize, cols);
    setFrame(card, frame, mobile);
    if (!place) taken.push(frame);
  }
}

export function viewCards(size: number, view: DBCamviewLayout | undefined, cameras: DBCamera[], stored: StoredTiles, mobile: boolean): CardState[] {
  const byId = new Map(cameras.map((camera) => [camera._id, camera]));
  const tiles = view?.cameras ?? [];
  const count = Math.max(size, ...tiles.map((tile) => tile.index + 1), ...(stored.frames ?? []).map((frame) => frame.index + 1));
  const cards: CardState[] = Array.from({ length: count }, (_, index) => ({ accept: 'camera', index }));

  for (const tile of tiles) {
    const card = cards[tile.index];
    // a removed camera hands the tile to the next one in its group
    const [camera, ...group] = [tile.cameraId, ...(tile.group ?? [])].flatMap((id) => byId.get(id) ?? []);
    Object.assign(card, tileOf({ ...tile, lastDroppedCamera: camera, group: group.length ? group : undefined }));
  }

  const overrides = stored.overrides?.filter((override) => !override.cameraId || byId.has(override.cameraId));
  placeCards(cards, size, { frames: stored.frames, overrides }, mobile);
  return cards;
}

export function templateCards(cards: CardState[], size: number, mobile: boolean): CardState[] {
  const next = viewCards(size, undefined, [], {}, mobile);
  const placed = cards.filter((card) => card.lastDroppedCamera).sort((a, b) => (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0));
  placed.slice(0, size).forEach((card, i) => Object.assign(next[i], tileOf(card)));
  return next;
}

function holds(frame: GsLayoutItem, at: Pick<GsLayoutItem, 'x' | 'y'>): boolean {
  return at.x >= frame.x && at.x < frame.x + frame.w && at.y >= frame.y && at.y < frame.y + frame.h;
}

function setFrame(card: CardState, frame: GsLayoutItem, mobile: boolean): void {
  Object.assign(card, mobile ? { x: 0, y: frame.y, colSpan: 1, rowSpan: 1 } : { x: frame.x, y: frame.y, colSpan: frame.w, rowSpan: frame.h });
}
