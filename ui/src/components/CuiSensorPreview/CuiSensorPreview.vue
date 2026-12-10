<template>
  <div class="cui-sensor-preview">
    <CuiSensorTile v-for="sensor in sensors" :key="sensor.id" :sensor size="small" />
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
</style>
