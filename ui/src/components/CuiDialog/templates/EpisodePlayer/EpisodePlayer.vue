<template>
  <CameraStreamEvent v-if="matchView" ref="matchViewRef" :camera="matchView.camera" :event-timestamp="matchView.timestamp" :similar-pick="matchView.pick" />
  <div v-else class="episode-player-container" :class="{ 'with-similar': findOpen && !mdBreakpoint }">
    <div
      ref="stageRef"
      class="relative w-full bg-black"
      :class="[mdBreakpoint && stageZoomingIn ? 'overflow-visible' : 'overflow-hidden', { 'native-pip': pipActive }]"
      :style="(mdBreakpoint && stageContainerStyle) || { aspectRatio: stageFrame ?? stageAspect }"
    >
      <VueZoomable
        data-native-pip-keep
        v-model:pan="panValue"
        v-model:zoom="zoomValue"
        :disabled="mdBreakpoint"
        :pan-enabled="zoomValue > 1"
        :enable-control-button="false"
        :dbl-click-enabled="false"
        :min-zoom="1"
        :max-zoom="MAX_ZOOM"
        :selector="mdBreakpoint ? 'disabled' : `[data-zoomable-content='${zoomId}']`"
        zoom-origin="pointer"
        class="absolute inset-0 flex items-center justify-center"
        :class="{ 'zoom-constraining': isConstraining, 'zoom-dragging': dragging, 'resizable-mode touch-none': mdBreakpoint }"
        @panned="onZoomPan"
        @zoom="onZoomPan"
        @dblclick="mdBreakpoint ? onStageDoubleClick($event) : resetZoom()"
        @pointerdown="onDragStart"
        @pointerup.self="onBarsTap"
        @touchstart="onStageTouchStart"
        @touchmove="onStageTouchMove"
        @touchend="onStageTouchEnd"
        @mousedown="onStageMouseDown"
        @wheel="onStageWheel"
      >
        <div
          ref="stageContentRef"
          :data-zoomable-content="zoomId"
          class="relative shrink-0"
          :class="{ 'w-full h-full': !mdBreakpoint, 'cursor-crosshair': findArmed }"
          :style="mdBreakpoint ? stageContentStyle : framedContentStyle"
          @pointerdown="onStagePointerDown"
          @pointermove="longPress.move"
          @pointerup="longPress.up"
          @pointercancel="longPress.up"
          @contextmenu="onStageContextMenu"
          @click="onStageClick"
        >
          <div v-for="id in memberCameraIds" v-show="id === visibleCameraId" :key="id" :ref="(el) => setStageEl(id, el as HTMLElement | null)" class="absolute inset-0" />
          <CuiPolygon v-if="privacyZones.length" class="absolute inset-0 z-[2] pointer-events-none" :camera-zones="[]" :privacy-zones="privacyZones" />
          <CuiSimilarPicker
            v-if="frozen && visibleCamera"
            class="z-[3]"
            :camera="visibleCamera"
            :frame="still"
            :point="stillPoint"
            still
            continuable
            @pick="pickFrozen"
            @continue="releaseFrozen(true)"
          />
        </div>
      </VueZoomable>

      <div
        data-native-pip-keep
        class="absolute inset-0 z-[3] bg-black pointer-events-none transition-opacity duration-300"
        :class="transitioning ? 'opacity-100' : 'opacity-0'"
      />

      <CuiPipCover v-if="pipCovered" />

      <div v-if="showSpinner" class="absolute inset-0 z-[3] flex items-center justify-center pointer-events-none">
        <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
      </div>

      <div v-else-if="notice" class="absolute inset-0 z-[3] flex items-center justify-center bg-black/60 pointer-events-none">
        <CuiMediaNotice :title="t(notice.title)" :hint="t(notice.hint)">
          <template #icon><component :is="notice.icon" /></template>
        </CuiMediaNotice>
      </div>

      <Transition name="fade-2">
        <div v-if="minimapStyle" class="zoom-minimap" :class="{ 'zoom-minimap-raised': showControl }">
          <div class="zoom-minimap-viewport" :style="minimapStyle" />
        </div>
      </Transition>

      <Transition name="fade-2">
        <div v-if="showControl && !frozen" class="cui-top-line absolute top-0 left-0 right-0 p-3 z-[3] flex items-center gap-2 pointer-events-none">
          <span class="text-sm font-semibold p-2 bg-black/60 rounded-xl text-white truncate">{{ activeCameraName }}</span>
          <span class="ml-auto text-sm font-medium p-2 bg-black/60 rounded-xl text-white tabular-nums shrink-0">{{ clockLabel }}</span>
        </div>
      </Transition>

      <Transition name="fade-2">
        <div v-if="showControl" class="absolute bottom-0 inset-x-0 z-[5] dark-mode">
          <div class="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent pointer-events-none" />
          <div class="relative flex items-center gap-1 px-3 pb-2 pt-6">
            <div class="flex items-center gap-0.5">
              <Button fluid text severity="contrast" class="control-bar-btn" @click="jumpBlock(-1)">
                <template #icon>
                  <i-mdi:skip-previous class="w-[18px] h-[18px]" />
                </template>
              </Button>
              <Button fluid text severity="contrast" class="control-bar-btn" @click="togglePlay">
                <template #icon>
                  <i-basil:pause-solid v-if="isPlaying" class="w-[18px] h-[18px]" />
                  <i-basil:play-solid v-else class="w-[18px] h-[18px]" />
                </template>
              </Button>
              <Button fluid text severity="contrast" class="control-bar-btn" @click="jumpBlock(1)">
                <template #icon>
                  <i-mdi:skip-next class="w-[18px] h-[18px]" />
                </template>
              </Button>
            </div>

            <div class="flex-1" />

            <Button
              v-if="canFind"
              v-tooltip.top="{ value: t('search.picture.find_object') }"
              fluid
              text
              severity="contrast"
              class="control-bar-btn"
              :class="{ '!text-primary': findOpen }"
              @click="find.toggleView()"
            >
              <template #icon>
                <i-tabler:zoom-scan class="w-[18px] h-[18px]" />
              </template>
            </Button>

            <Button
              v-if="availableAngle || angleCameraId"
              v-tooltip.top="{ value: t('recordings.page.second_angle') }"
              fluid
              text
              severity="contrast"
              class="control-bar-btn"
              :class="{ 'angle-active': angleCameraId }"
              @click="toggleAngle"
            >
              <template #icon>
                <i-mdi:camera-flip-outline class="w-[18px] h-[18px]" />
              </template>
            </Button>

            <Button
              v-if="nativePip"
              v-tooltip.top="{ value: pipCovered ? t('live.player.hide_pip') : t('live.player.show_pip') }"
              fluid
              text
              severity="contrast"
              class="control-bar-btn"
              @click="togglePip"
            >
              <template #icon>
                <i-fluent:picture-in-picture-16-filled v-if="pipCovered" class="w-[18px] h-[18px]" />
                <i-fluent:picture-in-picture-16-regular v-else class="w-[18px] h-[18px]" />
              </template>
            </Button>

            <Button fluid text severity="contrast" class="control-bar-btn" @click="muted = !muted">
              <template #icon>
                <i-heroicons:speaker-wave-16-solid v-if="!muted" class="w-[18px] h-[18px]" />
                <i-heroicons:speaker-x-mark-16-solid v-else class="w-[18px] h-[18px]" />
              </template>
            </Button>
          </div>
        </div>
      </Transition>
    </div>

    <div class="relative px-3 pt-3 pb-2">
      <div
        v-if="mdBreakpoint"
        class="absolute left-0 right-0 top-0 h-3 flex items-center justify-center cursor-ns-resize touch-none z-20"
        @mousedown="onStageResizeStart"
        @touchstart.passive="onStageResizeTouchStart"
      >
        <div class="w-9 h-1 rounded-full bg-surface-400/50" />
      </div>
      <div
        ref="stripRef"
        class="relative h-[36px] rounded-lg bg-white/5 cursor-pointer select-none touch-none overflow-hidden"
        @pointerdown="onStripPointerDown"
        @pointermove="onStripPointerMove"
        @pointerup="onStripPointerUp"
        @pointercancel="onStripPointerCancel"
      >
        <div
          v-for="(block, i) in blocks"
          :key="i"
          class="absolute top-[3px] bottom-[3px] rounded-[4px] flex items-center justify-center overflow-hidden pointer-events-none"
          :class="i === blockIndex ? 'bg-primary-500/60' : 'bg-primary-500/25'"
          :style="{ left: `${chips[i].left + 1}px`, width: `${Math.max(chips[i].width - 2, 2)}px` }"
        >
          <span v-if="chips[i].width > 26" class="text-[10px] font-medium text-white/90 truncate px-1.5">{{ cameraName(block.cameraId) }}</span>
        </div>
        <div class="absolute top-0 bottom-0 w-[2px] bg-white z-[2] pointer-events-none rounded-full" :style="{ left: `${playheadPx}px` }" />
      </div>
      <div class="flex justify-between mt-1 text-[10px] text-muted tabular-nums">
        <span>{{ formatTimeWithSeconds(firstBlockMs) }}</span>
        <span>{{ formatTimeWithSeconds(lastBlockMs) }}</span>
      </div>
    </div>

    <template v-if="mdBreakpoint">
      <div ref="pagesRef" class="episode-pages" :class="{ 'episode-pages-last': pages.length < 2 }">
        <CuiFindObjectView v-if="findOpen" layout="grid" @open="openFindMatch" @show-all="showAllSimilar" />
        <EpisodeStory v-else :title="episode.description?.title" :description="episode.description?.description" :chapters :active="blockIndex" @select="jumpTo" />
      </div>

      <div v-if="pages.length > 1" role="tablist" :aria-label="t('timeline.page.views')" class="episode-dots">
        <button
          v-for="view in pages"
          :key="view"
          type="button"
          role="tab"
          :aria-selected="view === page"
          :aria-label="view === 'find' ? t('search.picture.find_object') : t('recordings.page.story')"
          class="episode-dot"
          @click="showPage(view)"
        >
          <span :class="{ 'is-active': view === page, 'has-matches': view === 'find' && find.count.value }" />
        </button>
      </div>
    </template>

    <template v-else>
      <div v-if="episode.description?.description" class="w-full px-4 pb-3 flex gap-2 items-start">
        <i-tabler:sparkles class="w-4 h-4 shrink-0 mt-0.5 text-color" />
        <p class="flex-1 min-w-0 text-xs text-muted text-wrap">{{ episode.description.description }}</p>
      </div>

      <CuiFindObjectView v-if="findOpen" layout="grid" class="similar-side" @open="openFindMatch" @show-all="showAllSimilar" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { createNvrPlayback, playheadUs, useRecordingExport } from '@camera.ui/nvr';
