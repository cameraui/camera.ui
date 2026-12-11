import type { CuiTimeline } from '@camera.ui/nvr';

export const TIMELAPSE_MINUTES = [0, 1, 2, 3, 5];

export const EXPORT_QUALITIES: ExportQuality[] = ['best', 'smallest'];

export type ExportQuality = 'best' | 'smallest';

export interface CuiTimelineExportProps {
  timeline?: Pick<InstanceType<typeof CuiTimeline>, 'trimStartMs' | 'trimEndMs' | 'trimRecordingDurationMs'> | null;
  cameraId: string;
  horizontal?: boolean;
}
