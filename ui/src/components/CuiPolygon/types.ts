import type { AlertZone, AutotrackZone, DetectionLine, MotionZone, ObjectZone, PrivacyZone } from '@camera.ui/sdk';

export interface CuiPolygonProps {
  cameraZones: ObjectZone[];
  cameraLines?: DetectionLine[];
  privacyZones?: PrivacyZone[];
  motionZones?: MotionZone[];
  alertZones?: AlertZone[];
  autotrackZones?: AutotrackZone[];
  showLabels?: boolean;
}

export type ZoneKind = 'motion' | 'object' | 'alert' | 'autotrack';