import VueZoomable from 'vue-zoomable';
import DownloadIcon from '~icons/tabler/download';
import TraceIcon from '~icons/tabler/list-search';

import { playerFrame } from '@/common/cameraOptions.js';
import { formatDuration, formatTimeWithSeconds } from '@/common/format.js';
import { nativePip } from '@/common/pipService.js';
import { extractErrorMessage, randomLetter } from '@/common/utils.js';
import { FindObjectKey } from '@/components/CuiFindObjectView/types.js';
import { PLAYBACK_NOTICES } from '@/components/CuiMediaNotice/types.js';
import { SIMILAR_PANEL_WIDTH } from '@/components/CuiSimilarResults/types.js';
import { episodeCameraIds } from '@/utils/episodeCameras.js';
import { frozenReaction } from '@/utils/frozenPicture.js';
import { hapticImpact } from '@/common/haptics.js';
import { createLongPress } from '@/utils/longPress.js';
import { awaitingPicture, noticeKey, playStep, showsPosition } from './playback.js';
import EpisodeStory from './EpisodeStory.vue';

import type { PipContent } from '@/common/pipService.js';
import type CameraStreamEventView from '@/components/CuiDialog/templates/CameraStreamEvent/CameraStreamEvent.vue';
import type { FindPick } from '@/components/CuiFindObjectView/types.js';
import type { SimilarSearchRequest } from '@/components/CuiSimilarPicker/types.js';
import type { SimilarResultOpen } from '@/components/CuiSimilarResults/types.js';
import type { DialogRefProps } from '@/composables/useCuiDialog.js';
import type { NvrPlayback } from '@camera.ui/nvr';
import type { DBCamera } from '@shared/types';
import type { DynamicDialogInstance } from 'openvue/dynamicdialogoptions';
import type { Ref } from 'vue';
import type { EpisodeChapter, EpisodePage, EpisodePlayerProps, PlayStep, TimelineBlock } from './types.js';

