<template>
  <div class="overflow-y-auto p-3" :class="mode === 'drag' ? 'h-full pb-[var(--cui-bottom-gap)]' : 'pb-0'">
    <div v-if="mode === 'drag'" class="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
      {{ $t('views.floorplan.palette') }}
    </div>

    <Message v-if="disabled" severity="secondary" variant="simple" size="small" class="cui-input-hint mb-3">{{ $t('views.floorplan.needs_level') }}</Message>

    <div class="mb-4">
      <div class="text-xs font-medium text-muted mb-2">{{ $t('views.floorplan.section_room') }}</div>
      <CuiPaletteItem
        :icon="RoomIcon"
        :label="$t('views.floorplan.new_room')"
        :class="[mode === 'drag' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer', { 'palette-disabled': disabled }]"
        :draggable="mode === 'drag' && !disabled"
        @dragstart="onDragStart($event, { kind: 'room' })"
        @pointerdown="onPress($event, { kind: 'room' })"
        @touchmove="drag.holdScroll"
        @click="onPick({ kind: 'room' })"
      />

      <div v-if="rooms.length" class="flex flex-col gap-1.5 mt-1.5">
        <CuiPaletteItem
          v-for="room in rooms"
          :key="room.id"
          v-tooltip.right="{ value: $t('views.floorplan.room_not_drawn') }"
          :icon="UndrawnRoomIcon"
          :label="room.name"
          :class="[mode === 'drag' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer', { 'palette-disabled': disabled }]"
          :draggable="mode === 'drag' && !disabled"
          @dragstart="onDragStart($event, { kind: 'room', roomId: room.id })"
          @pointerdown="onPress($event, { kind: 'room', roomId: room.id })"
          @touchmove="drag.holdScroll"
          @click="onPick({ kind: 'room', roomId: room.id })"
        />
      </div>
    </div>

    <div class="mb-4">
      <div class="text-xs font-medium text-muted mb-2">{{ $t('views.floorplan.section_cameras') }}</div>

      <span v-if="!cameras.length" class="text-xs text-muted px-1">{{ $t('views.floorplan.all_cameras_placed') }}</span>

      <div v-else class="flex flex-col gap-1.5">
        <CuiPaletteItem
          v-for="camera in cameras"
          :key="camera.id"
          :icon="CameraIcon"
          :label="camera.name"
          :class="[mode === 'drag' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer', { 'palette-disabled': disabled }]"
          :draggable="mode === 'drag' && !disabled"
          @dragstart="onDragStart($event, { kind: 'camera', cameraId: camera.id })"
          @pointerdown="onPress($event, { kind: 'camera', cameraId: camera.id })"
          @touchmove="drag.holdScroll"
          @click="onPick({ kind: 'camera', cameraId: camera.id })"
        />
      </div>
    </div>
    <div>
      <div class="text-xs font-medium text-muted mb-2">{{ $t('views.floorplan.section_sensors') }}</div>

      <span v-if="!sensors.length" class="text-xs text-muted px-1">{{ $t('views.floorplan.all_sensors_placed') }}</span>

      <div v-else class="flex flex-col gap-1.5">
        <CuiPaletteItem
          v-for="sensor in sensors"
          :key="sensor.id"
          :icon="sensorTypeIcon(sensor.sensorType)"
          :label="sensor.name"
          :hint="sensor.subtitle"
          :class="[mode === 'drag' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer', { 'palette-disabled': disabled }]"
          :draggable="mode === 'drag' && !disabled"
          @dragstart="onDragStart($event, { kind: 'sensor', sensorId: sensor.id, sensorType: sensor.sensorType })"
          @pointerdown="onPress($event, { kind: 'sensor', sensorId: sensor.id, sensorType: sensor.sensorType })"
          @touchmove="drag.holdScroll"
          @click="onPick({ kind: 'sensor', sensorId: sensor.id, sensorType: sensor.sensorType })"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import CameraIcon from '~icons/mdi/cctv';
import RoomIcon from '~icons/mdi/vector-square';
import UndrawnRoomIcon from '~icons/mdi/vector-square-plus';

import { sensorTypeIcon } from '@/common/sensorDisplay.js';
import { usePaletteDrag } from '@/composables/usePaletteDrag.js';

import { FLOORPLAN_DRAG_TYPE, FLOORPLAN_MARKER_DRAG_TYPE } from './types.js';

import type { CuiFloorplanPaletteEmits, CuiFloorplanPaletteProps, FloorplanPaletteItem } from './types.js';

const props = withDefaults(defineProps<CuiFloorplanPaletteProps>(), { mode: 'drag' });

const emit = defineEmits<CuiFloorplanPaletteEmits>();

const drag = usePaletteDrag<FloorplanPaletteItem>({
  start: (item) => emit('drag-start', item),
  move: (item, point) => emit('drag-move', item, point),
  end: (item, point) => emit('drag-end', item, point),
});

function onDragStart(event: DragEvent, item: FloorplanPaletteItem): void {
  if (props.disabled || !event.dataTransfer) return;
  event.dataTransfer.setData(FLOORPLAN_DRAG_TYPE, JSON.stringify(item));
  if (item.kind !== 'room') event.dataTransfer.setData(FLOORPLAN_MARKER_DRAG_TYPE, '1');
  event.dataTransfer.effectAllowed = 'move';
}

function onPress(event: PointerEvent, item: FloorplanPaletteItem): void {
  if (props.mode === 'click' && !props.disabled) drag.begin(event, item);
}

function onPick(item: FloorplanPaletteItem): void {
  if (!props.disabled && !drag.wasDragged()) emit('pick', item);
}
</script>

<style scoped>
.palette-disabled {
  opacity: 0.45;
  pointer-events: none;
}
</style>
