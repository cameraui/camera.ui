export interface CuiEditBarProps {
  open: boolean;
  label?: string;
  saving?: boolean;
  doneDisabled?: boolean;
  doneLabel?: string;
  discardable?: boolean;
  discardLabel?: string;
}

export interface CuiEditBarEmits {
  (e: 'done'): void;
  (e: 'discard'): void;
}
