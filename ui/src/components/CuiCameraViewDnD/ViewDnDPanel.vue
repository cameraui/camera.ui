<template>
  <CuiEditPanel v-model="visible" :title="t('views.camview.cameras')" :floating :right :top drag-in=".camview-drag-in" ignore=".camview-panel-toggle">
    <SelectButton v-model="tab" :options="tabs" option-label="label" option-value="value" :allow-empty="false" fluid />

    <template v-if="tab === 'cameras'">
      <span class="cui-edit-panel__hint">{{ floating ? t('views.camview.panel_hint_drag') : t('views.camview.panel_hint_tap') }}</span>

      <div class="flex flex-col gap-1" @dragstart="startDrag" @dragstop="stopDrag">
        <button
          :key="`place:${canAddPlace}`"
          type="button"
          class="cui-edit-panel__row"
          :class="{ 'camview-drag-in': floating && canAddPlace }"
          :disabled="!canAddPlace"
          @click="addPlace"
        >
          <span class="cui-edit-panel__preview cui-edit-panel__preview--wide camview-place-preview">
            <i-mdi:plus />
          </span>
          <span class="flex-1 min-w-0 truncate text-sm font-semibold text-color">{{ t('views.camview.empty_place') }}</span>
          <i-mdi:drag v-if="floating && canAddPlace" class="cui-edit-panel__grip" />
        </button>

        <button
          v-for="camera in cameras"
          :key="`${camera._id}:${isDropped(camera)}`"
          type="button"
          class="cui-edit-panel__row"
          :class="{ 'camview-drag-in': !isDropped(camera) }"
          :data-camera-id="camera._id"
          :disabled="isDropped(camera)"
          @click="add(camera)"
        >
          <span class="cui-edit-panel__preview cui-edit-panel__preview--wide">
            <CuiCameraSnapshot :camera width="100%" height="100%" />
          </span>
          <span class="flex-1 min-w-0 truncate text-sm font-semibold text-color">{{ camera.name }}</span>
          <span v-if="isDropped(camera)" class="text-xs text-muted shrink-0">{{ t('views.camview.in_view') }}</span>
          <i-mdi:drag v-else class="cui-edit-panel__grip" />
        </button>
      </div>

      <span v-if="!cameras.length" class="text-sm text-muted text-center py-4">{{ t('views.camview.no_cameras') }}</span>
    </template>

    <template v-else>
      <Button severity="secondary" fluid :label="t('views.camview.change_grid_size')" @click="emit('changeViewSize')" />
      <Button
        v-if="floating"
        severity="secondary"
        outlined
        fluid
        :label="t('views.camview.rearrange_fit_aspect')"
        :disabled="!droppedCameras.length"
        @click="emit('fitAspect')"
      />
      <Button severity="secondary" outlined fluid :label="t('views.camview.fill_cameras')" :disabled="!canFill" @click="emit('fill')" />
      <Button severity="danger" outlined fluid :label="t('views.camview.clear_cameras')" :disabled="!droppedCameras.length" @click="emit('clear')" />
    </template>
  </CuiEditPanel>
</template>

<script lang="ts" setup>
import type { DBCamera } from '@shared/types';
import type { ViewDnDPanelEmits, ViewDnDPanelProps } from './types.js';

const props = defineProps<ViewDnDPanelProps>();
const emit = defineEmits<ViewDnDPanelEmits>();
const visible = defineModel<boolean>({ required: true });

const { t } = useI18n();

const tab = ref<'cameras' | 'view'>('cameras');
let dragging = false;

const tabs = computed(() => [
  { value: 'cameras', label: t('views.camview.cameras') },
  { value: 'view', label: t('views.camview.tab_view') },
]);

function isDropped(camera: DBCamera): boolean {
  return props.droppedCameras.some((entry) => entry._id === camera._id);
}

function add(camera: DBCamera): void {
  emit('add', camera);
  if (!props.floating) visible.value = false;
}

function addPlace(): void {
  emit('addPlace');
  if (!props.floating) visible.value = false;
}

function startDrag(event: Event): void {
  if (!(event instanceof CustomEvent)) return;
  const id = (event.target as HTMLElement).dataset.cameraId;
  const camera = props.cameras.find((entry) => entry._id === id);
  if (id && !camera) return;
  dragging = true;
  emit('dragStart', camera);
}

function stopDrag(): void {
  if (!dragging) return;
  dragging = false;
  emit('dragEnd');
}
</script>

<style scoped>
.camview-drag-in {
  cursor: grab;
}

.camview-place-preview {
  border: 2px dashed var(--border-color);
  background: transparent;
}
</style>
