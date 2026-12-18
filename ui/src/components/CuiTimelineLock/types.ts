export const DAY_MS = 86_400_000;

export const LOCK_DAYS = [0, 1, 7, 30, 90, 365];

export interface CuiTimelineLockProps {
  horizontal?: boolean;
  loading?: boolean;
}

export interface CuiTimelineLockEmits {
  (e: 'confirm', durationMs: number): void;
}
