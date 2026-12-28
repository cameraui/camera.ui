import type { EntryMenuRequest } from '@/components/CuiEntryMenu/types.js';

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const entryMenu = shallowRef<EntryMenuRequest>();

export function openEntryMenu(request: EntryMenuRequest): boolean {
  if (!request.preview && request.items.every((item) => item.hide)) return false;
  entryMenu.value = request;
  return true;
}

export function cameraPath(name: string): string {
  return `/cameras/${encodeURIComponent(name)}`;
}

export function isCameraPage(path: string): boolean {
  return path.startsWith('/cameras/');
}

export function entryRowId(entry: HTMLElement): string | undefined {
  return entry.querySelector<HTMLElement>('[data-row-id]')?.dataset.rowId;
}

export function isSelectClick(event?: Event): boolean {
  return event instanceof MouseEvent && (event.metaKey || event.ctrlKey);
}

export function visibleBox(element: HTMLElement): Box {
  const rect = element.getBoundingClientRect();
  let left = Math.max(rect.left, 0);
  let right = Math.min(rect.right, window.innerWidth);
  for (let el = element.parentElement; el && el !== document.body; el = el.parentElement) {
    if (getComputedStyle(el).overflowX === 'visible') continue;
    const clip = el.getBoundingClientRect();
    left = Math.max(left, clip.left);
    right = Math.min(right, clip.right);
  }
  return { left, top: rect.top, width: Math.max(right - left, 0), height: rect.height };
}
