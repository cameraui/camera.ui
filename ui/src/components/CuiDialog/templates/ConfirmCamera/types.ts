import type { DBCamera } from '@shared/types';

export interface ConfirmCameraProps {
  draft: DBCamera;
  onConfirm: (draft: DBCamera) => Promise<void>;
}
