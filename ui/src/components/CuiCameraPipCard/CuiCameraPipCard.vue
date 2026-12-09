<template>
  <div class="cui-pip-wrapper">
    <Teleport :to="cardBRef?.videoContainer" :disabled="!(swapped && overlayInFullscreen)">
      <CuiCameraCard
        v-if="!swapped || showPip"
        ref="cardARef"
        v-bind="propsA"
        v-model:activity-mode="activityModeA"
        v-model:source-role="sourceRole"
        v-model:streaming-mode="streamingModeA"
        :class="{
          'pip-main-position': !swapped,
          'pip-overlay-position cursor-pointer': swapped,
          'pip-overlay-fullscreen': swapped && overlayInFullscreen,
        }"
        :style="{ '--pip-bottom': pipBottomOffset }"
        @expand="onExpand"
        @fullscreen="emit('fullscreen', $event)"
        @stream-finished-loading="onStreamALoaded"
        @toggle-pip="togglePip"
        @click="swapped && swap()"
      />
    </Teleport>

    <Teleport :to="cardARef?.videoContainer" :disabled="!(!swapped && overlayInFullscreen)">
      <CuiCameraCard
        v-if="hasPipSource && (swapped || showPip)"
        :key="pipCameraId ?? 'own'"
        ref="cardBRef"
        v-bind="propsB"
        v-model:activity-mode="activityModeB"
        v-model:source-role="sourceRoleB"
        v-model:streaming-mode="streamingModeB"
        :class="{
          'pip-main-position': swapped,
          'pip-overlay-position cursor-pointer': !swapped,
          'pip-overlay-fullscreen': !swapped && overlayInFullscreen,
        }"
        :style="{ '--pip-bottom': pipBottomOffset }"
        @fullscreen="emit('fullscreen', $event)"
        @stream-finished-loading="onStreamBLoaded"
        @toggle-pip="togglePip"
        @click="!swapped && swap()"
      />
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { createNvrPlayback, NvrPlaybackKey, NvrPlaybackMapKey } from '@camera.ui/nvr';

import { CAMERA_CARD_DEFAULTS } from '@/components/CuiCameraCard/types.js';

import type CuiCameraCard from '@/components/CuiCameraCard/CuiCameraCard.vue';
import type { CuiCameraCardModels, CuiCameraCardProps } from '@/components/CuiCameraCard/types.js';
import type { CameraActivityMode, VideoStreamingMode } from '@camera.ui/browser';
import type { NvrPlayback } from '@camera.ui/nvr';
import type { StreamingRole } from '@camera.ui/sdk';
import type { CuiCameraPipCardEmits } from './types.js';

const props = withDefaults(defineProps<CuiCameraCardProps>(), {
  pipToggleButton: true,
  ...CAMERA_CARD_DEFAULTS,
});

const emit = defineEmits<CuiCameraPipCardEmits>();

const activityMode = defineModel<CuiCameraCardModels['activityMode']>('activityMode');
const sourceRole = defineModel<CuiCameraCardModels['sourceRole']>('sourceRole');
const streamingMode = defineModel<CuiCameraCardModels['streamingMode']>('streamingMode');

const { pipSourceRole, pipCamera, cameraInfo, toolbar } = toRefs(props);

const HORIZONTAL_TIMELINE_HEIGHT = 200;
const TIMELINE_CONTAINER_A = 'timeline-container';
const TIMELINE_CONTAINER_B = 'timeline-container-pip';

const overlayProps = {
  flatCard: true,
  toolbar: false,
  control: false,
  subcontrol: false,
  expandableCard: false,
  cameraNameOverlay: false,
  detectionIndicatorOverlay: false,
  boundingBoxOverlay: false,
  showShortcuts: false,
  liveIndicatorOverlay: false,
  modeOverlay: false,
  doubleClickZoom: false,
  resizable: false,
  viewTransition: false,
  backButton: false,
  isolatedStream: true,
};

const cardARef = useTemplateRef<InstanceType<typeof CuiCameraCard>>('cardARef');
const cardBRef = useTemplateRef<InstanceType<typeof CuiCameraCard>>('cardBRef');
const swapped = ref(false);
const showPip = ref(Boolean(pipCamera.value));
const activityModeA = ref<CameraActivityMode | undefined>(activityMode.value);
const streamingModeA = ref<VideoStreamingMode | undefined>(streamingMode.value);
const activityModeB = ref<CuiCameraCardModels['activityMode']>('always-on');
const sourceRoleB = ref<StreamingRole>(pipSourceRole.value ?? 'low-resolution');
const streamingModeB = ref<VideoStreamingMode | undefined>(streamingMode.value);

