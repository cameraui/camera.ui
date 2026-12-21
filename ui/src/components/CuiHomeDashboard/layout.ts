import { HOME_BREAKPOINTS, HOME_COLUMNS } from '@shared/types';

import type { SensorTileSize } from '@/components/CuiSensorTile/types.js';
import type { DBHomeBreakpoint, DBHomeProfile, DBHomeProfileRule, DBHomeWidget, DBHomeWidgetKind, DBHomeWidgetPosition } from '@shared/types';
import type { HomeArrangeItem, HomeCellPosition, HomeCellSize, HomePlacement, HomeSize, HomeSizeLabel, HomeSizeOption, HomeSizeRange, HomeWidgetSpec } from './types.js';

type HomeLayout = Map<string, DBHomeWidgetPosition>;
type HomeHomes = Map<string, HomeCellPosition>;

export const DOCK_CLEARANCE = 'calc(var(--cui-bottom-bar) + var(--cui-bottom-gap) + 5.5rem)';

const MIN_WIDTH: Record<DBHomeBreakpoint, number> = {
  '9xl': 7024,
  '8xl': 6384,
  '7xl': 5744,
  '6xl': 5104,
  '5xl': 4464,
  '4xl': 3824,
  '3xl': 3184,
  '2xl': 2544,
  xl: 1500,
  lg: 1000,
  md: 600,
  sm: 0,
};
const MAX_COLUMNS = HOME_COLUMNS['9xl'];

const TILE_SIZES = {
  mini: sized('mini', [1, 1]),
  row2: sized('row', [2, 1]),
  row3: sized('row', [3, 1]),
  row4: sized('row', [4, 1]),
  tile: sized('tile', [2, 2]),
  flat3: sized('widget', [3, 2]),
  flat4: sized('widget', [4, 2]),
  widget: sized('widget', [3, 3]),
  wide: sized('widget', [4, 3]),
  large: sized('large', [4, 4]),
};

const TILE_RANGE: HomeSizeRange = { w: [1, 4], h: [1, 4] };

export const HOME_SPECS = {
  camera: {
    initial: 'medium',
    sizes: {
      small: sized('small', [3, 2], [3, 2], [2, 2]),
      medium: sized('medium', [4, 3]),
      large: sized('large', [6, 5], [6, 5], [4, 3], [8, 6]),
      full: fullWidth([12, 9], [8, 6], [4, 3], [16, 10]),
    },
    // 30 rows: the full width at 48 columns
    range: { w: [2, MAX_COLUMNS], h: [2, 30] },
  },
  notes: {
    initial: 'medium',
    sizes: { small: sized('small', [4, 2]), medium: sized('medium', [4, 3]), large: sized('large', [6, 4], [8, 4], [4, 4]) },
    range: { w: [2, MAX_COLUMNS], h: [1, 8] },
  },
  events: {
    initial: 'largeTall',
    sizes: {
      small: sized('small', [4, 2]),
      medium: sized('medium', [6, 2], [6, 2], [4, 2]),
      large: sized('large', [8, 2], [8, 2], [4, 2]),
      full: fullWidth([12, 2], [8, 2], [4, 2], [16, 2], true),
      smallTall: sized('small', [4, 3]),
      mediumTall: sized('medium', [6, 3], [6, 3], [4, 3]),
      largeTall: sized('large', [8, 3], [8, 3], [4, 3]),
      fullTall: fullWidth([12, 3], [8, 3], [4, 3], [16, 3], true),
    },
    range: { w: [2, MAX_COLUMNS], h: [2, 3] },
  },
  smallTile: { initial: 'row2', sizes: TILE_SIZES, range: TILE_RANGE },
  mediumTile: { initial: 'tile', sizes: TILE_SIZES, range: TILE_RANGE },
  lights: {
    initial: 'tile',
    sizes: { row2: TILE_SIZES.row2, tile: TILE_SIZES.tile, flat3: TILE_SIZES.flat3, flat4: TILE_SIZES.flat4, widget: TILE_SIZES.widget, wide: TILE_SIZES.wide },
    range: { w: [2, 4], h: [1, 4] },
  },
  group: {
    initial: 'flat4',
    sizes: { tile: TILE_SIZES.tile, flat3: TILE_SIZES.flat3, flat4: TILE_SIZES.flat4, widget: TILE_SIZES.widget, wide: TILE_SIZES.wide, large: TILE_SIZES.large },
    range: { w: [2, 8], h: [2, 6] },
  },
  automation: {
    initial: 'row2',
    sizes: { row2: TILE_SIZES.row2, row3: TILE_SIZES.row3, tile: TILE_SIZES.tile, flat3: TILE_SIZES.flat3, flat4: TILE_SIZES.flat4 },
    range: { w: [2, 4], h: [1, 2] },
  },
  clock: {
    initial: 'tile',
    sizes: { row2: TILE_SIZES.row2, tile: TILE_SIZES.tile, flat4: TILE_SIZES.flat4, wide: TILE_SIZES.wide, broad: sized('widget', [6, 3], [6, 3], [4, 3]) },
    range: { w: [2, 6], h: [1, 3] },
  },
  action: {
    initial: 'row2',
    sizes: { row2: TILE_SIZES.row2, row3: TILE_SIZES.row3, tile: TILE_SIZES.tile, flat3: TILE_SIZES.flat3, flat4: TILE_SIZES.flat4 },
    range: { w: [2, 4], h: [1, 2] },
  },
  actionGroup: {
    initial: 'flat4',
    sizes: { tile: TILE_SIZES.tile, flat3: TILE_SIZES.flat3, flat4: TILE_SIZES.flat4, wide: TILE_SIZES.wide, broad: sized('widget', [6, 3], [6, 3], [4, 4]) },
    range: { w: [2, 6], h: [2, 4] },
  },
  floorplan: {
    initial: 'large',
    sizes: {
      medium: sized('medium', [6, 4], [6, 4], [4, 3]),
      large: sized('large', [8, 5], [8, 5], [4, 4]),
      full: fullWidth([12, 7], [8, 5], [4, 4], [16, 9]),
    },
    // 27 rows: the full width at 48 columns
    range: { w: [3, MAX_COLUMNS], h: [2, 27] },
  },
} satisfies Record<string, HomeWidgetSpec>;

