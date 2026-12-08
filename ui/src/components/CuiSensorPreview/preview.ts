import CuiSensorPreview from './CuiSensorPreview.vue';

import type { EntryMenuPreview } from '@/components/CuiEntryMenu/types.js';
import type { ReactiveSensor } from '@camera.ui/browser';

const TILE_PX = 168;
const GAP_PX = 8;
const MAX_TILES = 4;

export function sensorPreview(sensors: ReactiveSensor[]): EntryMenuPreview | undefined {
  if (!sensors.length) return undefined;
  const shown = sensors.slice(0, MAX_TILES);
  const columns = shown.length > 1 ? 2 : 1;
  const rows = Math.ceil(shown.length / columns);
  const width = columns * TILE_PX + (columns + 1) * GAP_PX;
  const height = rows * TILE_PX + (rows + 1) * GAP_PX;
  return { width, aspect: width / height, content: { component: CuiSensorPreview, props: { sensors: shown } } };
}
