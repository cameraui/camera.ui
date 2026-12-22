import type { Go2RtcModel } from '@/common/cameraSources.js';
import type { CameraDetailsForm } from '@/components/CuiCameraDetailsFields/types.js';
import type { CustomDialogOptions } from '@/composables/useCuiDialog.js';
import type { AssignedPlugin, CameraActivityMode, RecordingMode } from '@camera.ui/sdk';
import type { CameraPresets } from '@shared/types';

export interface CameraSetupForm extends CameraDetailsForm {
  isCloud: boolean;
  sources: Go2RtcModel[];
  activityMode: CameraActivityMode;
  snapshotMode: CameraPresets['snapshotMode'];
  recordingMode: RecordingMode;
  plugins: AssignedPlugin[];
}

export interface CuiCameraSetupProps {
  form: CameraSetupForm;
  isLoading: boolean;
  adopted?: boolean;
  ownerPluginId?: string;
}

export interface CuiCameraSetupExposed {
  confirmText: string | undefined;
  cancelText: string | undefined;
  next: () => Promise<boolean>;
  back: () => boolean;
}

export const SETUP_STEPS = ['camera', 'operation', 'sources', 'plugins'] as const;

export type SetupStep = (typeof SETUP_STEPS)[number];

export const SETUP_STEP_FIELDS: Record<SetupStep, (path: string) => boolean> = {
  camera: (path) => path === 'name' || path.startsWith('info.'),
  operation: () => false,
  sources: (path) => path.startsWith('sources'),
  plugins: () => false,
};

export const CAMERA_SETUP_DIALOG_SIZE: CustomDialogOptions<any>['dialogSize'] = {
  desktop: { width: '680px', maxWidth: '92vw', maxHeight: 'min(1000px, calc(100dvh - 6rem))' },
};
