import type { CSSProperties } from 'vue';

export interface EdgeSidebarOptions {
  width: number;
  isOpen: () => boolean;
  isOverlay: () => boolean;
}

export function useEdgeSidebar({ width, isOpen, isOverlay }: EdgeSidebarOptions) {
  const { phoneChrome } = useSharedCuiStates();

  const covering = computed(() => isOpen() && isOverlay());

  const edgeStyle = computed<CSSProperties>(() => ({
    left: isOverlay() ? '0px' : undefined,
    width: covering.value ? `calc(${width}px + var(--safe-area-inset-left))` : isOpen() ? `${width}px` : '0px',
    paddingLeft: covering.value ? 'var(--safe-area-inset-left)' : '0px',
    borderRightWidth: isOpen() ? '1px' : '0px',
    borderTop: phoneChrome.value && isOpen() ? '1px solid var(--topbar-seam-color)' : undefined,
  }));

  watchEffect((onCleanup) => {
    if (!covering.value) return;
    document.documentElement.classList.add('cui-page-scrim', 'cui-page-sidebar');
    onCleanup(() => document.documentElement.classList.remove('cui-page-scrim', 'cui-page-sidebar'));
  });

  return { edgeStyle };
}
