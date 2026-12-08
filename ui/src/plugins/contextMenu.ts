const NATIVE_MENU_TARGETS = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), a[href], img, video';

export function installContextMenuGate(): void {
  document.addEventListener('contextmenu', onContextMenu);
}

function onContextMenu(event: MouseEvent): void {
  if (event.defaultPrevented || keepsNativeMenu(event)) return;
  event.preventDefault();
}

function keepsNativeMenu(event: MouseEvent): boolean {
  if ((event as PointerEvent).pointerType === 'touch') return true;
  const selection = window.getSelection();
  if (selection && !selection.isCollapsed) return true;
  return event.target instanceof Element && event.target.closest(NATIVE_MENU_TARGETS) !== null;
}