export function skeletonLayout(cols: number, rows: number): DBHomeWidgetPosition[] {
  const positions: DBHomeWidgetPosition[] = [];
  const big = Math.min(4, cols);
  // a row of camera blocks and two rows of small tiles take turns, like a page that has both
  for (let y = 0, band = 0; y < rows; band++) {
    const [w, h, lines] = band % 2 ? [2, 1, 2] : [big, 3, 1];
    for (let line = 0; line < lines; line++, y += h) {
      for (let x = 0; x + w <= cols; x += w) positions.push({ x, y, w, h });
    }
  }
  return positions.filter((position) => position.y < rows);
}

export function initialSize(spec: HomeWidgetSpec, bp: DBHomeBreakpoint): HomeCellSize {
  return spec.sizes[spec.initial]!.cells[bp];
}

export function homeBreakpoint(width: number): DBHomeBreakpoint {
  return HOME_BREAKPOINTS.find((bp) => width >= MIN_WIDTH[bp]) ?? 'sm';
}

export function homeGap(bp: DBHomeBreakpoint): number {
  return bp === 'sm' ? 12 : 16;
}

export function matchingProfile(profiles: DBHomeProfile[], width: number, height: number): DBHomeProfile | undefined {
  return profiles.slice(1).find((profile) => profile.rule && fits(profile.rule, width, height)) ?? profiles[0];
}

export function tileSizeFor({ w, h }: HomeCellSize): SensorTileSize {
  if (w === 1) return 'mini';
  if (h === 1) return 'small';
  if (w >= 4 && h >= 4) return 'large';
  return w === 2 && h === 2 ? 'medium' : 'widget';
}

export function sizeOptions(spec: HomeWidgetSpec, bp: DBHomeBreakpoint): HomeSizeOption[] {
  const options: HomeSizeOption[] = [];
  for (const [name, { label, cells }] of Object.entries(spec.sizes)) {
    const size = cells[bp];
    // sizes that look the same at this width are offered once
    if (!options.some((option) => option.size.w === size.w && option.size.h === size.h)) options.push({ name, label, size });
  }
  return options;
}

export function nearestSize(options: HomeSizeOption[], { w, h }: HomeCellSize): HomeSizeOption {
  const distance = ({ size }: HomeSizeOption) => Math.abs(size.w - w) + Math.abs(size.h - h);
  return options.reduce((best, option) => (distance(option) < distance(best) ? option : best));
}

export function fitRange({ w, h }: HomeCellSize, range: HomeSizeRange): HomeCellSize {
  return { w: Math.min(Math.max(w, range.w[0]), range.w[1]), h: Math.min(Math.max(h, range.h[0]), range.h[1]) };
}

