<template>
  <div ref="boxRef" class="view-dnd-card" :class="{ 'no-tab-swipe': members.length > 1 }">
    <div class="view-dnd-card__face" :class="{ 'view-dnd-card__face--edit': mode === 'edit' }">
      <CuiCameraSnapshot
        v-if="shownCamera && mode === 'edit'"
        :key="`snapshot-${shownCamera._id}`"
        :camera="shownCamera"
        :object-fit="snapshotFit"
        class="w-full h-full"
      />
      <CuiCameraPipCard
        v-else-if="shownCamera"
        :key="shownCamera._id"
        ref="playerRef"
        v-bind="cameraCardProps"
        :activity-mode="activityMode ?? cameraCardModels?.activityMode"
        :snapshot-interval="snapshotInterval"
        :source-role="cameraCardModels?.sourceRole"
        :streaming-mode="cameraCardModels?.streamingMode"
        :camera-info="shownCamera"
        class="w-full h-full"
        @expand="emit('expand', shownCamera!, $event)"
        @fullscreen="onFullscreen"
      />

      <CuiCameraSwitch
        v-if="mode === 'normal' && members.length > 1"
        class="absolute top-2.5 left-1/2 -translate-x-1/2 z-10 max-w-[60%]"
        :cameras="members"
        :shown-id
        :timed
        :rotate
        @show="(id: string) => show(id)"
      />

      <template v-if="mode === 'edit'">
        <div
          v-if="camera"
          class="absolute inset-0 z-10 min-w-0 select-none [-webkit-touch-callout:none]"
          :class="{
            'cursor-grab': !selecting,
            'cursor-pointer': selecting,
            'outline-2 -outline-offset-2 outline-primary': selecting && selected,
          }"
          @click="selecting && emit('select')"
        >
          <div class="absolute inset-0 bg-black/20" />

          <div
            v-if="selecting"
            class="absolute top-1.5 left-1.5 z-2 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors"
            :class="selected ? 'bg-primary border-primary' : 'bg-black/40 border-white/80'"
          >
            <i-mdi:check v-if="selected" class="w-4 h-4 text-white" />
          </div>

          <template v-else>
            <Button
              v-tooltip.top="{ value: $t('components.form.button.remove') }"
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
                v-if="members.length > 1"
                v-tooltip.top="{ value: $t('views.camview.tile_cameras') }"
                rounded
                severity="secondary"
                class="h-7 px-2 gap-1 text-xs font-semibold tabular-nums shadow-md"
                :label="String(members.length)"
                @click="optionsMenuRef?.toggleMenu"
              >
                <template #icon>
                  <i-mdi:layers-outline class="w-3.5 h-3.5" />
                </template>
              </Button>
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
            {{ shownCamera?.name }}
          </span>
        </div>

        <div v-else class="absolute inset-0 flex items-center justify-center" :class="{ 'cursor-grab': !selecting }">
          <Button
            v-if="!selecting"
            v-tooltip.top="{ value: $t('views.camview.remove_place') }"
            rounded
            text
            severity="secondary"
            class="absolute! top-1.5 left-1.5 cui-icon-md"
            :aria-label="$t('views.camview.remove_place')"
            @click="emit('removePlace')"
          >
            <template #icon>
              <i-mdi:close />
            </template>
          </Button>

          <i-mdi:plus v-if="lgBreakpoint || selecting" class="w-6 h-6 text-white/25" />
          <div v-else-if="!cameras.length" v-tooltip.top="{ value: $t('views.camview.no_cameras') }">
            <Button text rounded disabled class="cui-icon-md">
              <template #icon>
                <i-mdi:plus width="100%" height="100%" />
              </template>
            </Button>
          </div>
          <Button v-else text rounded class="cui-icon-md" :aria-label="$t('views.camview.add_camera')" @click="menuRef?.toggleMenu">
            <template #icon>
              <i-mdi:plus width="100%" height="100%" />
            </template>
          </Button>
        </div>
      </template>
    </div>

    <template v-if="mode === 'edit'">
      <CuiMenu ref="menuRef" :items="menuItems" />
      <CuiMenu ref="optionsMenuRef" :items="optionsItems" :auto-hide="false" dividers="sections" />
    </template>
  </div>
</template>

<script lang="ts" setup>
import CameraIcon from '~icons/mdi/cctv';

import { tileCameras } from './tiles.js';
import { MAX_TILE_CAMERAS } from './types.js';
import { formatSnapshotInterval, useTileOptions } from './useTileOptions.js';

import type CuiCameraPipCard from '@/components/CuiCameraPipCard/CuiCameraPipCard.vue';
import type { CameraActivity } from '@/components/CuiFloorplan/utils.js';
import type CuiMenu from '@/components/CuiMenu/CuiMenu.vue';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { VideoStreamingMode } from '@camera.ui/browser';
import type { StreamingRole } from '@camera.ui/sdk';
import type { DBCamera } from '@shared/types';
import type { ViewDnDCardEmits, ViewDnDCardProps } from './types.js';

