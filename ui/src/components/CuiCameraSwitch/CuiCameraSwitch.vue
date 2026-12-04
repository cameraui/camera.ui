<template>
  <div class="cui-camera-switch" :style="{ '--rotate': `${rotate}s` }">
    <button
      v-for="camera in cameras"
      :key="camera._id"
      v-tooltip.top="camera.name"
      type="button"
      class="cui-camera-switch__dot"
      :class="{ 'cui-camera-switch__dot--active': camera._id === shownId, 'cui-camera-switch__dot--timed': timed && camera._id === shownId }"
      :aria-label="t('views.home_dashboard.show_camera', { name: camera.name })"
      :aria-pressed="camera._id === shownId"
      @click="emit('show', camera._id)"
    />
  </div>
</template>

<script setup lang="ts">
import type { CuiCameraSwitchEmits, CuiCameraSwitchProps } from './types.js';

defineProps<CuiCameraSwitchProps>();

const emit = defineEmits<CuiCameraSwitchEmits>();

const { t } = useI18n();
</script>

<style scoped>
.cui-camera-switch {
  display: flex;
  min-width: 0;
  height: 1.75rem;
  padding: 0 0.125rem;
  overflow: hidden;
  border-radius: 9999px;
  background: rgb(0 0 0 / 0.6);
  pointer-events: auto;
}

.cui-camera-switch__dot {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  padding: 0 0.3125rem;
  border-radius: 9999px;
  cursor: pointer;
}

.cui-camera-switch__dot::before {
  content: '';
  width: 0.375rem;
  height: 0.375rem;
  border-radius: 9999px;
  background: white;
  opacity: 0.5;
  transition:
    width 0.2s ease,
    opacity 0.2s ease;
}

.cui-camera-switch__dot:hover::before,
.cui-camera-switch__dot--active::before {
  opacity: 1;
}

.cui-camera-switch__dot--active::before {
  width: 1rem;
}

.cui-camera-switch__dot--timed::before {
  background: linear-gradient(white, white) left / 0 100% no-repeat rgb(255 255 255 / 0.45);
  animation: cui-camera-switch-timer var(--rotate) linear forwards;
}

@keyframes cui-camera-switch-timer {
  to {
    background-size: 100% 100%;
  }
}

.cui-camera-switch__dot:focus-visible {
  outline: 2px solid white;
  outline-offset: -2px;
}
</style>
