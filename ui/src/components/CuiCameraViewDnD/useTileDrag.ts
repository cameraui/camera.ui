import { applyLayout, cellOf, finishOnPointerUp, frameOf, insideNode, moveCenter, sameFrame } from '@/common/gridstackDrag.js';

import { addSpot, arrangeTiles } from './tiles.js';

import type { DBCamera } from '@shared/types';
import type { GridItemHTMLElement, GridStack, GridStackMoveOpts, GridStackNode } from 'gridstack';
import type { GsLayoutItem } from './types.js';

export interface TileDragOptions {
  enabled: () => boolean;
  freeSpots: () => boolean;
  rows: () => number;
  onArrange: (layout: Map<string, GsLayoutItem>) => void;
  onDrop: (index: number, camera: DBCamera) => void;
  onAdd: (frame: GsLayoutItem, camera?: DBCamera) => void;
}

interface Goal {
  frame: GsLayoutItem;
  index?: number;
}

export function useTileDrag(grid: () => GridStack | null, options: TileDragOptions) {
  const goal = shallowRef<Goal>();

  let dragged: GridStackNode | undefined;
  let start: Map<string, GsLayoutItem> | undefined;
  let incoming: { camera?: DBCamera } | undefined;
  let pointer: { x: number; y: number } | undefined;
  let tick = 0;

  const spot = computed(() => goal.value?.frame);

  onBeforeUnmount(stopIncoming);

  function install(gs: GridStack): void {
    // a destroyed grid never sends the dragstop of its drag
    dragged = start = undefined;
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
    const next = arrangeTiles(start, String(node.id), cellOf(at), free);
    return next ? applyLayout(gs, next) : false;
  }

  function land(gs: GridStack): void {
    const before = start;
    dragged = start = undefined;
    if (!before) return;
    const placed = layoutOf(gs);
    if ([...placed].some(([key, frame]) => !sameFrame(frame, before.get(key)))) options.onArrange(placed);
  }

  function dragIn(camera?: DBCamera): void {
    if (!options.enabled() || !grid() || dragged) return;
    incoming = { camera };
    window.addEventListener('mousemove', track, { capture: true, passive: true });
    window.addEventListener('touchmove', track, { capture: true, passive: true });
  }

  function dragInEnd(): void {
    const item = incoming;
    const aimed = goal.value;
    stopIncoming();
    if (!item || !aimed) return;
    if (aimed.index === undefined) options.onAdd(aimed.frame, item.camera);
    else if (item.camera) options.onDrop(aimed.index, item.camera);
  }

  function track(event: MouseEvent | TouchEvent): void {
    const point = 'touches' in event ? event.touches[0] : event;
    if (!point) return;
    pointer = { x: point.clientX, y: point.clientY };
    if (!tick) tick = requestAnimationFrame(aimCamera);
  }

  function aimCamera(): void {
    tick = 0;
    const gs = grid();
    if (!gs || !pointer) return;
    const box = gs.el.getBoundingClientRect();
    const at = { x: pointer.x - box.left, y: pointer.y - box.top, cellWidth: gs.cellWidth(), cellHeight: gs.getCellHeight(true) };
    const over = gs.engine.nodes.find((node) => insideNode(node, at));
    if (over) return show(incoming?.camera ? { index: Number(over.id), frame: frameOf(over) } : undefined);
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
    window.removeEventListener('touchmove', track, { capture: true });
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

function layoutOf(gs: GridStack): Map<string, GsLayoutItem> {
  return new Map(gs.engine.nodes.map((node) => [String(node.id), frameOf(node)]));
}