const props = defineProps<EpisodePlayerProps>();

const log = useLogger();
const toast = useCuiToast();
const { t } = useI18n();

const dialogRef = inject<Ref<DynamicDialogInstance>>('dialogRef')!;
const dialogRefProps = inject<DialogRefProps>('dialogRefProps')!;
const dialogTitle = inject<Ref<string> | undefined>('dialogTitle', undefined);

const { isAvailable: nvrAvailable, exportEpisode } = useRecordingExport();
const { openEpisodeTrace } = useEpisodeTraceDialog();
const { openSimilarSearch } = useSimilarSearchRoute();
const { mdBreakpoint } = useSharedCuiBreakpoint();

const BLOCK_TAIL_MS = 2000;
const BLOCK_HEAD_MS = 1500;
const BLOCK_GAP_MS = 10000;
const SLICE_MIN_MS = 4000;
const PRELOAD_AHEAD_MS = 4000;
const similarPanelWidth = `${SIMILAR_PANEL_WIDTH}px`;
const HANDOFF_WAIT_MS = 1200;
const TRANSITION_MAX_MS = 1500;
const LEAD_RESYNC_MS = 1500;
const JUMP_FRAME_TOLERANCE_MS = 5000;

const memberCameraIds = episodeCameraIds(props.episode.members);
const angleBlocks = (props.episode.blocks ?? []).filter((block) => block.secondAngle);
const blocks = buildBlocks();
const totalMs = Math.max(
  blocks.reduce((sum, block) => sum + (block.endMs - block.startMs), 0),
  1,
);
const firstBlockMs = blocks[0]?.startMs ?? props.episode.startTime;
const lastBlockMs = blocks[blocks.length - 1]?.endMs ?? props.episode.endTime;
const chapters: EpisodeChapter[] = blocks.map((block) => ({
  camera: cameraName(block.cameraId),
  time: formatTimeWithSeconds(block.startMs),
  duration: durationLabel(block.endMs - block.startMs),
}));

const stageRef = useTemplateRef('stageRef');
const stageContentRef = useTemplateRef('stageContentRef');
const stripRef = useTemplateRef('stripRef');
const pagesRef = useTemplateRef('pagesRef');
const blockIndex = ref(0);
const playheadMs = ref(firstBlockMs);
const angleCameraId = ref<string | null>(null);
const mode = ref<NvrPlayback['mode']['value']>('idle');

const muted = ref(true);
const ended = ref(false);
const scrubbing = ref(false);
const panValue = ref({ x: 0, y: 0 });
const zoomValue = ref(1);
const lastZoom = ref(1);
const isConstraining = ref(false);

const isDownloading = ref(false);
const transitioning = ref(false);
const dragging = ref(false);
const matchView = shallowRef<{ camera: DBCamera; timestamp: number; pick: Pick<FindPick, 'camera' | 'request'> }>();
const matchViewRef = useTemplateRef<InstanceType<typeof CameraStreamEventView>>('matchViewRef');
let panAtPointerDown = { x: 0, y: 0 };
let tapByTouch = false;

const find = useFindObject();
const findOpen = computed(() => find.segment.value === 'find');
const page = computed<EpisodePage>(() => (findOpen.value ? 'find' : 'story'));

provide(FindObjectKey, find);
useDialogSidePanel(() => findOpen.value, SIMILAR_PANEL_WIDTH);

const stageSize = useElementSize(stageRef);
const pictureSize = useElementSize(stageContentRef);
const controls = useControlsVisibility(stageRef);
useTabSwipe(
  pagesRef,
  (direction) => {
    if (pages.value.length > 1) showPage(direction === 'left' ? 'find' : 'story');
  },
  { exclude: ['.p-slider'] },
);
const stripWidth = useElementSize(stripRef).width;
const {
  zoomingIn: stageZoomingIn,
  containerStyle: stageContainerStyle,
  contentStyle: stageContentStyle,
  minimapStyle,
  onTouchStart: onStageTouchStart,
  onTouchMove: onStageTouchMove,
  onTouchEnd: onStageTouchEnd,
  onDoubleClick: onStageDoubleClick,
  onMouseDown: onStageMouseDown,
  onWheel: onStageWheel,
  onResizeStart: onStageResizeStart,
  onResizeTouchStart: onStageResizeTouchStart,
} = useResizableZoom({
  container: stageRef,
  content: stageContentRef,
  aspectRatio: () => stageAspect.value,
  frame: () => stageFrame.value,
  enabled: mdBreakpoint,
  zoom: zoomValue,
  pan: panValue,
});

const stageEls = new Map<string, HTMLElement>();
const claimReleases: (() => void)[] = [];
let playbackStarted = false;
let wasPlayingBeforeScrub = false;
let lastScrubSent = 0;
let scrubPosMs = 0;
let handoffStartedAt = 0;
let transitionStartedAt = 0;
const MAX_ZOOM = 5;
const zoomId = randomLetter();

