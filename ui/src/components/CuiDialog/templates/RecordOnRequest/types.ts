import type { RecordRole } from '@camera.ui/nvr';

export interface RecordOnRequestProps {
  cameraId: string;
}

export interface RecordOnRequestChoice {
  minutes: Partial<Record<RecordRole, number>>;
  lock: boolean;
  lockDays: number;
}

export const RECORD_MINUTES = [0, 1, 2, 5, 10, 15, 30, 60, 120];
export const DEFAULT_RECORD_MINUTES = 2;
export const DEFAULT_LOCK_DAYS = 1;
