import { openEntryMenu, visibleBox } from '@/common/entryMenu.js';
import { hapticImpact } from '@/common/haptics.js';
import { blockCallouts, isPressClaimed, swallowReleaseClick } from '@/utils/longPress.js';
import { rowFactsPreview, withRowFacts } from '@/components/CuiEntryFacts/preview.js';

import type { EntryMenuPreview } from '@/components/CuiEntryMenu/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { MaybeElementRef } from '@vueuse/core';

const SQUEEZE_MS = 120;
const PRESS_MS = 450;
const RELEASE_MS = 300;
const TOLERANCE_PX = 10;
const EMULATED_MOUSE_WINDOW_MS = 1000;

const claims = new Set<(node: EventTarget | null) => boolean>();

export interface EntryMenuOptions {
  items: (entry: HTMLElement) => MenuItem[];
  preview?: (entry: HTMLElement) => EntryMenuPreview | undefined;
  previewAbove?: boolean;
  selector?: string;
  enabled?: () => boolean;
  longPress?: boolean;
  fallback?: boolean;
}

interface Press {
  entry: HTMLElement;
  id: number;
  x: number;
  y: number;
  timers: ReturnType<typeof setTimeout>[];
}

export function useEntryMenu(target: MaybeElementRef, options: EntryMenuOptions) {
  const editable = useEditable();

  let press: Press | undefined;
  let fired = false;
  let lastTouchAt = 0;

  const root = () => unrefElement(target) as HTMLElement | undefined;

  useEventListener(root, 'pointerdown', onPointerDown, { passive: true });
  useEventListener(root, 'pointermove', onPointerMove, { passive: true });
  useEventListener(root, ['pointerup', 'pointercancel'], onPointerUp, { passive: true });
  useEventListener(root, 'contextmenu', onContextMenu);

  if (!options.fallback) {
    const claim = (node: EventTarget | null) => !!entryOf(node);
    claims.add(claim);
    onScopeDispose(() => claims.delete(claim));
  }

  onScopeDispose(cancel);

  function entryOf(node: EventTarget | null): HTMLElement | undefined {
    const container = root();
    if (!container) return;
    if (!options.selector) return container;
    const entry = (node as Element | null)?.closest?.<HTMLElement>(options.selector);
    return entry && container.contains(entry) ? entry : undefined;
  }

  function itemsOf(entry: HTMLElement): MenuItem[] {
    return editable.value || entry.closest('[data-cui-usable]') ? options.items(entry) : [];
  }

  function claimedElsewhere(node: EventTarget | null): boolean {
    return !!options.fallback && [...claims].some((claim) => claim(node));
  }

  function open(entry: HTMLElement, point: { x: number; y: number }, touch: boolean, anchor?: HTMLElement): boolean {
    return openEntryMenu({ source: entry, items: itemsOf(entry), point, touch, anchor, ...previewOf(entry, touch, anchor) });
  }

  function canOpen(entry: HTMLElement, touch: boolean): boolean {
    return itemsOf(entry).some((item) => !item.hide) || !!previewOf(entry, touch).preview;
  }

  function previewOf(entry: HTMLElement, touch: boolean, anchor?: HTMLElement): { preview?: EntryMenuPreview; previewAbove?: boolean } {
    const row = entry instanceof HTMLTableRowElement ? entry : undefined;
    if (options.preview) {
      if (!touch && (!options.previewAbove || anchor)) return { previewAbove: options.previewAbove };
      const preview = withRowFacts(options.preview(entry), entry);
      if (preview || !row) return { preview, previewAbove: options.previewAbove };
    }
    if (anchor || !row) return {};
    return { preview: rowFactsPreview(row), previewAbove: true };
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.pointerType !== 'touch') return;
    lastTouchAt = Date.now();
    if (options.longPress === false || !event.isPrimary || options.enabled?.() === false || isPressClaimed(event)) return;
    const entry = entryOf(event.target);
    if (!entry || claimedElsewhere(event.target) || !canOpen(entry, true)) return;
    cancel();
    fired = false;
    blockCallouts(true);
    entry.classList.add('cui-entry-press');
    press = {
      entry,
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      timers: [setTimeout(() => squeeze(entry), SQUEEZE_MS), setTimeout(fire, PRESS_MS)],
    };
  }

  function onPointerMove(event: PointerEvent): void {
    if (!press || event.pointerId !== press.id) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > TOLERANCE_PX) cancel();
  }

  function onPointerUp(event: PointerEvent): void {
    if (event.pointerType === 'touch') lastTouchAt = Date.now();
    if (!fired) {
      cancel();
      return;
    }
    fired = false;
    blockCallouts(false);
    if (event.type === 'pointerup') swallowReleaseClick();
  }

  function onContextMenu(event: MouseEvent): void {
    const entry = entryOf(event.target);
    if (!entry || options.enabled?.() === false || claimedElsewhere(event.target) || !canOpen(entry, false)) return;
    event.preventDefault();
    if (press || fired || Date.now() - lastTouchAt < EMULATED_MOUSE_WINDOW_MS) return;
    open(entry, { x: event.clientX, y: event.clientY }, false);
  }

  function squeeze(entry: HTMLElement): void {
    const rect = entry.getBoundingClientRect();
    const box = visibleBox(entry);
    if (box.width < rect.width) entry.style.transformOrigin = `${box.left + box.width / 2 - rect.left}px 50%`;
    entry.classList.add('cui-entry-squeeze');
  }

  function fire(): void {
    if (!press) return;
    const { entry, x, y, timers } = press;
    timers.forEach(clearTimeout);
    press = undefined;
    fired = true;
    entry.classList.remove('cui-entry-press');
    entry.style.removeProperty('transform-origin');
    if (open(entry, { x, y }, true)) hapticImpact('medium');
    else entry.classList.remove('cui-entry-squeeze');
  }

  function cancel(): void {
    if (!press) return;
    const { entry, timers } = press;
    timers.forEach(clearTimeout);
    press = undefined;
    blockCallouts(false);
    entry.classList.remove('cui-entry-squeeze');
    setTimeout(() => {
      if (press?.entry === entry) return;
      entry.classList.remove('cui-entry-press');
      entry.style.removeProperty('transform-origin');
    }, RELEASE_MS);
  }

  function openFrom(event: MouseEvent): void {
    const anchor = event.currentTarget as HTMLElement;
    const entry = entryOf(anchor) ?? root();
    if (entry) open(entry, { x: event.clientX, y: event.clientY }, false, anchor);
  }

  function blocksMouseEnter(): boolean {
    return Date.now() - lastTouchAt < EMULATED_MOUSE_WINDOW_MS;
  }

  return { openFrom, blocksMouseEnter };
}