const currentBlock = computed(() => blocks[blockIndex.value]);
const activeCameraId = computed(() => currentBlock.value?.cameraId ?? memberCameraIds[0] ?? '');
const visibleCameraId = ref(activeCameraId.value);

const positionMs = computed(() => (currentBlock.value ? currentBlock.value.offsetMs + (playheadMs.value - currentBlock.value.startMs) : 0));

const availableAngle = computed(() => {
  const block = currentBlock.value;
  if (!block) return undefined;
  const t = playheadMs.value;
  return angleBlocks.find((angle) => angle.cameraId !== block.cameraId && angle.startMs <= t && t <= angle.endMs)?.cameraId;
});

const preloadBlock = computed(() => {
  const block = currentBlock.value;
  const next = blocks[blockIndex.value + 1];
  if (mode.value !== 'play' || !block || !next || next.cameraId === activeCameraId.value) return undefined;
  return block.endMs - playheadMs.value <= PRELOAD_AHEAD_MS ? next : undefined;
});

const leadId = computed(() => angleCameraId.value ?? activeCameraId.value);
const drivenIds = computed(() => (angleCameraId.value ? [activeCameraId.value, angleCameraId.value] : [activeCameraId.value]));
const keptIds = computed(() => new Set([...drivenIds.value, visibleCameraId.value, preloadBlock.value?.cameraId]));

const controllers = new Map(memberCameraIds.map((id) => [id, createNvrPlayback(id, { sourceRole: 'auto' })]));
const leadCtrl = computed(() => controllers.get(leadId.value));
const visibleCtrl = computed(() => controllers.get(visibleCameraId.value));

const isPlaying = computed(() => mode.value === 'play');
const visibleCamera = computed(() => props.cameraById.get(visibleCameraId.value));
const privacyZones = computed(() => visibleCamera.value?.zones?.privacy ?? []);
const canFind = computed(() => find.available.value && Boolean(visibleCamera.value?.assignments?.object));
const pages = computed<EpisodePage[]>(() => (canFind.value || findOpen.value ? ['story', 'find'] : ['story']));

const {
  frozen,
  still,
  point: stillPoint,
  freezeAt,
  follow: followFrozen,
  release: releaseFrozen,
  stillPosition,
  pick: pickFrozen,
} = useFrozenPicture({
  camera: () => visibleCamera.value,
  box: () => stageContentRef.value,
  capture: () => visibleCtrl.value?.captureSnapshot(),
  position: () => ({ from: 'playback', atMs: playheadMs.value }),
  privacyZones: () => privacyZones.value,
  pause: () => {
    if (mode.value === 'play') pause();
  },
  resume,
  settled: () => {
    const ctrl = visibleCtrl.value;
    return Boolean(!scrubbing.value && ctrl && ctrl.frameTimestamp.value > 0 && Math.abs(ctrl.frameTimestamp.value / 1000 - playheadMs.value) < JUMP_FRAME_TOLERANCE_MS);
  },
  find,
});

const canLongPress = computed(() => canFind.value && !frozen.value);
const findArmed = computed(() => canLongPress.value && find.armed.value);

const longPress = createLongPress({
  onPress: ({ clientX, clientY }) => {
    if (!canLongPress.value) return;
    hapticImpact('medium');
    freezeAt(clientX, clientY);
    find.openView();
  },
  onTouchTap: ({ clientX, clientY }) => {
    if (!findArmed.value || panMoved()) return false;
    freezeAt(clientX, clientY);
    return true;
  },
});
const showControl = controls.visible;
const showSpinner = computed(() => {
  if (scrubbing.value) return false;
  if (mode.value === 'idle' || transitioning.value) return true;
  return Boolean(leadCtrl.value && awaitingPicture(leadCtrl.value));
});

const notice = computed(() => {
  const key = visibleCtrl.value && noticeKey(visibleCtrl.value);
  return key ? PLAYBACK_NOTICES[key] : undefined;
});

const stageAspect = computed(() => {
  return props.cameraById.get(visibleCameraId.value)?.interfaceSettings.aspectRatio.replace(':', '/') ?? '16/9';
});

const stageFrame = computed(() => playerFrame(visibleCamera.value?.interfaceSettings.playerFormat));

const framedContentStyle = computed(() => {
  if (!stageFrame.value) return undefined;
  const [w, h] = stageAspect.value.split('/').map(Number);
  const share = w / h / stageFrame.value;
  return { width: `${Math.min(share, 1) * 100}%`, height: `${Math.min(1 / share, 1) * 100}%` };
});

const {
  active: pipActive,
  covered: pipCovered,
  toggle: togglePip,
} = usePipPlayer({
  element: () => stageRef.value,
  main: () => !matchView.value,
  playing: () => (isPlaying.value ? 'recording' : undefined),
  loading: () => showSpinner.value,
  aspectRatio: () => stageAspect.value,
  hasPrivacyZones: () => memberCameraIds.some((id) => Boolean(props.cameraById.get(id)?.zones?.privacy?.length)),
  content: pipContent,
  handOver: () => {
    if (isPlaying.value) pause();
  },
  takeBack: ({ cameraId, positionMs: atMs, paused }) => {
    const block = blocks.find((b) => b.cameraId === cameraId && atMs !== undefined && atMs >= b.startMs && atMs <= b.endMs) ?? currentBlock.value;
    if (!block || atMs === undefined) return;
    seekTo(block.offsetMs + clamp(atMs, block.startMs, block.endMs) - block.startMs, !paused);
  },
});

const activeCameraName = computed(() => cameraName(visibleCameraId.value));

const clockLabel = computed(() => formatTimeWithSeconds(playheadMs.value));

