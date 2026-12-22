import { asyncComponent } from '@/common/asyncComponent.js';
import { RECORDING_LOCKS_DIALOG_SIZE } from '@/components/CuiDialog/templates/RecordingLocks/types.js';

import type { RecordingLocksProps } from '@/components/CuiDialog/templates/RecordingLocks/types.js';
import type { RecordingLock, UseRecordingLocksReturn } from '@camera.ui/nvr';

const RecordingLocksDialog = asyncComponent(() => import('@/components/CuiDialog/templates/RecordingLocks/RecordingLocks.vue'));

export function useRecordingLocksDialog({ list, update, unlock }: UseRecordingLocksReturn, onJump: (lock: RecordingLock) => void) {
  const dialog = useCuiDialog();
  const { t } = useI18n();

  function openRecordingLocks(lockIds?: string[]): void {
    dialog.openComponentDialog<RecordingLocksProps>(RecordingLocksDialog, {
      data: {
        title: t('components.timeline.locked_recordings'),
        hideConfirmButton: true,
        cancelText: t('components.form.button.close'),
        contentProps: { lockIds, list, update, unlock, onJump },
      },
      dialogSize: RECORDING_LOCKS_DIALOG_SIZE,
    });
  }

  return { openRecordingLocks };
}
