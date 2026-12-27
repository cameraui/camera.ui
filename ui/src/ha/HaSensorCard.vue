<template>
  <div ref="rootRef" class="ha-sensor" :style="{ height: boxHeight }">
    <div v-if="problem" class="flex h-full items-center gap-2 p-4 text-sm text-muted-color">
      <i-mdi:information-outline class="h-5 w-5 shrink-0" />
      <span>{{ problem }}</span>
    </div>
    <CuiSensorTile v-else-if="sensor" :key="sensor.id" :sensor :size :disabled />
  </div>
</template>

<script setup lang="ts">
import { useAllSensors } from '@camera.ui/browser';

import CuiSensorTile from '@/components/CuiSensorTile/CuiSensorTile.vue';
import { hasSensorTile } from '@/components/CuiSensorTile/tiles.js';
import { haText } from './texts.js';

import type { SensorTileSize } from '@/components/CuiSensorTile/types.js';
import type { HaSensorCardConfig, HomeAssistant } from './types.js';

const props = defineProps<{
  hass: HomeAssistant;
  config: HaSensorCardConfig;
  entryId: string;
  fill?: boolean;
}>();

const MASONRY_HEIGHT: Partial<Record<SensorTileSize, string>> = { medium: '11rem', widget: '11rem', large: '22rem' };

const rootRef = useTemplateRef<HTMLDivElement>('rootRef');
const { width, height } = useElementSize(rootRef, undefined, { box: 'border-box' });

const sensorIds = computed(() => (props.config.sensor ? [props.config.sensor] : []));
const { sensors, isLoading } = useAllSensors({ sensorIds });
const sensor = computed(() => sensors.value.find((entry) => entry.id === props.config.sensor));

const disabled = !canControlSensors();

const size = computed<SensorTileSize>(() => {
  const chosen = props.config.size ?? 'auto';
  if (chosen !== 'auto') return chosen;
  if (!props.fill) return 'small';
  return sizeForBox(width.value, height.value);
});

const boxHeight = computed(() => (props.fill ? '100%' : MASONRY_HEIGHT[size.value]));

const problem = computed(() => {
  if (!props.config.sensor) return haText('problem.no_sensor');
  if (!sensor.value) return isLoading.value ? '' : haText('problem.sensor_gone');
  if (!hasSensorTile(sensor.value.type)) return haText('problem.sensor_unsupported');
  return '';
});

function sizeForBox(w: number, h: number): SensorTileSize {
  if (h < 80) return 'small';
  if (w < 110) return 'mini';
  if (w >= 320 && h >= 300) return 'large';
  return w < 200 ? 'medium' : 'widget';
}
</script>

<style scoped>
.ha-sensor {
  width: 100%;
  min-width: 0;
}

.ha-sensor > :deep(.sensor-tile) {
  height: 100%;
}

.ha-sensor :deep(.tile-card) {
  height: 100%;
  min-width: 0;
  aspect-ratio: auto;
}

.ha-sensor :deep(.tile-panel) {
  height: 100%;
  overflow-y: auto;
}
</style>
