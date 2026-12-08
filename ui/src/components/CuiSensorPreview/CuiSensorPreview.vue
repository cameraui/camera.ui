<template>
  <div class="cui-sensor-preview" :class="{ 'cui-sensor-preview--grid': sensors.length > 1 }">
    <CuiSensorTile v-for="sensor in sensors" :key="sensor.id" :sensor />
  </div>
</template>

<script setup lang="ts">
import type { CuiSensorPreviewProps } from './types.js';

defineProps<CuiSensorPreviewProps>();
</script>

<style scoped>
.cui-sensor-preview {
  display: grid;
  align-content: start;
  gap: 0.5rem;
  padding: 0.5rem;
  background: var(--p-card-background);
}

.cui-sensor-preview--grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
</style>