export function placeWidgets(entries: HomePlacement[], size: DBHomeBreakpoint | undefined, bp: DBHomeBreakpoint): Map<string, DBHomeWidgetPosition> {
  const placed = new Map<string, DBHomeWidgetPosition>();
  const loose: HomePlacement[] = [];
  for (const entry of entries) {
    const stored = size === bp ? entry.widget.layout : undefined;
    if (stored) placed.set(entry.widget.id, stored);
    else loose.push(entry);
  }
  for (const entry of readingOrder(loose)) placed.set(entry.widget.id, freeSpot(placed.values(), sizeAt(entry, size, bp), HOME_COLUMNS[bp]));

  return placed;
}

export function freeSpot(taken: Iterable<DBHomeWidgetPosition>, { w, h }: HomeCellSize, cols: number): DBHomeWidgetPosition {
  const cells = new Set<string>();
  for (const position of taken) {
    for (let y = position.y; y < position.y + position.h; y++) {
      for (let x = position.x; x < position.x + position.w; x++) cells.add(`${x}:${y}`);
    }
  }

  const free = (x: number, y: number) => {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) if (cells.has(`${x + dx}:${y + dy}`)) return false;
    }
    return true;
  };

  for (let y = 0; ; y++) {
    for (let x = 0; x + w <= cols; x++) if (free(x, y)) return { x, y, w, h };
  }
}

const ARRANGE_RANK: Record<DBHomeWidgetKind, number> = {
  clock: 0,
  notes: 0,
  camera: 1,
  floorplan: 2,
  events: 3,
  lights: 4,
  group: 4,
  action: 5,
  automation: 5,
  sensor: 6,
};

const WIDENS = new Set<DBHomeWidgetKind>(['sensor', 'lights', 'group', 'automation', 'action', 'floorplan']);

export function arrangeWidgets(items: HomeArrangeItem[], cols: number): Map<string, DBHomeWidgetPosition> {
  const ordered = [...items].sort((a, b) => ARRANGE_RANK[a.kind] - ARRANGE_RANK[b.kind] || b.w * b.h - a.w * a.h || b.h - a.h || a.y - b.y || a.x - b.x);
  const placed = new Map<string, DBHomeWidgetPosition>();
  for (const item of ordered) placed.set(item.id, freeSpot(placed.values(), { w: Math.min(item.w, cols), h: item.h }, cols));

  for (const item of ordered) {
    const spot = placed.get(item.id)!;
    const widest = Math.min(item.range?.w[1] ?? spot.w, cols);
    if (!WIDENS.has(item.kind)) continue;
    while (spot.w < widest && spot.x + spot.w < cols && isFree(placed, { ...spot, x: spot.x + spot.w, w: 1 })) spot.w++;
  }

  for (const spot of [...placed.values()].sort((a, b) => a.y - b.y || a.x - b.x)) {
    while (spot.y > 0 && isFree(placed, { ...spot, y: spot.y - 1, h: 1 }, spot)) spot.y--;
  }
  return placed;
}

export function settleLayout(before: HomeLayout, id: string, spot: DBHomeWidgetPosition, cols: number, homes: HomeHomes = new Map()): HomeLayout {
  const old = before.get(id);
  const layout = copyLayout(before);
  layout.delete(id);
  const target = { ...spot, x: Math.max(0, Math.min(spot.x, cols - spot.w)) };
  // a resize that no longer fits at its column shifts left, that is no move and swaps with nothing
  const moved = old !== undefined && old.w === target.w && old.h === target.h && (old.x !== target.x || old.y !== target.y);
  // a nudge into a neighbour slides back, anywhere else a moved widget stays where it was put
  const put = moved && !(overlaps(old, target) && [...layout.values()].some((position) => overlaps(position, target)));
  const counted = new Set<string>();
  const slid = moved && target.y === old.y && slideRow(layout, old, target, cols);

  if (moved && !slid) {
    // dropped onto one of its size it takes that place, a touching neighbour swaps with it
    const [hitId, hit] = landedOn(layout, target) ?? [];
    const twin = hit && hit.w === target.w && hit.h === target.h ? hit : undefined;
    if (twin) Object.assign(target, { x: twin.x, y: twin.y });
    if (hitId && twin && touching(twin, old)) layout.set(hitId, { ...twin, x: old.x, y: old.y });
    else if (!overlaps(old, target)) {
      rise(layout, cellsOf(before.values()));
      // what moved up into the old place from above the drop point stays in front of the widget
      for (const [key, position] of layout) if (position.y !== before.get(key)!.y && before.get(key)!.y <= target.y) counted.add(key);
    }
  }

  let shifted = true;
  while (shifted) {
    shifted = false;
    for (const [key, position] of layout) {
      if (!counted.has(key) || !overlaps(position, target)) continue;
      target.y = position.y + position.h;
      shifted = true;
    }
  }

  const taken = [target];
  for (const position of [...layout.values()].sort(byRow)) {
    while (taken.some((other) => overlaps(other, position))) position.y++;
    taken.push(position);
  }
  layout.set(id, target);
  const putAt = put ? { id, wasTaken: cellsOf([...before].filter(([key]) => key !== id).map(([, position]) => position)) } : undefined;
  // nothing leaves a hole behind, gaps that were there before stay
  rise(layout, cellsOf(before.values()), put ? new Map(homes).set(id, { x: target.x, y: target.y }) : homes, putAt);
  return layout;
}

