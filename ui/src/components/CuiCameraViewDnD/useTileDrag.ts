import { finishOnPointerUp, insideNode, moveCenter } from '@/common/gridstackDrag.js';

import { addSpot, arrangeTiles } from './tiles.js';

import type { GridPoint } from '@/common/gridstackDrag.js';
import type { DBCamera } from '@shared/types';
import type { GridItemHTMLElement, GridStack, GridStackEngine, GridStackEngineOptions, GridStackMoveOpts, GridStackNode } from 'gridstack';
import type { GsLayoutItem } from './types.js';

export interface TileDragOptions {
  enabled: () => boolean;
  freeSpots: () => boolean;
  rows: () => number;
  isEmpty: (index: number) => boolean;
  onArrange: (layout: Map<string, GsLayoutItem>) => void;
  onDrop: (index: number, camera: DBCamera) => void;
  onAdd: (camera: DBCamera, frame: GsLayoutItem) => void;
}

type NotifyingEngine = GridStackEngine & Pick<GridStackEngineOptions, 'onChange'>;

interface Goal {
  frame: GsLayoutItem;
  index?: number;
}

export function useTileDrag(grid: () => GridStack | null, options: TileDragOptions) {
  const goal = shallowRef<Goal>();

  let dragged: GridStackNode | undefined;
  let start: Map<string, GsLayoutItem> | undefined;
  let incoming: DBCamera | undefined;
  let pointer: { x: number; y: number } | undefined;
  let tick = 0;

  const spot = computed(() => goal.value?.frame);

  onBeforeUnmount(stopIncoming);

  function install(gs: GridStack): void {
    const check = gs.engine.moveNodeCheck.bind(gs.engine);
    gs.engine.moveNodeCheck = (node, opts) => (node === dragged && !opts.resizing ? move(gs, node, opts) : check(node, opts));
    gs.on('dragstart', (_event, el) => lift(gs, el as GridItemHTMLElement));
    gs.on('dragstop', () => land(gs));
  }

  function lift(gs: GridStack, el: GridItemHTMLElement): void {
    finishOnPointerUp();
    if (!options.enabled()) return;
    dragged = el.gridstackNode;
    start = layoutOf(gs);
  }

  function move(gs: GridStack, node: GridStackNode, opts: GridStackMoveOpts): boolean {
    const at = moveCenter({ ...opts, rect: opts.rect && insideGrid(gs, opts.rect) });
    const own = start?.get(String(node.id));
    if (!at || !start || !own) return false;
    const free = options.freeSpots() ? spotAt(gs, opts, own) : undefined;
    return apply(gs, arrangeTiles(start, String(node.id), cellOf(at), free));
  }

  function land(gs: GridStack): void {
    const before = start;
    dragged = start = undefined;
    if (!before) return;
    const placed = layoutOf(gs);
    if ([...placed].some(([key, frame]) => !sameFrame(frame, before.get(key)))) options.onArrange(placed);
  }

  function dragIn(camera: DBCamera): void {
    if (!options.enabled() || !grid() || dragged) return;
    incoming = camera;
    window.addEventListener('mousemove', track, { capture: true, passive: true });
  }

  function dragInEnd(): void {
    const camera = incoming;
    const aimed = goal.value;
    stopIncoming();
    if (!camera || !aimed) return;
    if (aimed.index !== undefined) options.onDrop(aimed.index, camera);
    else options.onAdd(camera, aimed.frame);
  }

  function track(event: MouseEvent): void {
    pointer = { x: event.clientX, y: event.clientY };
    if (!tick) tick = requestAnimationFrame(aimCamera);
  }

  function aimCamera(): void {
    tick = 0;
    const gs = grid();
    if (!gs || !pointer) return;
    const box = gs.el.getBoundingClientRect();
    const at = { x: pointer.x - box.left, y: pointer.y - box.top, cellWidth: gs.cellWidth(), cellHeight: gs.getCellHeight(true) };
    const over = gs.engine.nodes.find((node) => insideNode(node, at));
    if (over) return show(options.isEmpty(Number(over.id)) ? { index: Number(over.id), frame: frameOf(over) } : undefined);
    const frame = options.freeSpots() ? addSpot(cellOf(at), [...layoutOf(gs).values()], gs.getColumn(), options.rows()) : undefined;
    show(frame && { frame });
  }

  function show(next: Goal | undefined): void {
    const current = goal.value;
    if (current?.index === next?.index && sameFrame(current?.frame, next?.frame)) return;
    goal.value = next;
  }

  function stopIncoming(): void {
    cancelAnimationFrame(tick);
    tick = 0;
    incoming = undefined;
    pointer = undefined;
    goal.value = undefined;
    window.removeEventListener('mousemove', track, { capture: true });
  }

  function insideGrid(gs: GridStack, rect: NonNullable<GridStackMoveOpts['rect']>): GridStackMoveOpts['rect'] {
    const width = gs.getColumn() * gs.cellWidth();
    const height = options.rows() * gs.getCellHeight(true);
    const w = rect.w ?? 0;
    const h = rect.h ?? 0;
    return { ...rect, x: Math.max(0, Math.min(rect.x ?? 0, width - w)), y: Math.max(0, Math.min(rect.y ?? 0, height - h)) };
  }

  function spotAt(gs: GridStack, opts: GridStackMoveOpts, own: GsLayoutItem): GsLayoutItem {
    const x = Math.max(0, Math.min(opts.x ?? own.x, gs.getColumn() - own.w));
    const y = Math.max(0, Math.min(opts.y ?? own.y, options.rows() - own.h));
    return { x, y, w: own.w, h: own.h };
  }

  return { spot, install, dragIn, dragInEnd };
}

function apply(gs: GridStack, next: Map<string, GsLayoutItem> | undefined): boolean {
  if (!next) return false;
  const changed = gs.engine.nodes.filter((node) => {
    const frame = next.get(String(node.id));
    return frame && !sameFrame(frameOf(node), frame);
  });
  for (const node of changed) Object.assign(node, next.get(String(node.id)));
  (gs.engine as NotifyingEngine).onChange?.(changed);
  return changed.length > 0;
}

function layoutOf(gs: GridStack): Map<string, GsLayoutItem> {
  return new Map(gs.engine.nodes.map((node) => [String(node.id), frameOf(node)]));
}

function frameOf(node: GridStackNode): GsLayoutItem {
  return { x: node.x ?? 0, y: node.y ?? 0, w: node.w ?? 1, h: node.h ?? 1 };
}

function cellOf(at: GridPoint): Pick<GsLayoutItem, 'x' | 'y'> {
  return { x: at.x / at.cellWidth, y: at.y / at.cellHeight };
}

function sameFrame(a: GsLayoutItem | undefined, b: GsLayoutItem | undefined): boolean {
  return a?.x === b?.x && a?.y === b?.y && a?.w === b?.w && a?.h === b?.h;
}
