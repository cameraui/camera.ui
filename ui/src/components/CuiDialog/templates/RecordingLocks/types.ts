import type { RecordingLock, RecordingLockList } from '@camera.ui/nvr';

export interface RecordingLocksProps {
  lockIds?: string[];
  list: () => Promise<RecordingLockList>;
  update: (lockId: string, durationMs: number) => Promise<RecordingLock>;
  unlock: (lockId: string) => Promise<void>;
  onJump: (lock: RecordingLock) => void;
}

export const RECORDING_LOCKS_DIALOG_SIZE = {
  desktop: {
    maxWidth: '560px',
    width: '90vw',
  },
};
