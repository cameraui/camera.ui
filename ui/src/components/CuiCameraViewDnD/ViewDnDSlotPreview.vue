<template>
  <div
    v-if="camera && layer.offset"
    class="fixed top-0 left-0 z-50 max-w-60 truncate px-3 py-1.5 rounded-lg bg-black/75 text-white text-sm pointer-events-none"
    :style="{ transform: `translate(${layer.offset.x}px, ${layer.offset.y}px) translate(-50%, -150%)` }"
  >
    {{ camera.name }}
  </div>
</template>

<script setup lang="ts">
import { useDragLayer } from 'vue3-dnd';

import type { SlotDragItem, ViewDnDSlotPreviewProps } from './types.js';

const props = defineProps<ViewDnDSlotPreviewProps>();

const { cards } = toRefs(props);

const layer = useDragLayer((monitor) => ({
  item: monitor.isDragging() && monitor.getItemType() === 'camera-slot' ? (monitor.getItem() as SlotDragItem) : undefined,
  offset: monitor.getClientOffset(),
}));

const camera = computed(() => (layer.value.item ? cards.value[layer.value.item.index]?.lastDroppedCamera : undefined));
</script>