const cameraName = computed(() => {
  if (typeof cameraInfo.value === 'string') {
    return cameraInfo.value;
  }
  return cameraInfo.value.name;
});

const { camera: cameraDevice } = useCameraById(cameraName);

const mainSource = computed(() => {
  const mainRole = sourceRole.value ?? 'high-resolution';
  return cameraDevice.value?.camera.value?.sources.find((s) => s.role === mainRole);
});

const linkedPipCamera = computed(() => (mainSource.value?.childCameraRole ? mainSource.value.childCameraId : undefined));
const pipCameraRef = computed(() => pipCamera.value ?? (pipSourceRole.value ? undefined : linkedPipCamera.value));
const { camera: pipCameraDevice } = useCameraById(() => pipCameraRef.value ?? '');
const pipCameraId = computed(() => (pipCameraRef.value ? pipCameraDevice.value?.id : undefined));
const pipCameraName = computed(() => (pipCameraRef.value ? pipCameraDevice.value?.camera.value?.name : undefined));

const nvrMap = inject(NvrPlaybackMapKey, undefined);
const nvrDirect = inject(NvrPlaybackKey, undefined);
const hasNvr = Boolean(nvrMap || nvrDirect);
const cameraId = computed(() => cameraDevice.value?.id ?? '');
const pipNvrCameraId = computed(() => pipCameraId.value ?? cameraId.value);

const mainNvr = computed<NvrPlayback | undefined>(() => {
  if (nvrMap?.value) {
    const ctrl = cameraId.value ? nvrMap.value.get(cameraId.value) : undefined;
    if (ctrl) return ctrl;
  }
  return nvrDirect;
});
const pipNvrController = createNvrPlayback(pipNvrCameraId, { managed: true, sourceRole: 'scrub' });

if (hasNvr) {
  watch(
    () => mainNvr.value?.mode.value,
    (mainMode, oldMode) => {
      if (!showPip.value || !hasPipSource.value) {
        // a hidden follower would open duplicate backend sessions for the camera
        if (pipNvrController.mode.value !== 'idle') {
          pipNvrController.stop();
        }
        return;
      }
      const nvr = mainNvr.value;
      if (!nvr) return;
      if (mainMode === 'idle') {
        pipNvrController.stop();
      } else if (mainMode === 'play' && oldMode !== 'play') {
        pipNvrController.speed.value = nvr.speed.value;
        pipNvrController.muted.value = true;
        pipNvrController.play(nvr.currentTimestamp.value, true);
      } else if (mainMode === 'pause' && oldMode === 'play') {
        pipNvrController.pause();
      } else if (mainMode === 'play' && oldMode === 'pause') {
        pipNvrController.resume();
      }
    },
  );

  watch(
    () => mainNvr.value?.currentTimestamp.value,
    (tsUs) => {
      if (!showPip.value || !hasPipSource.value) return;
      if (!tsUs) return;
      if (mainNvr.value?.mode.value === 'scrub') {
        pipNvrController.scrub(tsUs, true);
      }
    },
  );

  // targetMs is only set by play() and cleared on the first frame, so it marks a fresh seek
  watch(
    () => mainNvr.value?.playbackAnchor.value?.targetMs,
    (targetMs) => {
      if (!showPip.value || !hasPipSource.value) return;
      if (!targetMs) return;
      const nvr = mainNvr.value;
      if (!nvr || nvr.mode.value !== 'play') return;
      pipNvrController.speed.value = nvr.speed.value;
      pipNvrController.muted.value = true;
      pipNvrController.play(targetMs * 1000, true);
    },
  );

  watch(
    () => mainNvr.value?.speed.value,
    (newSpeed) => {
      if (!showPip.value || !hasPipSource.value) return;
      if (!newSpeed) return;
      if (mainNvr.value?.mode.value === 'play') {
        pipNvrController.setSpeed(newSpeed);
      }
    },
  );
}