const props = defineProps<ViewDnDCardProps>();

const emit = defineEmits<ViewDnDCardEmits>();

const shown = defineModel<string>('shown');

const { t } = useI18n();
const { lgBreakpoint } = useSharedCuiBreakpoint();
const { activityItems, pictureItems, rotateItems, followItems } = useTileOptions();

const { camera, activityMode, snapshotInterval, group, rotate, follow, activity, holdGroup, selecting, mode, cameras, droppedCameras, cameraCardProps } = toRefs(props);

const NO_ACTIVITY = new Map<string, CameraActivity>();

const boxRef = useTemplateRef<HTMLDivElement>('boxRef');
const playerRef = useTemplateRef<InstanceType<typeof CuiCameraPipCard>>('playerRef');
const menuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('menuRef');
const optionsMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('optionsMenuRef');
const fullscreen = ref(false);

const members = computed(() => tileCameras(camera.value, group.value));
const shownCamera = computed(() => members.value.find((entry) => entry._id === shown.value) ?? members.value[0]);
const shownId = computed({
  get: () => shownCamera.value?._id ?? '',
  set: (id: string) => {
    shown.value = id;
  },
});

// the still picture in the editor keeps the shape the live tile had
const snapshotFit = computed(() => {
  const fit = cameraCardProps.value?.cardFit;
  return fit === 'cover' || fit === 'fill' ? fit : 'contain';
});

const micActive = computed(() => Boolean(playerRef.value?.micActive));
const micAvailable = computed(() => playerRef.value?.micButtonDisabled === false);

const availableCameras = computed<DBCamera[]>(() => cameras.value.filter((c) => !droppedCameras.value.some((d) => d.name === c.name)));
const menuItems = computed<MenuItem[]>(() => availableCameras.value.map((c) => ({ label: c.name, onClick: () => emit('drop', c) })));

const optionsItems = computed<MenuItem[]>(() => [
  ...activityItems(activityMode.value, (mode) => emit('update', { activityMode: mode })),
  ...pictureItems(snapshotInterval.value, (seconds) => emit('update', { snapshotInterval: seconds })),
  ...(members.value.length > 1
    ? [...rotateItems(rotate.value, (seconds) => emit('update', { rotate: seconds })), ...followItems(follow.value, (value) => emit('update', { follow: value }))]
    : []),
  ...groupItems(),
]);

const onScreen = useElementVisibility(boxRef);
const page = useDocumentVisibility();
const { timed, show, step } = useCameraRotation({
  shownId,
  ids: () => members.value.map((entry) => entry._id),
  seconds: () => rotate.value,
  follow: () => follow.value,
  activity: () => activity.value ?? NO_ACTIVITY,
  paused: () => mode.value !== 'normal' || holdGroup.value || Boolean(cameraCardProps.value?.expanded) || fullscreen.value || micActive.value,
  waiting: () => !onScreen.value || page.value === 'hidden',
});

useCardSwipe(boxRef, {
  enabled: () => mode.value === 'normal' && members.value.length > 1 && !cameraCardProps.value?.expanded,
  onSwipe: step,
});

function groupItems(): MenuItem[] {
  if (cameras.value.length < 2) return [];
  const own = new Set(members.value.map((entry) => entry._id));
  const placed = new Set(droppedCameras.value.map((entry) => entry._id));
  const full = members.value.length >= MAX_TILE_CAMERAS;
  return cameras.value.map((entry) => {
    const elsewhere = !own.has(entry._id) && placed.has(entry._id);
    return {
      key: `camera-${entry._id}`,
      group: t('views.camview.tile_cameras'),
      icon: CameraIcon,
      label: entry.name,
      description: elsewhere ? t('views.camview.in_other_tile') : undefined,
      toggle: true,
      toggleState: own.has(entry._id),
      disabled: entry._id === camera.value?._id || elsewhere || (full && !own.has(entry._id)),
      onClick: () => toggleMember(entry),
    };
  });
}

function toggleMember(entry: DBCamera): void {
  const rest = (group.value ?? []).filter((member) => member._id !== entry._id);
  const next = rest.length === (group.value?.length ?? 0) ? [...rest, entry] : rest;
  emit('update', next.length ? { group: next } : { group: undefined, rotate: undefined, follow: undefined });
}

function onFullscreen(active: boolean): void {
  fullscreen.value = active;
  emit('fullscreen', shownCamera.value!, active);
}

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

.view-dnd-card__face {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.view-dnd-card__face--edit {
  border-radius: 10px;
}

.view-dnd-card :deep(.p-button-label) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
