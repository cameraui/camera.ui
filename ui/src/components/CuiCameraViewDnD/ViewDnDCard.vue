<template>
  <div ref="boxRef" class="view-dnd-card">
    <template v-if="mode === 'normal' || mode === 'rearrange'">
      <CuiCameraPipCard
        v-if="camera"
        ref="playerRef"
        v-bind="cameraCardProps"
        :activity-mode="activityMode ?? cameraCardModels?.activityMode"
        :snapshot-interval="snapshotInterval"
        :source-role="cameraCardModels?.sourceRole"
        :streaming-mode="cameraCardModels?.streamingMode"
        :camera-info="camera"
        class="w-full h-full"
        @expand="emit('expand', camera!, $event)"
        @fullscreen="emit('fullscreen', camera!, $event)"
      />
      <div v-else-if="mode === 'rearrange'" class="w-full h-full bg-[#1a1a1a] flex items-center justify-center">
        <i-mdi:plus class="w-6 h-6 text-white/20" />
      </div>
      <div v-else class="w-full h-full bg-[#111]" />
    </template>

    <template v-else-if="mode === 'edit'">
      <div
        :ref="editDrop"
        :style="{ backgroundColor: editBgColor }"
        class="w-full h-full"
        :class="{ 'outline-2 -outline-offset-2 outline-primary': isEditActive || (selecting && selected) }"
      >
        <div
          v-if="camera"
          :ref="slotDrag"
          class="w-full h-full relative min-w-0 select-none [-webkit-touch-callout:none]"
          :class="{ 'opacity-40': slotCollect.isDragging, 'cursor-grab': !selecting, 'cursor-pointer': selecting }"
          @click="selecting && emit('select')"
        >
          <CuiCameraSnapshot :camera="camera" class="absolute w-full h-full top-0 left-0" />
          <div class="absolute inset-0 bg-black/25" />

          <div
            v-if="selecting"
            class="absolute top-1.5 left-1.5 z-2 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors"
            :class="selected ? 'bg-primary border-primary' : 'bg-black/40 border-white/80'"
          >
            <i-mdi:check v-if="selected" class="w-4 h-4 text-white" />
          </div>

          <template v-else>
            <Button
              rounded
              severity="secondary"
              class="absolute! top-1.5 left-1.5 z-2 cui-icon-md shadow-md"
              :aria-label="$t('components.form.button.remove')"
              @click="emit('remove', camera!)"
            >
              <template #icon>
                <i-mdi:minus />
              </template>
            </Button>

            <div class="absolute top-1.5 right-1.5 z-2 flex gap-1">
              <Button
                v-if="snapshotInterval"
                v-tooltip.top="{ value: $t('views.camview.picture') }"
                rounded
                severity="secondary"
                class="h-7 px-2 text-xs font-semibold tabular-nums shadow-md"
                :label="formatSnapshotInterval(snapshotInterval)"
                @click="optionsMenuRef?.toggleMenu"
              />
              <Button
                v-tooltip.top="{ value: $t('views.camview.camera_options') }"
                rounded
                severity="secondary"
                class="cui-icon-md shadow-md"
                :class="{ 'text-primary!': activityMode || snapshotInterval }"
                :aria-label="$t('views.camview.camera_options')"
                @click="optionsMenuRef?.toggleMenu"
              >
                <template #icon>
                  <i-mdi:tune-variant />
                </template>
              </Button>
            </div>
          </template>

          <span class="absolute bottom-2 left-1/2 -translate-x-1/2 z-1 max-w-[80%] truncate px-2 py-1 rounded-lg bg-black/60 text-white text-sm">
            {{ camera.name }}
          </span>
        </div>

        <div v-else-if="!lgBreakpoint && !selecting" class="w-full h-full flex items-center justify-center">
          <div v-if="!cameras.length" v-tooltip.top="{ value: $t('views.camview.no_cameras') }">
            <Button text rounded disabled class="cui-icon-md">
              <template #icon>
                <i-mdi:plus width="100%" height="100%" />
              </template>
            </Button>
          </div>
          <Button v-else text rounded class="cui-icon-md" @click="menuRef?.toggleMenu">
            <template #icon>
              <i-mdi:plus width="100%" height="100%" />
            </template>
          </Button>
        </div>
      </div>

      <CuiMenu ref="menuRef" :items="menuItems" />
      <CuiMenu ref="optionsMenuRef" :items="optionsItems" dividers="sections" />
    </template>
  </div>
</template>

<script lang="ts" setup>
import { useDrag, useDrop } from 'vue3-dnd';

import { formatSnapshotInterval, useTileOptions } from './useTileOptions.js';

