<template>
  <Button
    :disabled="isDropped"
    fluid
    severity="secondary"
    class="view-drag shrink-0 p-2 gap-3 cui-rounded-corner dark-mode shadow-sm items-center justify-normal"
    :class="{ 'camview-drag-in': !isDropped }"
    :data-camera-id="camera._id"
  >
    <template #default>
      <CuiCameraSnapshot :camera width="96px" height="54px" class="shrink-0 cui-rounded-corner shadow-md overflow-hidden" :class="{ 'opacity-30': isDropped }" />
      <span class="flex-1 min-w-0 text-left text-sm text-muted truncate">{{ camera.name }}</span>
      <i-mdi:drag-vertical class="shrink-0 w-5 h-5 text-muted" />
    </template>
  </Button>
</template>

<script lang="ts" setup>
import type { ViewDragProps } from './types.js';

defineProps<ViewDragProps>();
</script>

<style scoped>
.camview-drag-in {
  cursor: grab;
}

.view-drag.ui-draggable-dragging {
  z-index: 1100;
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.35);
  cursor: grabbing;
}
</style>