const pipSourceRoleResolved = computed<StreamingRole | undefined>(() => {
  if (pipSourceRole.value) {
    return pipSourceRole.value;
  }

  if (pipCameraRef.value) {
    if (!pipCameraName.value) return undefined;
    return pipCamera.value ? 'low-resolution' : mainSource.value?.childCameraRole;
  }

  const main = mainSource.value;
  if (!main) return undefined;

  if (!main.childSourceId) return undefined;
  const childSource = cameraDevice.value?.camera.value?.sources.find((s) => s._id === main.childSourceId);
  return childSource?.role as StreamingRole | undefined;
});

const hasPipSource = computed(() => Boolean(pipSourceRoleResolved.value));

if (hasNvr) {
  watch([showPip, hasPipSource], ([pip, has]) => {
    const nvr = mainNvr.value;
    if (pip && has && nvr) {
      if (nvr.mode.value === 'play') {
        pipNvrController.speed.value = nvr.speed.value;
        pipNvrController.muted.value = true;
        pipNvrController.play(nvr.currentTimestamp.value, true);
      } else if (nvr.mode.value === 'scrub' && nvr.currentTimestamp.value) {
        pipNvrController.scrub(nvr.currentTimestamp.value, true);
      }
    } else if (!pip || !has) {
      if (pipNvrController.mode.value !== 'idle') {
        pipNvrController.stop();
      }
    }
  });
}

const mainControlVisible = computed(() => {
  const mainCard = swapped.value ? cardBRef.value : cardARef.value;
  return mainCard?.showControl ?? false;
});

const mainTimelineShown = computed(() => Boolean(activeCard.value?.timelineOverVideo || activeCard.value?.timelineDocked));
const mainFullscreen = computed(() => activeCard.value?.isFullscreen ?? false);
const overlayInFullscreen = computed(() => mainFullscreen.value && showPip.value);

const pipBottomOffset = computed(() => {
  const base = toolbar.value && !mainFullscreen.value ? 68 : 8; // 60px toolbar + 8px gap, or just 8px
  const raised = mainControlVisible.value ? 48 : 0; // control bar ~48px
  const timeline = mainTimelineShown.value ? HORIZONTAL_TIMELINE_HEIGHT : 0;
  return `${base + raised + timeline}px`;
});

const pipEnabled = computed(() => !nvrMap && hasPipSource.value);

const propsA = computed(() => {
  const nvrCtrl = nvrMap ? undefined : mainNvr.value;
  const base = { ...props, nvrController: nvrCtrl, timelineContainerId: TIMELINE_CONTAINER_A };
  if (swapped.value) {
    return { ...base, ...overlayProps };
  }
  return {
    ...base,
    toolbarPipToggleButton: pipEnabled.value,
    toolbarPipToggleActive: showPip.value,
  };
});

const propsB = computed(() => {
  const base = { ...props, cameraInfo: pipCameraName.value ?? props.cameraInfo, nvrController: pipNvrController, timelineContainerId: TIMELINE_CONTAINER_B };
  if (swapped.value) {
    return {
      ...base,
      toolbarPipToggleButton: pipEnabled.value,
      toolbarPipToggleActive: showPip.value,
    };
  }
  return { ...base, ...overlayProps };
});

const activeCard = computed(() => (swapped.value ? cardBRef.value : cardARef.value));
const timelineTarget = computed(() => `#${swapped.value ? TIMELINE_CONTAINER_B : TIMELINE_CONTAINER_A}`);

function swap() {
  if (!hasPipSource.value) return;
  // another camera takes over the whole view, timeline and recordings included
  if (pipCameraName.value) {
    emit('openCamera', pipCameraName.value);
    return;
  }
  // timeline and fullscreen belong to the main card, the overlay never has either
  const previous = activeCard.value;
  const timelineOpen = previous?.timelineState ?? false;
  const fullscreen = previous?.isFullscreen ?? false;
  if (timelineOpen) previous?.toggleTimeline();
  if (fullscreen) previous?.toggleFs();
  swapped.value = !swapped.value;
  const next = activeCard.value;
  if (fullscreen && !next?.isFullscreen) next?.toggleFs();
  if (timelineOpen && !next?.timelineState) next?.toggleTimeline();
  emit('swap');
}

function togglePip(state?: boolean) {
  const newState = state !== undefined ? state : !showPip.value;
  showPip.value = newState;
}

function onExpand(expanded: boolean) {
  emit('expand', expanded);
}

