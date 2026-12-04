import type { GridStackMoveOpts, GridStackNode } from 'gridstack';

export interface GridPoint {
  x: number;
  y: number;
  cellWidth: number;
  cellHeight: number;
}

export interface GroupHold {
  over: (node: GridStackNode | undefined, label: string | undefined, at: GridPoint) => boolean;
  armed: () => GridStackNode | undefined;
  leave: () => void;
}

interface Hold {
  node: GridStackNode;
  label: string;
  middle?: boolean;
  closest: number;
  armed: boolean;
  held: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

const ARM_MS = 450;
const RELEASE_MS = 300;
const DRIFT_PX = 6;
const INSET = 0.22;

export function createGroupHold(): GroupHold {
  let hold: Hold | undefined;

  function over(node: GridStackNode | undefined, label: string | undefined, at: GridPoint): boolean {
    if (node !== hold?.node) {
      leave();
      if (node && label) hold = { node, label, closest: Infinity, armed: false, held: true };
    }
    if (!hold) return false;
    const { x = 0, y = 0, w = 1, h = 1 } = hold.node;
    rest(hold, insideNode(hold.node, at, INSET), Math.hypot(at.x - (x + w / 2) * at.cellWidth, at.y - (y + h / 2) * at.cellHeight));
    return hold.held;
  }

  function armed(): GridStackNode | undefined {
    return hold?.armed ? hold.node : undefined;
  }

  function leave(): void {
    if (!hold) return;
    clearTimeout(hold.timer);
    arm(hold, false);
    hold = undefined;
  }

  return { over, armed, leave };
}

export function insideNode(node: GridStackNode, at: GridPoint, inset = 0): boolean {
  const width = (node.w ?? 1) * at.cellWidth;
  const height = (node.h ?? 1) * at.cellHeight;
  const left = (node.x ?? 0) * at.cellWidth + width * inset;
  const top = (node.y ?? 0) * at.cellHeight + height * inset;
  return at.x >= left && at.x <= left + width * (1 - 2 * inset) && at.y >= top && at.y <= top + height * (1 - 2 * inset);
}

export function moveCenter({ rect, cellWidth, cellHeight }: GridStackMoveOpts): GridPoint | undefined {
  if (!rect || !cellWidth || !cellHeight) return undefined;
  return { x: (rect.x ?? 0) + (rect.w ?? 0) / 2, y: (rect.y ?? 0) + (rect.h ?? 0) / 2, cellWidth, cellHeight };
}

export function resizeByTouch(event: PointerEvent): void {
  const handle = resizeHandle(event);
  if (!handle || event.pointerType === 'mouse' || !event.isPrimary) return;
  event.stopPropagation();
  event.preventDefault();
  const forward = (type: string, { clientX, clientY, screenX, screenY }: PointerEvent, target: EventTarget = document) =>
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX, clientY, screenX, screenY }));
  const move = (moveEvent: PointerEvent) => {
    if (moveEvent.pointerId === event.pointerId) forward('mousemove', moveEvent);
  };
  const end = (endEvent: PointerEvent) => {
    if (endEvent.pointerId !== event.pointerId) return;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    forward('mouseup', endEvent);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  forward('mousedown', event, handle);
}

export function keepHandleTouch(event: TouchEvent): void {
  if (resizeHandle(event)) event.stopPropagation();
}

export function finishOnPointerUp(): void {
  window.addEventListener('pointerup', finishUnreleased, { capture: true, once: true });
}

function finishUnreleased({ clientX, clientY, screenX, screenY }: PointerEvent): void {
  setTimeout(() => {
    if (!document.querySelector('.ui-draggable-dragging, .ui-resizable-resizing')) return;
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window, clientX, clientY, screenX, screenY }));
  });
}

function resizeHandle(event: Event): Element | null {
  return event.target instanceof Element ? event.target.closest('.ui-resizable-handle') : null;
}

function rest(hold: Hold, middle: boolean, distance: number): void {
  if (!hold.held) return;
  if (middle) {
    hold.closest = Math.min(hold.closest, distance);
    if (hold.middle) return;
    hold.middle = true;
    clearTimeout(hold.timer);
    hold.timer = setTimeout(() => arm(hold, true), ARM_MS);
    return;
  }
  if (distance > hold.closest + DRIFT_PX) return release(hold);
  const nearer = distance < hold.closest - DRIFT_PX;
  if (hold.middle === false && !nearer) return;
  hold.middle = false;
  hold.closest = Math.min(hold.closest, distance);
  arm(hold, false);
  clearTimeout(hold.timer);
  hold.timer = setTimeout(() => release(hold), RELEASE_MS);
}

function release(hold: Hold): void {
  clearTimeout(hold.timer);
  arm(hold, false);
  hold.held = false;
}

function arm(hold: Hold, armed: boolean): void {
  if (hold.armed === armed) return;
  hold.armed = armed;
  const content = hold.node.el?.firstElementChild as HTMLElement | null;
  if (content) content.dataset.groupLabel = hold.label;
  hold.node.el?.classList.toggle('grid-group-target', armed);
  hold.node.grid?.el.classList.toggle('grid-grouping', armed);
  if (armed) navigator.vibrate?.(10);
}
