import { hapticImpact } from './haptics.js';

import type { GridStack, GridStackEngine, GridStackEngineOptions, GridStackMoveOpts, GridStackNode } from 'gridstack';

export interface GridPoint {
  x: number;
  y: number;
  cellWidth: number;
  cellHeight: number;
}

export interface GridFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ScreenPoint = Pick<Touch, 'clientX' | 'clientY' | 'screenX' | 'screenY'>;

export type GroupZone = 'edge' | 'middle';

export interface GroupHold {
  over: (node: GridStackNode | undefined, label: string | undefined, zone: GroupZone | undefined) => boolean;
  armed: () => GridStackNode | undefined;
  leave: () => void;
}

interface Hold {
  node: GridStackNode;
  label: string;
  armed: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

type NotifyingEngine = GridStackEngine & Pick<GridStackEngineOptions, 'onChange'>;

const ARM_MS = 400;
const EDGE_DEPTH = 0.1;
const PASS_DEPTH = 0.5;
const SIDE_INSET = 0.2;

export function createGroupHold(): GroupHold {
  let hold: Hold | undefined;

  function over(node: GridStackNode | undefined, label: string | undefined, zone: GroupZone | undefined): boolean {
    if (!node || !label || !zone) {
      leave();
      return false;
    }
    if (node !== hold?.node) {
      leave();
      hold = { node, label, armed: false };
      hold.node.el?.classList.add('grid-group-under');
    }
    const current = hold;
    if (zone === 'middle') current.timer ??= setTimeout(() => arm(current, true), ARM_MS);
    else if (!current.armed) {
      clearTimeout(current.timer);
      current.timer = undefined;
    }
    return true;
  }

  function armed(): GridStackNode | undefined {
    return hold?.armed ? hold.node : undefined;
  }

  function leave(): void {
    if (!hold) return;
    clearTimeout(hold.timer);
    arm(hold, false);
    hold.node.el?.classList.remove('grid-group-under');
    hold = undefined;
  }

  return { over, armed, leave };
}

export function groupZone(dragged: GridFrame, target: GridFrame, at: GridPoint): GroupZone | undefined {
  const { x, y } = cellOf(at);
  const towardX = (target.x + target.w / 2 - (dragged.x + dragged.w / 2)) / target.w;
  const towardY = (target.y + target.h / 2 - (dragged.y + dragged.h / 2)) / target.h;
  const vertical = Math.abs(towardY) >= Math.abs(towardX);
  const along = vertical ? (y - target.y) / target.h : (x - target.x) / target.w;
  const across = vertical ? (x - target.x) / target.w : (y - target.y) / target.h;
  const depth = (vertical ? towardY : towardX) >= 0 ? along : 1 - along;
  if (depth < 0 || depth >= PASS_DEPTH || across < SIDE_INSET || across > 1 - SIDE_INSET) return undefined;
  return depth < EDGE_DEPTH ? 'edge' : 'middle';
}

export function applyLayout(grid: GridStack, layout: Map<string, GridFrame>): boolean {
  const changed = grid.engine.nodes.filter((node) => {
    const frame = layout.get(String(node.id));
    return frame && !sameFrame(frameOf(node), frame);
  });
  for (const node of changed) Object.assign(node, layout.get(String(node.id)));
  (grid.engine as NotifyingEngine).onChange?.(changed);
  return changed.length > 0;
}

export function frameOf(node: GridStackNode): GridFrame {
  return { x: node.x ?? 0, y: node.y ?? 0, w: node.w ?? 1, h: node.h ?? 1 };
}

export function sameFrame(a: GridFrame | undefined, b: GridFrame | undefined): boolean {
  return a?.x === b?.x && a?.y === b?.y && a?.w === b?.w && a?.h === b?.h;
}

export function cellOf(at: GridPoint): Pick<GridFrame, 'x' | 'y'> {
  return { x: at.x / at.cellWidth, y: at.y / at.cellHeight };
}

export function insideNode(node: GridStackNode, at: GridPoint): boolean {
  const { x, y, w, h } = frameOf(node);
  const cell = cellOf(at);
  return cell.x >= x && cell.x <= x + w && cell.y >= y && cell.y <= y + h;
}

export function moveCenter({ rect, cellWidth, cellHeight }: GridStackMoveOpts): GridPoint | undefined {
  if (!rect || !cellWidth || !cellHeight) return undefined;
  return { x: (rect.x ?? 0) + (rect.w ?? 0) / 2, y: (rect.y ?? 0) + (rect.h ?? 0) / 2, cellWidth, cellHeight };
}

export function moveCorner({ rect, cellWidth, cellHeight }: GridStackMoveOpts): GridPoint | undefined {
  if (!rect || !cellWidth || !cellHeight) return undefined;
  return { x: (rect.x ?? 0) + cellWidth / 2, y: (rect.y ?? 0) + cellHeight / 2, cellWidth, cellHeight };
}

export function resizeByTouch(event: PointerEvent): void {
  const handle = resizeHandle(event);
  if (!handle || event.pointerType === 'mouse' || !event.isPrimary) return;
  event.stopPropagation();
  event.preventDefault();
  const move = (moveEvent: PointerEvent) => {
    if (moveEvent.pointerId === event.pointerId) forwardMouse('mousemove', moveEvent);
  };
  const end = (endEvent: PointerEvent) => {
    if (endEvent.pointerId !== event.pointerId) return;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    forwardMouse('mouseup', endEvent);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  forwardMouse('mousedown', event, handle);
}

export function forwardMouse(type: string, { clientX, clientY, screenX, screenY }: ScreenPoint, target: EventTarget = document): void {
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX, clientY, screenX, screenY }));
}

export function keepHandleTouch(event: TouchEvent): void {
  if (resizeHandle(event)) event.stopPropagation();
}

export function finishOnPointerUp(): void {
  window.addEventListener('pointerup', finishUnreleased, { capture: true, once: true });
}

function finishUnreleased(event: PointerEvent): void {
  setTimeout(() => {
    if (document.querySelector('.ui-draggable-dragging, .ui-resizable-resizing')) forwardMouse('mouseup', event);
  });
}

function resizeHandle(event: Event): Element | null {
  return event.target instanceof Element ? event.target.closest('.ui-resizable-handle') : null;
}

function arm(hold: Hold, armed: boolean): void {
  if (hold.armed === armed) return;
  hold.armed = armed;
  const content = hold.node.el?.firstElementChild as HTMLElement | null;
  if (content) content.dataset.groupLabel = hold.label;
  hold.node.el?.classList.toggle('grid-group-target', armed);
  hold.node.grid?.el.classList.toggle('grid-grouping', armed);
  if (armed) hapticImpact();
}