export function dragSpot(before: HomeLayout, id: string, at: HomeCellPosition, dropped: DBHomeWidgetPosition): HomeCellPosition | undefined {
  const own = before.get(id);
  const spot = { x: dropped.x, y: Math.max(0, dropped.y) };
  const others = [...before].filter(([key]) => key !== id).map(([, position]) => position);
  const under = others.find((other) => holds(other, at));
  if (under) {
    // in its own row it goes in front of or behind that widget
    if (own && under.y === own.y) return { x: under.x < own.x ? under.x : under.x + under.w - own.w, y: under.y };
    // the widget under the dragged centre gives up its place, where the sizes differ it lines up with the nearer edge
    const [low, high] = [under.x, under.x + under.w - dropped.w].sort((a, b) => a - b);
    return { x: Math.max(0, spot.x - low <= high - spot.x ? low : high), y: under.y };
  }
  // nothing moves until the centre leaves its own place, back over it everything goes back
  if (own && holds(own, at)) return { x: own.x, y: own.y };
  if (!own || !others.some((other) => overlaps(other, { ...dropped, ...spot }))) return spot;
  // half over another one the last preview stays
  return undefined;
}

export function updateHomes(homes: HomeHomes, layout: HomeLayout, active?: string): void {
  for (const id of homes.keys()) if (!layout.has(id)) homes.delete(id);
  for (const [id, { x, y }] of layout) {
    const home = homes.get(id);
    // a home is where the widget was put or moved up to, one pushed down by a bigger neighbour keeps it and goes back once there is room
    if (!home || id === active || home.x !== x || y <= home.y) homes.set(id, { x, y });
  }
}

export function closeGap(placed: HomeLayout, id: string): HomeLayout {
  const layout = copyLayout(placed);
  layout.delete(id);
  rise(layout, cellsOf(placed.values()));
  return layout;
}

export function byPosition(widgets: DBHomeWidget[], placed: Map<string, DBHomeWidgetPosition>): DBHomeWidget[] {
  return [...widgets].sort((a, b) => rank(placed.get(a.id)) - rank(placed.get(b.id)));
}

function fits(rule: DBHomeProfileRule, width: number, height: number): boolean {
  if (rule.orientation && rule.orientation !== (width >= height ? 'landscape' : 'portrait')) return false;
  return width >= (rule.minWidth ?? 0) && width <= (rule.maxWidth ?? Infinity) && height >= (rule.minHeight ?? 0) && height <= (rule.maxHeight ?? Infinity);
}

function isFree(placed: Map<string, DBHomeWidgetPosition>, area: DBHomeWidgetPosition, self?: DBHomeWidgetPosition): boolean {
  return ![...placed.values()].some((other) => other !== self && overlaps(area, other));
}

function readingOrder(entries: HomePlacement[]): HomePlacement[] {
  return [...entries].sort((a, b) => rank(a.widget.layout) - rank(b.widget.layout));
}

function rank(position: DBHomeWidgetPosition | undefined): number {
  return position ? position.y * 100 + position.x : Number.MAX_SAFE_INTEGER;
}

function sizeAt({ widget, spec }: HomePlacement, size: DBHomeBreakpoint | undefined, bp: DBHomeBreakpoint): HomeCellSize {
  const name = widget.layout && size ? nearestSize(sizeOptions(spec, size), widget.layout).name : spec.initial;
  return spec.sizes[name]!.cells[bp];
}

function sized(label: HomeSizeLabel, lg: [number, number], md = lg, sm = md, xl = lg): HomeSize {
  const narrow: Partial<Record<DBHomeBreakpoint, [number, number]>> = { lg, md, sm };
  const cells = Object.fromEntries(
    HOME_BREAKPOINTS.map((bp) => {
      const [w, h] = narrow[bp] ?? xl;
      return [bp, { w, h }];
    }),
  );
  return { label, cells: cells as Record<DBHomeBreakpoint, HomeCellSize> };
}