const chips = computed(() => {
  const width = stripWidth.value;
  const durations = blocks.map((block) => block.endMs - block.startMs);
  const px = new Array<number>(blocks.length).fill(0);

  if (width > 0 && blocks.length > 0) {
    const floor = Math.min(14, width / blocks.length);
    let flexible = blocks.map((_, i) => i);
    for (;;) {
      const room = width - floor * (blocks.length - flexible.length);
      const total = flexible.reduce((sum, i) => sum + durations[i], 0);
      const under = flexible.filter((i) => (durations[i] / total) * room < floor);
      if (total <= 0 || flexible.length === 0) {
        for (const i of flexible) px[i] = room / Math.max(flexible.length, 1);
        break;
      }
      if (under.length === 0) {
        for (const i of flexible) px[i] = (durations[i] / total) * room;
        break;
      }
      for (const i of under) px[i] = floor;
      flexible = flexible.filter((i) => !under.includes(i));
    }
    for (let i = 0; i < px.length; i++) if (px[i] === 0) px[i] = floor;
  }

  let left = 0;
  return px.map((w) => {
    const chip = { left, width: w };
    left += w;
    return chip;
  });
});

const playheadPx = computed(() => {
  const block = currentBlock.value;
  const chip = chips.value[blockIndex.value];
  if (!block || !chip) return 0;
  const frac = (playheadMs.value - block.startMs) / Math.max(block.endMs - block.startMs, 1);
  return chip.left + clamp(frac, 0, 1) * chip.width;
});

function resetZoom(): void {
  lastZoom.value = 1;
  zoomValue.value = 1;
  panValue.value = { x: 0, y: 0 };
}

