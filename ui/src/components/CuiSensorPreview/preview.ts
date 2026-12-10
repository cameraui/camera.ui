import CuiSensorPreview from './CuiSensorPreview.vue';

import type { EntryMenuPreview } from '@/components/CuiEntryMenu/types.js';
import type { ReactiveSensor } from '@camera.ui/browser';

const BAR_PX = 56;
const GAP_PX = 8;
const MAX_TILES = 4;

export function sensorPreview(sensors: ReactiveSensor[]): EntryMenuPreview | undefined {
  if (!sensors.length) return undefined;
  const shown = sensors.slice(0, MAX_TILES);
  const height = shown.length * BAR_PX + (shown.length + 1) * GAP_PX;
  return { height, content: { component: CuiSensorPreview, props: { sensors: shown } } };
}