function fullWidth(lg: [number, number], md: [number, number], sm: [number, number], xl: [number, number], keepHeight = false): HomeSize {
  const size = sized('full', lg, md, sm, xl);
  for (const bp of HOME_BREAKPOINTS) {
    const w = HOME_COLUMNS[bp];
    if (w > xl[0]) size.cells[bp] = { w, h: keepHeight ? xl[1] : Math.round((xl[1] * w) / xl[0]) };
  }
  return size;
}

function copyLayout(layout: HomeLayout): HomeLayout {
  return new Map([...layout].map(([id, position]) => [id, { ...position }]));
}

function cellsOf(positions: Iterable<DBHomeWidgetPosition>): Set<string> {
  const cells = new Set<string>();
  for (const { x, y, w, h } of positions) {
    for (let row = y; row < y + h; row++) for (let column = x; column < x + w; column++) cells.add(`${column}:${row}`);
  }
  return cells;
}

function rise(layout: HomeLayout, wasTaken: Set<string>, homes: HomeHomes = new Map(), put?: { id: string; wasTaken: Set<string> }): void {
  const taken = cellsOf(layout.values());
  for (const [id, position] of [...layout].sort(([, a], [, b]) => byRow(a, b))) {
    const emptied = id === put?.id ? put.wasTaken : wasTaken;
    const home = homes.get(id);
    const belowHome = home?.x === position.x ? home.y : Infinity;
    while (position.y > 0) {
      const row = position.y - 1;
      const columns = Array.from({ length: position.w }, (_, index) => position.x + index);
      const cells = columns.map((column) => `${column}:${row}`);
      // up into a free row the change emptied part of, or back toward its home, a gap the change did not touch stays
      if (cells.some((cell) => taken.has(cell)) || (row < belowHome && !cells.some((cell) => emptied.has(cell)))) break;
      for (const column of columns) {
        taken.delete(`${column}:${row + position.h}`);
        taken.add(`${column}:${row}`);
      }
      position.y = row;
    }
  }
}

function slideRow(layout: HomeLayout, old: DBHomeWidgetPosition, target: DBHomeWidgetPosition, cols: number): boolean {
  // the ones between the old place and the new one move over by its width, like in a list
  const left = target.x < old.x;
  const between = [...layout.values()].filter(
    (position) =>
      position.y < old.y + old.h &&
      old.y < position.y + position.h &&
      (left ? position.x >= target.x && position.x < old.x : position.x >= old.x + old.w && position.x + position.w <= target.x + target.w),
  );
  if (!between.length) return false;
  const moves = between.map((position) => ({ position, x: position.x + (left ? old.w : -old.w) }));
  const rest = [...layout.values()].filter((position) => !between.includes(position));
  const blocked = (frame: DBHomeWidgetPosition) => frame.x < 0 || frame.x + frame.w > cols || rest.some((other) => overlaps(other, frame));
  if (blocked(target) || moves.some(({ position, x }) => blocked({ ...position, x }))) return false;
  for (const { position, x } of moves) position.x = x;
  return true;
}

function landedOn(layout: HomeLayout, spot: DBHomeWidgetPosition): [string, DBHomeWidgetPosition] | undefined {
  let best: [string, DBHomeWidgetPosition] | undefined;
  let bestArea = 0;
  for (const entry of layout) {
    const area = overlapArea(entry[1], spot);
    if (area * 2 >= entry[1].w * entry[1].h && area > bestArea) [best, bestArea] = [entry, area];
  }
  return best;
}

function overlapArea(a: DBHomeWidgetPosition, b: DBHomeWidgetPosition): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function holds(frame: DBHomeWidgetPosition, at: HomeCellPosition): boolean {
  return at.x >= frame.x && at.x < frame.x + frame.w && at.y >= frame.y && at.y < frame.y + frame.h;
}

function overlaps(a: DBHomeWidgetPosition, b: DBHomeWidgetPosition): boolean {
  return overlapArea(a, b) > 0;
}

function touching(a: DBHomeWidgetPosition, b: DBHomeWidgetPosition): boolean {
  const rows = a.y < b.y + b.h && b.y < a.y + a.h;
  const columns = a.x < b.x + b.w && b.x < a.x + a.w;
  return (rows && (a.x + a.w === b.x || b.x + b.w === a.x)) || (columns && (a.y + a.h === b.y || b.y + b.h === a.y));
}

function byRow(a: DBHomeWidgetPosition, b: DBHomeWidgetPosition): number {
  return a.y - b.y || a.x - b.x;
}