function onDragStart(event: PointerEvent | TouchEvent): void {
  if (dragging.value) return;
  const isTouch = event.type === 'touchstart' || (event as PointerEvent).pointerType !== 'mouse';
  if (!isTouch && zoomValue.value <= 1) return;

  dragging.value = true;
  const end = (): void => {
    dragging.value = false;
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    window.removeEventListener('touchend', end);
    window.removeEventListener('touchcancel', end);
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  window.addEventListener('touchend', end);
  window.addEventListener('touchcancel', end);
}

function constrainPan(pan: { x: number; y: number }, zoom: number): { x: number; y: number } {
  const maxX = Math.max(0, (pictureSize.width.value * zoom - stageSize.width.value) / 2);
  const maxY = Math.max(0, (pictureSize.height.value * zoom - stageSize.height.value) / 2);
  return {
    x: Math.max(-maxX, Math.min(maxX, pan.x)),
    y: Math.max(-maxY, Math.min(maxY, pan.y)),
  };
}

function onZoomPan(event: { zoom: number; pan: { x: number; y: number } }): void {
  if (isConstraining.value) return;

  let zoom = Math.max(1, Math.min(event.zoom, MAX_ZOOM));
  if (zoom < 1.02) zoom = 1;
  const clamped = Math.abs(event.zoom - zoom) > 0.001;

  if (zoom <= 1) {
    lastZoom.value = 1;
    if (panValue.value.x !== 0 || panValue.value.y !== 0 || zoomValue.value !== 1) {
      isConstraining.value = true;
      resetZoom();
      requestAnimationFrame(() => setTimeout(() => (isConstraining.value = false), 150));
    }
    return;
  }

  const pan = { x: event.pan.x, y: event.pan.y };
  if (zoom < lastZoom.value && lastZoom.value > 1) {
    const scale = (zoom - 1) / (lastZoom.value - 1);
    pan.x = panValue.value.x * scale;
    pan.y = panValue.value.y * scale;
  }
  lastZoom.value = zoom;

  const constrained = constrainPan(pan, zoom);
  if (clamped) {
    isConstraining.value = true;
    zoomValue.value = zoom;
    panValue.value = constrained;
    requestAnimationFrame(() => setTimeout(() => (isConstraining.value = false), 100));
  } else {
    panValue.value = constrained;
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

function cameraName(id: string): string {
  return props.cameraById.get(id)?.name ?? id;
}

function buildBlocks(): TimelineBlock[] {
  const told = props.episode.blocks?.filter((block) => !block.secondAngle && block.endMs > block.startMs) ?? [];
  const source = told.length ? told.map((block) => ({ cameraId: block.cameraId, startMs: block.startMs, endMs: block.endMs })) : blocksFromMembers();

  let offsetMs = 0;
  return source.map((block, i) => {
    const before = i > 0 ? block.startMs - source[i - 1].endMs : Number.POSITIVE_INFINITY;
    const after = i + 1 < source.length ? source[i + 1].startMs - block.endMs : Number.POSITIVE_INFINITY;
    const startMs = block.startMs - Math.min(BLOCK_HEAD_MS, Math.max(before / 2, 0));
    const endMs = block.endMs + Math.min(BLOCK_TAIL_MS, Math.max(after / 2, 0));
    const entry = { cameraId: block.cameraId, startMs, endMs, offsetMs };
    offsetMs += endMs - startMs;
    return entry;
  });
}

function blocksFromMembers(): { cameraId: string; startMs: number; endMs: number }[] {
  const byCamera = new Map<string, [number, number][]>();
  for (const member of props.episode.members) {
    const spans: [number, number][] = member.segmentSpans?.length
      ? member.segmentSpans.map((span) => [span.firstSeen, span.lastSeen])
      : [[member.firstSeen, member.lastSeen]];
    byCamera.set(member.cameraId, [...(byCamera.get(member.cameraId) ?? []), ...spans]);
  }

  const built: { cameraId: string; startMs: number; endMs: number }[] = [];
  for (const [cameraId, spans] of byCamera) {
    spans.sort((a, b) => a[0] - b[0]);
    let current = { cameraId, startMs: spans[0][0], endMs: spans[0][1] };
    for (const [firstSeen, lastSeen] of spans.slice(1)) {
      if (firstSeen - current.endMs <= BLOCK_GAP_MS) {
        current.endMs = Math.max(current.endMs, lastSeen);
        continue;
      }
      built.push(current);
      current = { cameraId, startMs: firstSeen, endMs: lastSeen };
    }
    built.push(current);
  }
  built.sort((a, b) => a.startMs - b.startMs || a.cameraId.localeCompare(b.cameraId));
  return interleave(built);
}

function interleave(source: { cameraId: string; startMs: number; endMs: number }[]): { cameraId: string; startMs: number; endMs: number }[] {
  if (source.length < 2) return source;

  const cuts = [...new Set(source.flatMap((block) => [block.startMs, block.endMs]))].sort((a, b) => a - b);
  const told: { cameraId: string; startMs: number; endMs: number }[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const startMs = cuts[i];
    const endMs = cuts[i + 1];
    const at = (startMs + endMs) / 2;
    const holder = source.reduce<{ cameraId: string; startMs: number; endMs: number } | undefined>(
      (best, block) => (block.startMs <= at && at <= block.endMs && (!best || block.startMs > best.startMs) ? block : best),
      undefined,
    );
    if (!holder) continue;
    const last = told[told.length - 1];
    if (last && last.cameraId === holder.cameraId && last.endMs === startMs) {
      last.endMs = endMs;
      continue;
    }
    told.push({ cameraId: holder.cameraId, startMs, endMs });
  }
  return mergeShortSlices(told);
}

function mergeShortSlices(told: { cameraId: string; startMs: number; endMs: number }[]): { cameraId: string; startMs: number; endMs: number }[] {
  for (;;) {
    const counts = new Map<string, number>();
    for (const block of told) counts.set(block.cameraId, (counts.get(block.cameraId) ?? 0) + 1);

    const short = told.findIndex((block) => block.endMs - block.startMs < SLICE_MIN_MS && (counts.get(block.cameraId) ?? 0) > 1);
    if (short < 0) break;
    if (short > 0 && told[short - 1].endMs === told[short].startMs) told[short - 1].endMs = told[short].endMs;
    told.splice(short, 1);
  }

  const joined: { cameraId: string; startMs: number; endMs: number }[] = [];
  for (const block of told) {
    const last = joined[joined.length - 1];
    if (last && last.cameraId === block.cameraId && last.endMs === block.startMs) {
      last.endMs = block.endMs;
      continue;
    }
    joined.push(block);
  }
  return joined;
}

function blockAt(posMs: number): number {
  for (let i = blocks.length - 1; i >= 0; i--) {
    if (posMs >= blocks[i].offsetMs) return i;
  }
  return 0;
}

function durationLabel(ms: number): string {
  return formatDuration(Math.max(Math.round(ms / 1000), 1) * 1000, 'narrow');
}

function setStageEl(id: string, el: HTMLElement | null): void {
  if (el) stageEls.set(id, el);
  else stageEls.delete(id);
}

function setPosition(posMs: number): void {
  const bounded = clamp(posMs, 0, totalMs);
  const index = blockAt(bounded);
  const block = blocks[index];
  if (!block) return;
  if (block.cameraId !== currentBlock.value?.cameraId) angleCameraId.value = null;
  blockIndex.value = index;
  playheadMs.value = clamp(block.startMs + (bounded - block.offsetMs), block.startMs, block.endMs);
}

function drivenControllers(): NvrPlayback[] {
  return drivenIds.value.flatMap((id) => controllers.get(id) ?? []);
}

function freezeOthers(): void {
  // a camera that left the story holds its last frame until the next one shows
  for (const [id, ctrl] of controllers) {
    if (!drivenIds.value.includes(id) && ctrl.mode.value === 'play') ctrl.pause();
  }
}

function playAt(posMs: number): void {
  setPosition(posMs);
  mode.value = 'play';
  ended.value = false;
  for (const ctrl of drivenControllers()) ctrl.play(playheadMs.value * 1000);
  freezeOthers();
}

function scrubAt(posMs: number): void {
  setPosition(posMs);
  mode.value = 'scrub';
  ended.value = false;
  for (const ctrl of drivenControllers()) ctrl.scrub(playheadMs.value * 1000, true);
  freezeOthers();
}

function pause(): void {
  const lead = leadCtrl.value;
  const block = currentBlock.value;
  if (lead && block) followLead(lead, block);
  mode.value = 'pause';
  for (const ctrl of drivenControllers()) {
    if (ctrl.mode.value === 'play') ctrl.pause();
  }
}

function resume(): void {
  mode.value = 'play';
  ended.value = false;
  for (const ctrl of drivenControllers()) {
    if (ctrl.mode.value === 'pause') ctrl.resume();
    else if (ctrl.mode.value !== 'play') ctrl.play(playheadMs.value * 1000);
  }
}

function stopAll(): void {
  mode.value = 'idle';
  for (const ctrl of controllers.values()) ctrl.stop();
}

function finish(): void {
  beginHandoffTransition();
  scrubAt(0);
  ended.value = true;
}

function followLead(lead: NvrPlayback, block: TimelineBlock): PlayStep {
  const positionMs = playheadUs(lead) / 1000;
  const step = playStep(lead, positionMs, block, blocks[blockIndex.value + 1]);
  if (step === 'follow') playheadMs.value = clamp(positionMs, block.startMs, block.endMs);
  return step;
}

function tick(): void {
  trySyncVisibleCamera();
  const lead = leadCtrl.value;
  const block = currentBlock.value;
  if (scrubbing.value || mode.value !== 'play' || !lead || !block) return;

  const step = followLead(lead, block);
  if (step === 'continue') {
    blockIndex.value += 1;
  } else if (step === 'switch') {
    beginHandoffTransition();
    playAt(blocks[blockIndex.value + 1].offsetMs);
  } else if (step === 'end') {
    finish();
  }
}

function syncLead(): void {
  // the lead changed without a new position (angle on or off) and catches up with the playhead
  const lead = leadCtrl.value;
  if (!lead || mode.value === 'idle') return;
  const atUs = playheadMs.value * 1000;
  const drifted = Math.abs(playheadUs(lead) - atUs) > LEAD_RESYNC_MS * 1000;
  if (mode.value === 'play') {
    if (lead.mode.value !== 'play' || drifted) lead.play(atUs);
  } else if (lead.mode.value === 'idle' || drifted) {
    lead.scrub(atUs, true);
  }
}

function leadShowsPlayhead(): boolean {
  const lead = leadCtrl.value;
  return !lead || showsPosition(lead, playheadUs(lead) / 1000, playheadMs.value);
}

function beginHandoffTransition(): void {
  transitioning.value = true;
  transitionStartedAt = performance.now();
}

function trySyncVisibleCamera(): void {
  const shows = leadShowsPlayhead();
  if (visibleCameraId.value !== leadId.value && (shows || performance.now() - handoffStartedAt > HANDOFF_WAIT_MS)) {
    visibleCameraId.value = leadId.value;
  }
  if (transitioning.value && ((shows && visibleCameraId.value === leadId.value) || performance.now() - transitionStartedAt > TRANSITION_MAX_MS)) {
    transitioning.value = false;
  }
}

function toggleAngle(): void {
  if (angleCameraId.value) {
    angleCameraId.value = null;
  } else {
    const angle = availableAngle.value;
    if (!angle) return;
    angleCameraId.value = angle;
  }
  syncLead();
  beginHandoffTransition();
}

function seekTo(posMs: number, forcePlay = false): void {
  if (forcePlay || mode.value === 'play') playAt(posMs);
  else scrubAt(posMs);
}

function openFindMatch({ event, camera, timestamp }: SimilarResultOpen, pick: FindPick): void {
  releaseFrozen(false);
  const block = blocks.find((b) => b.cameraId === event.cameraId && timestamp >= b.startMs && timestamp <= b.endMs);
  if (block) {
    seekTo(block.offsetMs + timestamp - block.startMs, true);
    return;
  }
  if (!camera) return;
  matchView.value = { camera, timestamp, pick };
  stopAll();
  if (dialogTitle) dialogTitle.value = camera.name;
}

function showAllSimilar(requests: SimilarSearchRequest[]): void {
  dialogRef.value.close();
  openSimilarSearch(requests);
}

function onStagePointerDown(event: PointerEvent): void {
  panAtPointerDown = { ...panValue.value };
  tapByTouch = event.pointerType === 'touch';
  if (canLongPress.value) longPress.down(event);
}

function onStageContextMenu(event: MouseEvent): void {
  if (canFind.value && (event as PointerEvent).pointerType === 'touch') event.preventDefault();
}

function panMoved(): boolean {
  return Math.hypot(panValue.value.x - panAtPointerDown.x, panValue.value.y - panAtPointerDown.y) > 5;
}

function onStageClick(event: MouseEvent): void {
  if (longPress.takeClick() || panMoved()) return;
  if (findArmed.value) freezeAt(event.clientX, event.clientY);
  else if (tapByTouch) controls.reveal();
}

function onBarsTap(event: PointerEvent): void {
  if (event.pointerType === 'touch') controls.reveal();
}

function togglePlay(): void {
  releaseFrozen(false);
  if (mode.value === 'play') {
    pause();
    return;
  }
  if (ended.value) {
    playAt(0);
    return;
  }
  if (mode.value === 'pause') {
    resume();
    return;
  }
  playAt(positionMs.value);
}

function jumpBlock(dir: 1 | -1): void {
  const block = currentBlock.value;
  if (!block) return;

  if (dir === -1 && playheadMs.value - block.startMs > 1500) {
    beginHandoffTransition();
    seekTo(block.offsetMs);
    return;
  }
  jumpTo(blockIndex.value + dir);
}

function jumpTo(index: number): void {
  const target = blocks[index];
  if (!target) return;
  beginHandoffTransition();
  seekTo(target.offsetMs);
}

function pipContent(): PipContent | undefined {
  if (!currentBlock.value) return undefined;
  return {
    muted: muted.value,
    recording: {
      cuts: blocks.map(({ cameraId, startMs, endMs }, index) => ({ cameraId: index === blockIndex.value ? leadId.value : cameraId, startMs, endMs })),
      cutIndex: blockIndex.value,
      role: 'auto',
      speed: 1,
      positionMs: playheadMs.value,
    },
  };
}

function showPage(view: EpisodePage): void {
  find.segment.value = view === 'find' ? 'find' : 'timeline';
}

function stripPositionFromEvent(e: PointerEvent): number {
  const rect = stripRef.value!.getBoundingClientRect();
  const x = clamp(e.clientX - rect.left, 0, rect.width);
  for (let i = chips.value.length - 1; i >= 0; i--) {
    const chip = chips.value[i];
    if (x < chip.left && i > 0) continue;
    const frac = clamp((x - chip.left) / Math.max(chip.width, 1), 0, 1);
    return blocks[i].offsetMs + frac * (blocks[i].endMs - blocks[i].startMs);
  }
  return 0;
}

function onStripPointerDown(e: PointerEvent): void {
  if (!stripRef.value) return;
  stripRef.value.setPointerCapture(e.pointerId);
  scrubbing.value = true;
  transitioning.value = false;
  wasPlayingBeforeScrub = mode.value === 'play';
  applyScrub(stripPositionFromEvent(e), true);
}

function onStripPointerMove(e: PointerEvent): void {
  if (!scrubbing.value) return;
  applyScrub(stripPositionFromEvent(e));
}

function onStripPointerUp(e: PointerEvent): void {
  if (!scrubbing.value) return;
  endScrub(stripPositionFromEvent(e));
}

function onStripPointerCancel(): void {
  if (!scrubbing.value) return;
  // a cancelled pointer carries no usable position
  endScrub(scrubPosMs);
}

function endScrub(posMs: number): void {
  scrubbing.value = false;
  if (wasPlayingBeforeScrub) playAt(posMs);
  else scrubAt(posMs);
}

function applyScrub(posMs: number, force = false): void {
  scrubPosMs = posMs;
  const now = performance.now();
  if (!force && now - lastScrubSent < 120) {
    setPosition(posMs);
    return;
  }
  lastScrubSent = now;
  scrubAt(posMs);
}

async function handleDownload(): Promise<void> {
  if (isDownloading.value) return;
  if (!nvrAvailable.value) return;

  isDownloading.value = true;
  try {
    const result = await exportEpisode(props.episode.id);
    await download({ url: result.url, filename: result.filename });
  } catch (error) {
    log.error('Episode download failed:', error);
    toast.add({ severity: 'error', summary: t('recordings.page.download_failed'), detail: extractErrorMessage(error), life: 5000 });
  } finally {
    isDownloading.value = false;
  }
}

function closesBySwipe(target: Node): boolean {
  if (matchView.value) return Boolean(matchViewRef.value?.closesBySwipe(target));
  return zoomValue.value <= 1 && !findArmed.value && !frozen.value && Boolean(stageRef.value?.contains(target));
}

function resolveGoTo(): string | undefined {
  if (matchView.value) return matchViewRef.value?.resolveGoTo();
  const camera = props.cameraById.get(activeCameraId.value);
  if (!camera) return undefined;
  return `/cameras/${encodeURIComponent(camera.name)}?startTs=${Math.floor(playheadMs.value)}`;
}

watch(visibleCameraId, resetZoom);

watchEffect(() => {
  for (const [id, ctrl] of controllers) {
    ctrl.muted.value = muted.value || id !== visibleCameraId.value;
  }
});

watch(availableAngle, (next) => {
  if (angleCameraId.value && next !== angleCameraId.value) {
    angleCameraId.value = null;
    syncLead();
  }
});

watch(leadId, () => {
  handoffStartedAt = performance.now();
  trySyncVisibleCamera();
});

watch(keptIds, (kept) => {
  for (const [id, ctrl] of controllers) {
    if (!kept.has(id) && ctrl.mode.value !== 'idle') ctrl.stop();
  }
});

watch(preloadBlock, (next) => {
  if (!next || drivenIds.value.includes(next.cameraId)) return;
  controllers.get(next.cameraId)?.scrub(next.startMs * 1000, true);
});

watch(
  nvrAvailable,
  (available) => {
    if (!available || playbackStarted) return;
    playbackStarted = true;
    playAt(positionMs.value);
  },
  { immediate: true },
);

watch(
  [nvrAvailable, isDownloading, () => canOnAll('analysis:read', memberCameraIds), () => canOnAll('export:write', memberCameraIds)],
  ([available, , mayAnalyse, mayExport]) => {
    if (!dialogRefProps.headerActions) return;
    dialogRefProps.headerActions.value = [
      ...(mayAnalyse
        ? [{ icon: TraceIcon, tooltip: t('event_trace.episode.open'), onClick: () => openEpisodeTrace(props.episode, props.cameraById), disabled: !available }]
        : []),
      ...(mayExport ? [{ icon: DownloadIcon, tooltip: t('recordings.page.download'), onClick: handleDownload, loading: isDownloading.value, disabled: !available }] : []),
    ];
  },
  { immediate: true },
);

watch(
  () => (frozen.value ? { mode: mode.value, movedMs: playheadMs.value - stillPosition().atMs, cameraId: visibleCameraId.value } : undefined),
  (state, previous) => {
    if (!state) return;
    const reaction = frozenReaction({ mode: state.mode, liveRunning: false, stillFrom: 'playback', movedMs: state.movedMs });
    if (reaction === 'release') releaseFrozen(false);
    else if (reaction === 'follow' || (previous && state.cameraId !== previous.cameraId)) followFrozen();
  },
);

useIntervalFn(tick, 250);

onMounted(() => {
  for (const [id, ctrl] of controllers) {
    const el = stageEls.get(id);
    if (el) claimReleases.push(ctrl.claimContainer(el));
  }
});

onUnmounted(() => {
  stopAll();
  for (const release of claimReleases) release();
});

defineExpose({
  closesBySwipe,
  resolveGoTo,
});
</script>

<style scoped>
.episode-player-container {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 100%;
  overflow: hidden;
  contain: inline-size;
}

.with-similar {
  padding-right: v-bind(similarPanelWidth);
}

.similar-side {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: v-bind(similarPanelWidth);
  border-left: 1px solid var(--border-color);
}

.episode-pages {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-height: 0;
  border-top: 1px solid var(--border-color);
}

.episode-pages-last {
  padding-bottom: var(--safe-area-inset-bottom);
}

.episode-dots {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  height: calc(35px + var(--safe-area-inset-bottom));
  padding-bottom: var(--safe-area-inset-bottom);
}

.episode-dot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 100%;
  cursor: pointer;
}

.episode-dot span {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background: currentColor;
  opacity: 0.35;
  transition:
    opacity 0.2s,
    transform 0.2s;
}

.episode-dot span.has-matches {
  background: var(--p-primary-color);
  opacity: 0.8;
}

.episode-dot span.is-active {
  opacity: 1;
  transform: scale(1.15);
}

.episode-dot:hover span:not(.is-active) {
  opacity: 0.7;
}

.control-bar-btn {
  width: 36px !important;
  height: 36px !important;
  min-width: 36px !important;
  flex-shrink: 0;
  border-radius: 8px !important;
  transition: background 0.15s ease !important;
}

.control-bar-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.12) !important;
}

.angle-active {
  background: rgba(255, 255, 255, 0.18) !important;
}

.zoom-constraining :deep(> *) {
  transition: transform 0.15s ease-out !important;
}

.zoom-dragging :deep(> *),
.resizable-mode :deep(*) {
  transition: none !important;
}

.zoom-minimap {
  aspect-ratio: v-bind(stageAspect);
  z-index: 6;
  transition: bottom 0.2s ease;
}

.zoom-minimap-raised {
  bottom: 50px;
}

.native-pip [data-zoomable-content] {
  width: 100% !important;
  height: 100% !important;
}
</style>