import type CuiCameraPipCard from '@/components/CuiCameraPipCard/CuiCameraPipCard.vue';
import type CuiMenu from '@/components/CuiMenu/CuiMenu.vue';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { VideoStreamingMode } from '@camera.ui/browser';
import type { StreamingRole } from '@camera.ui/sdk';
import type { DBCamera } from '@shared/types';
import type { DropTargetMonitor } from 'vue3-dnd';
import type { SlotDragItem, ViewDnDCardEmits, ViewDnDCardProps } from './types.js';

const props = defineProps<ViewDnDCardProps>();

const emit = defineEmits<ViewDnDCardEmits>();

const { lgBreakpoint } = useSharedCuiBreakpoint();
const { activityItems, pictureItems } = useTileOptions();

const { camera, activityMode, snapshotInterval, selecting, mode, index, cameras, droppedCameras } = toRefs(props);

const boxRef = useTemplateRef('boxRef');
const playerRef = useTemplateRef<InstanceType<typeof CuiCameraPipCard>>('playerRef');
const menuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('menuRef');
const optionsMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('optionsMenuRef');

const [slotCollect, slotDrag] = useDrag(() => ({
  type: 'camera-slot',
  item: (): SlotDragItem => ({ index: index.value }),
  canDrag: () => mode.value === 'edit' && Boolean(camera.value) && !selecting.value,
  collect: (monitor) => ({ isDragging: monitor.isDragging() }),
}));

// a sidebar camera only lands on an empty tile, a placed one swaps with whatever is there
const [editCollect, editDrop] = useDrop({
  accept: ['camera-sidebar', 'camera-slot'],
  drop: (item: DBCamera | SlotDragItem, monitor: DropTargetMonitor<DBCamera | SlotDragItem, void>) => {
    if (monitor.getItemType() === 'camera-slot') emit('move', (item as SlotDragItem).index);
    else props.onDrop?.(item as DBCamera);
  },
  collect: (monitor: DropTargetMonitor<DBCamera | SlotDragItem, void>) => ({
    isOver: monitor.isOver(),
    canDrop: monitor.canDrop(),
  }),
  canDrop: (item: DBCamera | SlotDragItem, monitor: DropTargetMonitor<DBCamera | SlotDragItem, void>) =>
    mode.value === 'edit' && !selecting.value && (monitor.getItemType() === 'camera-slot' ? (item as SlotDragItem).index !== index.value : !camera.value),
});

const isEditActive = computed(() => editCollect.value.canDrop && editCollect.value.isOver);
const editBgColor = computed(() => (mode.value !== 'edit' ? '#000' : isEditActive.value ? '#171717' : '#202020'));

const micActive = computed(() => Boolean(playerRef.value?.micActive));
const micAvailable = computed(() => playerRef.value?.micButtonDisabled === false);

const availableCameras = computed<DBCamera[]>(() => cameras.value.filter((c) => !droppedCameras.value.some((d) => d.name === c.name)));
const menuItems = computed<MenuItem[]>(() => availableCameras.value.map((c) => ({ label: c.name, onClick: () => emit('drop', c) })));

const optionsItems = computed<MenuItem[]>(() => [
  ...activityItems(activityMode.value, (mode) => emit('update', { activityMode: mode })),
  ...pictureItems(snapshotInterval.value, (seconds) => emit('update', { snapshotInterval: seconds })),
]);

function togglePlayerMute(state?: boolean): void {
  playerRef.value?.toggleMute(state);
}

async function toggleMicrophone(state?: boolean, enableSpeaker?: boolean): Promise<void> {
  await playerRef.value?.toggleMicrophone(state, enableSpeaker);
}

async function togglePlayerSourceRole(state?: StreamingRole): Promise<void> {
  await playerRef.value?.toggleSourceRole(state);
}

async function togglePlayerStreamingMode(state?: VideoStreamingMode): Promise<void> {
  await playerRef.value?.toggleStreamingMode(state);
}

function togglePlayerBbox(state?: boolean): void {
  playerRef.value?.toggleBbox(state);
}

function togglePip(state?: boolean): void {
  playerRef.value?.togglePip(state);
}

defineExpose({
  micActive,
  micAvailable,
  togglePlayerMute,
  toggleMicrophone,
  togglePlayerSourceRole,
  togglePlayerStreamingMode,
  togglePlayerBbox,
  togglePip,
});
</script>

<style scoped>
.view-dnd-card {
  width: 100%;
  height: 100%;
  background: #000;
  position: relative;
  overflow: hidden;
}

.view-dnd-card :deep(.p-button-label) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
