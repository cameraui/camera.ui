<template>
  <div class="sidebar-view-background flex flex-col p-2 border-[1px] border-color gap-2 rounded-xl" :style="{ width: `${SIDEBAR_WIDTH}px` }">
    <span class="text-lg font-semibold text-white shrink-0">{{ title }}</span>

    <div class="flex flex-col gap-3 w-full flex-1 min-h-0 overflow-y-auto">
      <ViewDnDDrag v-for="camera in cameras" :key="camera._id" :camera="camera" :is-dropped="isDropped(camera)" :can-drag="!isDropped(camera)" />
      <span v-if="!cameras.length" class="text-muted text-sm">{{ $t('components.view_box.no_cameras') }}</span>
    </div>

    <div class="flex flex-col gap-2 shrink-0 pt-2">
      <Button fluid severity="secondary" :label="$t('views.camview.change_grid_size')" class="cui-button-small dark-mode" @click="emit('changeViewSize')" />
      <Button
        fluid
        outlined
        :severity="canFill ? 'secondary' : 'danger'"
        :label="canFill ? $t('views.camview.fill_cameras') : $t('views.camview.clear_cameras')"
        :disabled="!canFill && !droppedCameras.length"
        class="cui-button-small dark-mode"
        @click="canFill ? emit('fill') : emit('clear')"
      />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { SIDEBAR_WIDTH } from './types.js';

import type { DBCamera } from '@shared/types';
import type { ViewDnDSidebarEmits, ViewDnDSidebarProps } from './types.js';

const props = defineProps<ViewDnDSidebarProps>();

const emit = defineEmits<ViewDnDSidebarEmits>();

const { droppedCameras, canFill } = toRefs(props);

function isDropped(camera: DBCamera): boolean {
  return droppedCameras.value.some((c) => c.name === camera.name);
}
</script>
