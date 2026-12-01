import type { Go2RtcModel } from '@/common/cameraSources.js';
import type { CameraRole } from '@camera.ui/sdk';

export interface CuiCameraSourcesProps {
  sources: Go2RtcModel[];
  isLoading: boolean;
  keepReady?: boolean;
}

export const NEW_SOURCE_ROLES: CameraRole[] = ['high-resolution', 'low-resolution', 'mid-resolution', 'snapshot'];