function onStreamALoaded(state: boolean) {
  if (!swapped.value) {
    emit('streamFinishedLoading', state);
  }
}

function onStreamBLoaded(state: boolean) {
  if (swapped.value) {
    emit('streamFinishedLoading', state);
  }
}

function togglePlay() {
  return activeCard.value?.togglePlay();
}
function toggleSourceRole(state?: StreamingRole) {
  return activeCard.value?.toggleSourceRole(state);
}
function togglePictureInPicture() {
  return activeCard.value?.togglePictureInPicture();
}
function toggleStreamingMode(state?: CuiCameraCardModels['streamingMode']) {
  return activeCard.value?.toggleStreamingMode(state);
}
function toggleFs() {
  return activeCard.value?.toggleFs();
}
function toggleMute(state?: boolean) {
  return activeCard.value?.toggleMute(state);
}
function toggleMicrophone(state?: boolean, enableSpeaker?: boolean) {
  return activeCard.value?.toggleMicrophone(state, enableSpeaker);
}
function toggleShortcuts() {
  return activeCard.value?.toggleShortcuts();
}
function togglePtz() {
  return activeCard.value?.togglePtz();
}
function toggleFastForward() {
  return activeCard.value?.toggleFastForward();
}
function toggleRewind() {
  return activeCard.value?.toggleRewind();
}
function toggleBbox(state?: boolean) {
  return activeCard.value?.toggleBbox(state);
}
function toggleZones() {
  return activeCard.value?.toggleZones();
}
function toggleTimeline() {
  return activeCard.value?.toggleTimeline();
}
function timelineScroll(scrolling: boolean) {
  return activeCard.value?.timelineScroll(scrolling);
}
function captureScreenshot() {
  return activeCard.value?.captureScreenshot();
}
function askAssistant() {
  return activeCard.value?.askAssistant();
}

watch(activityModeA, (val) => (activityMode.value = val));

watch(activityMode, (val) => (activityModeA.value = val));

watch(streamingModeA, (val) => (streamingMode.value = val));

watch(streamingMode, (val) => {
  streamingModeA.value = val;
  streamingModeB.value = val;
});

watch(
  pipSourceRoleResolved,
  (role) => {
    if (role) {
      sourceRoleB.value = role;
    }
  },
  { immediate: true },
);

defineExpose({
  swapped,
  showPip,
  cardA: cardARef,
  cardB: cardBRef,
  swap,
  togglePip,
  togglePlay,
  toggleSourceRole,
  togglePictureInPicture,
  toggleStreamingMode,
  toggleFs,
  toggleMute,
  toggleMicrophone,
  toggleShortcuts,
  togglePtz,
  toggleFastForward,
  toggleRewind,
  toggleBbox,
  toggleZones,
  toggleTimeline,
  micActive: computed(() => activeCard.value?.micActive ?? false),
  streamHasIntercom: computed(() => activeCard.value?.streamHasIntercom ?? false),
  micButtonDisabled: computed(() => activeCard.value?.micButtonDisabled ?? true),
  isFullscreen: computed(() => activeCard.value?.isFullscreen ?? false),
  swipeBackEnabled: computed(() => activeCard.value?.swipeBackEnabled ?? false),
  timelineState: computed(() => activeCard.value?.timelineState),
  timelineTarget,
  timelineScroll,
  captureScreenshot,
  askAssistant,
});
</script>

<style scoped>
.cui-pip-wrapper {
  position: relative;
  height: 100%;
  min-width: 0;
}

.pip-main-position {
  position: relative;
  width: 100%;
  height: 100%;
  z-index: 1;
}

.pip-overlay-position {
  position: absolute;
  bottom: var(--pip-bottom, 8px);
  left: 8px;
  width: 25%;
  min-width: 140px;
  max-width: 220px;
  height: auto;
  z-index: 10;
  border-radius: 0.5rem;
  overflow: hidden;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
  border: 2px solid var(--p-surface-300);
  transition: bottom 0.2s ease;
}

.pip-overlay-fullscreen {
  width: 22%;
  min-width: 96px;
}

.pip-overlay-position :deep(.cui-media-notice__icon svg) {
  width: 24px;
  height: 24px;
}

:deep(.dark) .pip-overlay-position {
  border-color: var(--p-surface-600);
}
</style>
