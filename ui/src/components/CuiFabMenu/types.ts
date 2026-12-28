export interface CuiFabMenuProps {
  label: string;
  closeLabel?: string;
  disabled?: boolean;
  loading?: boolean;
  dismissable?: boolean;
  subtle?: boolean;
  count?: number;
  hideTrigger?: boolean;
}

export interface CuiFabMenuEmits {
  (e: 'selectAll'): void;
  (e: 'delete'): void;
}

export interface CuiFabBarProps {
  open: boolean;
  count: number;
  closeLabel: string;
  origin?: HTMLElement | null;
}

export interface CuiFabBarEmits {
  (e: 'close'): void;
}
