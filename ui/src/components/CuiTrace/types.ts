export interface TraceSize {
  w: number;
  h: number;
}

export interface CuiTraceViewProps {
  status: 'idle' | 'loading' | 'ready' | 'empty' | 'unavailable';
  emptyText: string;
  picture?: TraceSize;
  stage?: TraceSize;
  media?: boolean;
}

export interface CuiTraceViewEmits {
  (e: 'stripScroll'): void;
}

export interface CuiTraceThumbProps {
  active: boolean;
  hint: string;
  aspect?: string;
}

export interface CuiTraceLabelProps {
  label: string;
}

export interface CuiTraceRowProps {
  label?: string;
  empty?: boolean;
}

export interface CuiTraceTextProps {
  label: string;
  text?: string;
}

export interface CuiTraceChipProps {
  color?: string;
  muted?: boolean;
}

export const TRACE_THUMB_WIDTH = 96;
export const TRACE_THUMB_GAP = 6;

export const TRACE_DIALOG_SIZE = {
  desktop: {
    width: 'min(1280px, calc(100vw - 2rem - 2 * max(var(--safe-area-inset-left), var(--safe-area-inset-right))))',
    // a 16:9 picture beside the details, on an upright screen the details go below it
    height: 'max(min(650px, calc(36vw + 175px)), min(85dvh, calc((100dvh - 100vw) * 100)))',
    maxWidth: '1280px',
    maxHeight: 'calc(100% - max(1rem, var(--safe-area-inset-top)) - max(1rem, var(--safe-area-inset-bottom)))',
  },
};
