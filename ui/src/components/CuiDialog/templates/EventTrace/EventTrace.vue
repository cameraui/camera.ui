<template>
  <CuiTraceView ref="viewRef" class="event-trace" :status :empty-text="$t('event_trace.view.empty')" :picture="pictureSize" @strip-scroll="onStripScroll">
    <template #picture>
      <div ref="playerRef" class="absolute inset-0" />

      <div class="absolute inset-0 z-[3] transition-opacity duration-500" :class="playerLive ? 'opacity-0' : 'opacity-100'">
        <Transition
          enter-active-class="transition-opacity duration-300 ease-out"
          enter-from-class="opacity-0"
          enter-to-class="opacity-100"
          leave-active-class="transition-opacity duration-200 ease-in"
          leave-from-class="opacity-100"
          leave-to-class="opacity-0"
          mode="out-in"
        >
          <canvas v-if="stagePicture" :key="stageVersion" ref="stageCanvasRef" class="absolute inset-0 w-full h-full object-contain" />
          <div v-else :key="`empty-${stageVersion}`" class="absolute inset-0 flex items-center justify-center text-sm text-white/60 px-6 text-center">
            <span v-if="stageLoading || selected?.status === 'pending' || framesStatus === 'loading'">{{ $t('event_trace.view.loading_frames') }}</span>
            <span v-else-if="!stageNotice">{{ $t('event_trace.view.frame_missing') }}</span>
          </div>
        </Transition>
      </div>

      <CuiPolygon
        v-if="showPlayback"
        class="absolute inset-0 z-[4] pointer-events-none"
        :camera-zones="showZones ? objectZones : []"
        :motion-zones="showZones ? motionZones : []"
        :alert-zones="showZones ? alertZones : []"
        :privacy-zones="privacyZones"
        :show-labels="showZones"
      />
    </template>

    <template #overlay>
      <div v-if="stageNotice" class="absolute inset-0 z-[4] flex items-center justify-center bg-black/60 pointer-events-none">
        <CuiMediaNotice :title="$t(stageNotice.title)" :hint="$t(stageNotice.hint)">
          <template #icon><component :is="stageNotice.icon" /></template>
        </CuiMediaNotice>
      </div>

      <div class="absolute top-2 right-2 z-[5] dark-mode">
        <Button
          v-tooltip.bottom="{ value: $t('event_trace.view.zones') }"
          rounded
          text
          severity="contrast"
          :class="showZones ? 'bg-white/25 hover:bg-white/35' : 'bg-black/30 hover:bg-black/50'"
          @click="showZones = !showZones"
        >
          <template #icon>
            <i-tabler:polygon class="w-5 h-5" />
          </template>
        </Button>
      </div>

      <div v-if="stageLoading" class="absolute top-4 left-4 z-[5]">
        <ProgressSpinner class="w-[18px] h-[18px] m-0" stroke-width="6" />
      </div>
    </template>

    <template #bar>
      <Button v-tooltip.top="{ value: playButtonHint }" text severity="contrast" @click="showPlayback ? togglePlay() : togglePlayback()">
        <template #icon>
          <i-tabler:player-pause v-if="isPlaying" class="w-[18px] h-[18px]" />
          <i-tabler:player-play v-else class="w-[18px] h-[18px]" />
        </template>
      </Button>
      <template v-if="showPlayback">
        <Button v-tooltip.top="{ value: $t('event_trace.view.back_to_frame') }" text severity="contrast" @click="togglePlayback">
          <template #icon>
            <i-tabler:photo class="w-[18px] h-[18px]" />
          </template>
        </Button>
        <EventTraceScrubber
          :frames
          :start-ms="event.startTime"
          :end-ms="windowEndMs"
          :playhead="currentPlayheadMs"
          @scrub-down="onScrubDown"
          @scrub-move="applyScrub"
          @scrub-up="onScrubUp"
        />
      </template>
      <template v-else>
        <template v-if="selected">
          <span class="font-mono text-sm text-white">{{ offset(selected.tick.tMs) }}</span>
          <span class="text-xs text-white/70 truncate">{{ formatTimeWithSeconds(selected.tick.tMs) }}</span>
          <span :class="['text-[10px] px-1.5 py-0.5 rounded-lg font-semibold shrink-0', statusClass(selected.status)]">
            {{ $t(`event_trace.status.${selected.status}`) }}
          </span>
        </template>
        <Button v-tooltip.top="{ value: $t('event_trace.view.jump_to_time') }" text severity="contrast" class="ml-auto" @click="jumpRef?.toggle($event)">
          <span class="flex items-center gap-1.5 text-xs font-normal tabular-nums text-white/70">
            <ProgressSpinner v-if="framesStatus === 'loading'" class="w-[14px] h-[14px] m-0" stroke-width="6" />
            <i-tabler:clock v-else class="w-3.5 h-3.5" />
            {{ formatNumber(frames.length) }} / {{ formatNumber(total) }}
          </span>
        </Button>
      </template>

      <CuiPopoverSheet ref="jumpRef" width="16rem">
        <template #default="{ sheet }">
          <form class="flex flex-col gap-3" :class="{ 'px-5 pb-5': sheet }" @submit.prevent="submitJump">
            <span class="text-sm font-semibold">{{ $t('event_trace.view.jump_to_time') }}</span>
            <DatePicker
              v-model="jumpAt"
              time-only
              show-seconds
              :inline="sheet"
              :show-on-focus="false"
              :hour-format="clockHours()"
              fluid
              :aria-label="$t('event_trace.view.jump_to_time')"
              @keydown.enter.prevent="submitJump"
            />
            <span class="text-xs text-muted">{{ $t('event_trace.view.frame_count', { loaded: frames.length, count: total }) }}</span>
            <Button type="submit" :label="$t('event_trace.view.jump_to_time')" :disabled="!jumpAt" />
          </form>
        </template>
      </CuiPopoverSheet>
    </template>

    <template #earlier>
      <Button
        v-if="hasEarlier"
        v-tooltip.top="{ value: $t('event_trace.view.earlier_frames') }"
        rounded
        severity="secondary"
        class="!absolute left-2 top-[calc(50%-0.375rem)] -translate-y-1/2 z-[2] cui-icon-md shadow-md opacity-80 hover:opacity-100"
        :loading="earlierBusy"
        @click="showEarlier"
      >
        <template #icon>
          <i-tabler:chevron-left class="w-4 h-4" />
        </template>
      </Button>
    </template>

    <template #strip>
      <CuiTraceThumb
        v-for="(frame, index) in frames"
        :key="frame.tick.tMs"
        :active="index === selectedIndex"
        :hint="`${offset(frame.tick.tMs)} · ${formatTimeWithSeconds(frame.tick.tMs)}`"
        :aspect="frameAspect(frame)"
        @click="select(index)"
      >
        <canvas v-if="frame.thumb" :ref="(el) => setThumbCanvas(index, el)" class="block w-full h-full" />
        <div v-else class="w-full h-full flex items-center justify-center text-[10px] text-white/50 px-1 text-center">{{ offset(frame.tick.tMs) }}</div>
      </CuiTraceThumb>
    </template>

    <CuiTraceGroup v-if="selected" :label="$t('event_trace.scope.frame')">
      <CuiTraceRow :label="$t('cameras.source.label')" :empty="!frameSource(selected.tick) && !codecFallback">
        <span class="font-mono text-xs">{{ frameSource(selected.tick) }}</span>
        <span v-if="codecFallback" v-tooltip.top="{ value: $t('event_trace.view.smaller_stream_hint') }" class="basis-full text-xs text-amber-500">
          {{ $t('event_trace.view.smaller_stream') }}
        </span>
      </CuiTraceRow>
      <CuiTraceRow :label="$t('event_trace.view.objects')" :empty="!selected.tick.world.length">
        <CuiTraceChip v-for="(obj, i) in selected.tick.world" :key="i" :color="STATE_COLORS[obj.state] ?? '#fff'">{{ objectText(selected.tick, obj) }}</CuiTraceChip>
      </CuiTraceRow>
      <CuiTraceRow :label="$t('event_trace.view.raw_detections')" :empty="!selected.tick.detections.length && selected.tick.objectRan !== false">
        <CuiTraceChip v-for="(det, i) in selected.tick.detections" :key="i">{{ det.label }} {{ formatPercent(det.confidence) }}</CuiTraceChip>
        <span v-if="!selected.tick.detections.length" class="text-muted">{{ $t('event_trace.view.detector_idle') }}</span>
      </CuiTraceRow>
      <CuiTraceRow :label="$t('recordings.filter.attributes')" :empty="!selected.tick.attrs?.length">
        <CuiTraceChip v-for="(attr, i) in selected.tick.attrs" :key="i" :color="ATTRIBUTE_COLORS[attr.type] ?? '#fff'">{{ attributeText(attr) }}</CuiTraceChip>
      </CuiTraceRow>
      <CuiTraceRow :label="$t('event_trace.face.title')" :empty="!shownReads.length">
        <CuiTraceChip v-for="(read, i) in shownReads" :key="i" :color="ATTRIBUTE_COLORS.face">{{ readText(read) }}</CuiTraceChip>
      </CuiTraceRow>
      <CuiTraceRow :label="$t('event_trace.view.motion_boxes')" :empty="!selected.tick.motion?.length">{{ formatNumber(selected.tick.motion?.length ?? 0) }}</CuiTraceRow>
      <CuiTraceRow :label="$t('event_trace.view.camera_report')" :empty="!selected.tick.witness?.length">
        <CuiTraceChip v-for="(label, i) in selected.tick.witness" :key="i">{{ label }}</CuiTraceChip>
      </CuiTraceRow>
      <CuiTraceRow :label="$t('event_trace.view.tracker_events')" :empty="!selected.tick.events.length">
        <CuiTraceChip v-for="(e, i) in selected.tick.events" :key="i">{{ eventText(e) }}</CuiTraceChip>
      </CuiTraceRow>
      <CuiTraceRow :label="$t('event_trace.view.findings')" :empty="!frameFindings.length">
        <CuiTraceChip v-for="(finding, i) in frameFindings" :key="i">{{ finding }}</CuiTraceChip>
      </CuiTraceRow>
    </CuiTraceGroup>

    <CuiTraceGroup :label="$t('event_trace.scope.event')">
      <CuiTraceRow :label="$t('recordings.filter.triggers')" :empty="!triggerTexts.length">
        <CuiTraceChip v-for="(text, i) in triggerTexts" :key="i">{{ text }}</CuiTraceChip>
      </CuiTraceRow>
      <CuiTraceRow :label="$t('event_trace.view.findings')" :empty="!eventFindings.length">
        <CuiTraceChip v-for="(finding, i) in eventFindings" :key="i">{{ finding }}</CuiTraceChip>
      </CuiTraceRow>
    </CuiTraceGroup>
  </CuiTraceView>
</template>

<script setup lang="ts">
import { playheadUs, useEventTrace, useNvrPlayback, useRecordingExport } from '@camera.ui/nvr';
import DownloadIcon from '~icons/tabler/download';

import { detectionStyle } from '@/common/detectionLabels.js';
import { PLAYBACK_NOTICES } from '@/components/CuiMediaNotice/types.js';
import { TRACE_THUMB_GAP, TRACE_THUMB_WIDTH } from '@/components/CuiTrace/types.js';
import { audioLabelKey, eventKindKey } from '@/common/eventLabels.js';
import { clockHours, formatList, formatNumber, formatPercent, formatTimeWithSeconds } from '@/common/format.js';
import { textOr } from '@/common/textOr.js';
import { extractErrorMessage } from '@/common/utils.js';
import { buildStoredZip } from '@/utils/zipStore.js';
import { boxIntersectsPolygon, boxMatchesZone } from '@/utils/zoneGeometry.js';
import { noticeKey } from '../EpisodePlayer/playback.js';
import EventTraceScrubber from './EventTraceScrubber.vue';
import { isShownRead } from './reads.js';

import type CuiPopoverSheet from '@/components/CuiPopoverSheet/CuiPopoverSheet.vue';
import type CuiTraceView from '@/components/CuiTrace/CuiTraceView.vue';
import type { DialogRefProps } from '@/composables/useCuiDialog.js';
import type { ZipEntry } from '@/utils/zipStore.js';
import type { TraceDetection, TraceFrame, TraceFrameStatus, TraceTick } from '@camera.ui/nvr';
import type { AlertZone, BoundingBox, EventTrigger, MotionZone, ObjectZone, PrivacyZone } from '@camera.ui/sdk';
import type { EventTraceProps } from './types.js';

const props = defineProps<EventTraceProps>();

const log = useLogger();
const toast = useCuiToast();
const { t } = useI18n();
const dialogRefProps = inject<DialogRefProps>('dialogRefProps')!;
const { isAvailable: nvrAvailable, exportRange } = useRecordingExport();
const nvrController = useNvrPlayback(
  computed(() => props.camera._id),
  { sourceRole: computed(() => props.camera.interfaceSettings?.playbackSource ?? 'auto') },
);
const {
  trace,
  frames,
  total,
  hasMore,
  hasEarlier,
  status,
  framesStatus,
  codecFallback,
  load,
  loadMore,
  loadEarlier,
  jumpTo: jumpTrace,
  allTicks,
  ensureFrames,
  fullFrame,
  hasFullFrame,
  exactFrames,
} = useEventTrace();

const BUNDLE_MAX_FRAMES = 60;
const BUNDLE_FRAME_GROUP = 4;
const BUNDLE_CLIP_MS = 10 * 60_000;
const STAGE_THUMB_DELAY_MS = 250;
const PREFETCH_AHEAD = 12;
const PREFETCH_BEHIND = 4;
const OPEN_EVENT_TAIL_MS = 2000;
const SCRUB_INTERVAL_MS = 120;
const STATE_COLORS: Record<string, string> = {
  active: '#22c55e',
  tentative: '#eab308',
  stationary: '#9ca3af',
  lost: '#ef4444',
  departed: '#ef4444',
  external: '#60a5fa',
  reported: '#60a5fa',
};
const MOTION_COLOR = detectionStyle('motion').color;
const MOTION_FILL = 'rgba(168, 85, 247, 0.22)';
const RAW_COLOR = '#e5e7eb';
const ATTRIBUTE_COLORS: Record<string, string> = {
  face: detectionStyle('face').color,
  plate: detectionStyle('license_plate').color,
  class: detectionStyle('classifier').color,
};

const stageCanvasRef = useTemplateRef<HTMLCanvasElement>('stageCanvasRef');
const playerRef = useTemplateRef<HTMLElement>('playerRef');
const viewRef = useTemplateRef<InstanceType<typeof CuiTraceView>>('viewRef');
const jumpRef = useTemplateRef<InstanceType<typeof CuiPopoverSheet>>('jumpRef');
const thumbCanvases = new Map<number, HTMLCanvasElement>();
const drawnThumbs = new WeakMap<HTMLCanvasElement, ImageBitmap>();
const selectedTick = shallowRef<TraceTick>();
const stagePicture = shallowRef<ImageBitmap>();
const stageIsOwnFrame = ref(false);
const stageTick = shallowRef<TraceTick>();
const ownFrameSize = shallowRef<{ w: number; h: number }>();
const stageVersion = ref(0);
const stageLoading = ref(false);
const showZones = ref(false);
const showPlayback = ref(false);
const playheadMs = ref(props.event.startTime);
const scrubbing = ref(false);
const ended = ref(false);
const bundleBusy = ref(false);
const jumpAt = ref<Date>();
const earlierBusy = ref(false);

let stageRequest = 0;
let dueTick: TraceTick | undefined;
let thumbTimer: ReturnType<typeof setTimeout> | undefined;
let wasPlayingBeforeScrub = false;
let targetMs = props.startAtMs;
let lastScrubSent = 0;

const selectedIndex = computed(() => frames.value.findIndex((f) => f.tick === selectedTick.value));
const selected = computed<TraceFrame | undefined>(() => frames.value[selectedIndex.value]);

const pictureSize = computed(() => {
  if (ownFrameSize.value) return ownFrameSize.value;
  const picture = stagePicture.value ?? selected.value?.thumb ?? frames.value.find((f) => f.thumb)?.thumb;
  if (picture?.width) return { w: picture.width, h: picture.height };
  const [w, h] = (props.camera.interfaceSettings?.aspectRatio ?? '16:9').split(':').map(Number);
  return { w, h };
});

const zones = computed(() => trace.value?.config?.zones ?? props.camera.zones);
const privacyZones = computed<PrivacyZone[]>(() => zones.value?.privacy ?? []);
const objectZones = computed<ObjectZone[]>(() => zones.value?.object ?? []);
const motionZones = computed<MotionZone[]>(() => zones.value?.motion ?? []);
const alertZones = computed<AlertZone[]>(() => zones.value?.alert ?? []);
const droppingPrivacyZones = computed(() => privacyZones.value.filter((zone) => zone.dropDetections !== false));
const thresholds = computed<Record<string, number>>(() => trace.value?.config?.objectConfidences ?? props.camera.detectionSettings?.object?.confidences ?? {});
const shownReads = computed(() => (selected.value?.tick.reads ?? []).filter(isShownRead));

const triggerTexts = computed(() => [...(props.event.triggers ?? [])].sort((a, b) => a.firstSeen - b.firstSeen).map(triggerText));

const frameFindings = computed(() => {
  const tick = selected.value?.tick;
  if (!tick) return [];
  const out: string[] = [];

  if (tick.objectRan !== false) {
    for (const det of tick.detections) {
      if (rawTaken(tick, det)) continue;
      out.push(rawFinding(det, tick));
    }
  }
  if (tick.external && tick.objectRan && tick.detections.length === 0) out.push(t('event_trace.reason.assist_empty'));
  for (const obj of tick.world) {
    if (obj.state === 'tentative') out.push(t('event_trace.reason.tentative', { label: obj.label, id: obj.id }));
    if (obj.state === 'reported') out.push(t('event_trace.reason.assist_missed', { label: obj.label }));
  }
  for (const attr of tick.attrs ?? []) {
    if (attr.weak) out.push(droppedFinding(attr));
  }
  for (const read of shownReads.value) {
    const face = faceText(read);
    if (read.match && !read.name && !read.single) {
      out.push(t('event_trace.reason.name_pending', { face, name: read.match, votes: read.votes ?? 0, count: read.reads ?? 0 }));
    } else if (!read.match && read.closest) {
      out.push(t('event_trace.reason.face_unmatched', { face, closest: missText(read) }));
    }
  }
  for (const e of tick.events) {
    if (e.kind === 'objectEntered' && e.attested) out.push(t('event_trace.reason.camera_confirmed', { label: e.label, id: e.id }));
  }
  return out;
});

const eventFindings = computed(() => {
  const out: string[] = [];
  if (props.camera.notificationSettings?.enabled === false) out.push(t('event_trace.reason.notifications_off'));
  const segments = props.event.segments ?? [];
  if (segments.length === 0) {
    out.push(t('event_trace.reason.motion_only'));
    return out;
  }
  const detections = segments.flatMap((segment) => segment.detections);
  const blocked = detections.filter((d) => d.alert === false).map((d) => d.label);
  if (blocked.length > 0 && !detections.some((d) => d.alert !== false)) {
    out.push(t('event_trace.reason.outside_alert_zones', { labels: [...new Set(blocked)].join(', ') }));
  }
  return out;
});

const isPlaying = computed(() => nvrController.mode.value === 'play');
const playButtonHint = computed(() => {
  if (!showPlayback.value) return t('event_trace.view.play_event');
  return isPlaying.value ? t('common.action.pause') : t('event_trace.view.play');
});
const stageNotice = computed(() => {
  if (showPlayback.value) {
    const key = noticeKey(nvrController);
    return key ? PLAYBACK_NOTICES[key] : undefined;
  }
  if (stagePicture.value || stageLoading.value || selected.value?.status === 'pending') return undefined;
  if (framesStatus.value === 'nodata') return PLAYBACK_NOTICES.no_recording;
  if (framesStatus.value === 'unsupported') return PLAYBACK_NOTICES.codec_recording;
  return undefined;
});

const playerLive = computed(() => showPlayback.value && nvrController.mode.value !== 'idle' && !nvrController.loading.value && !stageNotice.value);

const windowEndMs = computed(() => {
  if (props.event.endTime) return props.event.endTime;
  const last = frames.value[frames.value.length - 1]?.tick.tMs ?? props.event.startTime;
  return last + OPEN_EVENT_TAIL_MS;
});

const onStripScroll = useThrottleFn(loadVisible, 150, true);

function select(index: number): void {
  selectedTick.value = frames.value[index]?.tick;
  ensureFrames(index - PREFETCH_BEHIND, index + PREFETCH_AHEAD);
}

function revealSelected(): void {
  viewRef.value?.showThumb(selectedIndex.value, 'instant');
  loadVisible();
}

function loadVisible(): void {
  const strip = viewRef.value?.strip;
  if (!strip) return;
  const step = TRACE_THUMB_WIDTH + TRACE_THUMB_GAP;
  const first = Math.floor(strip.scrollLeft / step);
  const count = Math.ceil(strip.clientWidth / step) + 1;
  ensureFrames(first - PREFETCH_BEHIND, first + count + PREFETCH_AHEAD);
  if (hasMore.value && first + count + PREFETCH_AHEAD >= frames.value.length) {
    loadMore().then(() => nextTick(loadVisible));
  }
  if (hasEarlier.value && first === 0 && strip.scrollLeft < step / 2) showEarlier();
}

async function showEarlier(): Promise<void> {
  if (earlierBusy.value) return;
  earlierBusy.value = true;
  try {
    const strip = viewRef.value?.strip;
    const scrollBefore = strip?.scrollLeft ?? 0;
    const added = await loadEarlier();
    if (added === 0) return;
    await nextTick();
    if (strip) strip.scrollLeft = scrollBefore + added * (TRACE_THUMB_WIDTH + TRACE_THUMB_GAP);
    loadVisible();
  } finally {
    earlierBusy.value = false;
  }
}

async function jumpToTime(): Promise<void> {
  const picked = jumpAt.value;
  if (!picked) return;
  const at = new Date(props.event.startTime);
  at.setHours(picked.getHours(), picked.getMinutes(), picked.getSeconds(), 0);
  let target = at.getTime();
  if (target < props.event.startTime - 1000) target += 24 * 3600_000;
  await jumpToMs(target);
}

function submitJump(): void {
  jumpRef.value?.hide();
  jumpToTime();
}

async function jumpToMs(tMs: number): Promise<void> {
  const target = Math.min(Math.max(tMs, props.event.startTime), props.event.endTime ?? Date.now());
  targetMs = target;
  selectedTick.value = undefined;
  thumbCanvases.clear();
  await jumpTrace(target);
  await nextTick();
  revealSelected();
  if (showPlayback.value) jumpTo(target);
}

function setThumbCanvas(index: number, el: unknown): void {
  if (el instanceof HTMLCanvasElement) {
    thumbCanvases.set(index, el);
    const frame = frames.value[index];
    // the inline ref runs on every render, so draw only a new canvas or picture
    if (!frame?.thumb || drawnThumbs.get(el) === frame.thumb) return;
    drawThumb(el, frame.thumb);
    drawnThumbs.set(el, frame.thumb);
  } else {
    thumbCanvases.delete(index);
  }
}

function drawThumb(canvas: HTMLCanvasElement, picture: ImageBitmap): void {
  canvas.width = picture.width;
  canvas.height = picture.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(picture, 0, 0);
  coverPrivacy(ctx, picture.width, picture.height);
}

async function showStage(tick: TraceTick | undefined): Promise<void> {
  const request = ++stageRequest;
  clearTimeout(thumbTimer);
  dueTick = undefined;
  if (!tick) {
    stageLoading.value = false;
    setStagePicture(undefined, false);
    return;
  }
  stageLoading.value = !hasFullFrame(tick);
  if (stageLoading.value) {
    thumbTimer = setTimeout(() => {
      if (request !== stageRequest) return;
      dueTick = tick;
      showDueThumb();
    }, STAGE_THUMB_DELAY_MS);
  }
  const full = await fullFrame(tick);
  if (request !== stageRequest) return;
  clearTimeout(thumbTimer);
  stageLoading.value = false;
  if (full) {
    dueTick = undefined;
    setStagePicture(full, true, tick);
    return;
  }
  dueTick = tick;
  if (!showDueThumb()) setStagePicture(undefined, false);
}

function showDueThumb(): boolean {
  const tick = dueTick;
  const thumb = tick && frames.value.find((f) => f.tick === tick)?.thumb;
  if (!thumb) return false;
  if (stagePicture.value !== thumb) setStagePicture(thumb, false, tick);
  return true;
}

function setStagePicture(picture: ImageBitmap | undefined, own: boolean, tick?: TraceTick): void {
  if (!picture !== !stagePicture.value) stageVersion.value++;
  if (picture && own) ownFrameSize.value = { w: picture.width, h: picture.height };
  stageIsOwnFrame.value = own;
  stagePicture.value = picture;
  stageTick.value = picture ? tick : undefined;
}

function drawStage(): void {
  const canvas = stageCanvasRef.value;
  const tick = stageTick.value;
  const picture = stagePicture.value;
  if (!canvas || !tick || !picture?.width) return;
  if (stageIsOwnFrame.value) drawPicture(canvas, picture, tick);
  else drawThumb(canvas, picture);
}

function drawPicture(canvas: HTMLCanvasElement, picture: ImageBitmap, tick: TraceTick): void {
  const w = picture.width;
  const h = picture.height;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.drawImage(picture, 0, 0);
  coverPrivacy(ctx, w, h);

  const scale = Math.max(0.6, w / 640);
  ctx.lineWidth = 2 * scale;
  ctx.font = `${Math.round(12 * scale)}px sans-serif`;
  ctx.textBaseline = 'top';

  if (showZones.value) drawZones(ctx, w, h, scale);

  for (const box of tick.motion ?? []) {
    fillBox(ctx, box, w, h, MOTION_FILL);
    strokeBox(ctx, box, w, h, MOTION_COLOR);
    labelBox(ctx, box, w, h, MOTION_COLOR, t('event_trace.view.motion'), scale);
  }

  ctx.setLineDash([5 * scale, 3 * scale]);
  for (const det of tick.detections) {
    if (rawTaken(tick, det)) continue;
    const box: [number, number, number, number] = [det.x, det.y, det.width, det.height];
    strokeBox(ctx, box, w, h, RAW_COLOR);
    labelBox(ctx, box, w, h, RAW_COLOR, `${det.label} ${formatPercent(det.confidence)} · ${t('event_trace.view.raw')}`, scale, true);
  }
  ctx.setLineDash([]);

  for (const obj of tick.world) {
    const color = STATE_COLORS[obj.state] ?? '#ffffff';
    strokeBox(ctx, obj.box, w, h, color);
    labelBox(ctx, obj.box, w, h, color, objectLabel(tick, obj), scale);
  }

  for (const attr of tick.attrs ?? []) {
    const color = ATTRIBUTE_COLORS[attr.type] ?? '#ffffff';
    if (attr.weak) ctx.setLineDash([5 * scale, 3 * scale]);
    strokeBox(ctx, attr.box, w, h, color);
    ctx.setLineDash([]);
    labelBox(ctx, attr.box, w, h, color, `${attr.type}:${attr.label} ${formatPercent(attr.conf)}${attr.weak ? ` · ${t('event_trace.view.dropped')}` : ''}`, scale, true);
  }
}

function strokeBox(ctx: CanvasRenderingContext2D, box: [number, number, number, number], w: number, h: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.strokeRect(box[0] * w, box[1] * h, box[2] * w, box[3] * h);
}

function fillBox(ctx: CanvasRenderingContext2D, box: [number, number, number, number], w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(box[0] * w, box[1] * h, box[2] * w, box[3] * h);
}

function drawZones(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number): void {
  const draw = (kind: 'motion' | 'object' | 'alert', zone: MotionZone | ObjectZone | AlertZone, dash: number[], alpha: string) => {
    if (zone.points.length < 3) return;
    ctx.beginPath();
    for (const [index, [x, y]] of zone.points.entries()) {
      const px = (x / 100) * w;
      const py = (y / 100) * h;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = `${zone.color}${alpha}`;
    ctx.fill();
    ctx.setLineDash(dash.map((d) => d * scale));
    ctx.strokeStyle = zone.color;
    ctx.stroke();
    ctx.setLineDash([]);
    const top = zone.points.reduce((best, point) => (point[1] < best[1] ? point : best), zone.points[0]);
    const box: [number, number, number, number] = [top[0] / 100, top[1] / 100, 0, 0];
    labelBox(ctx, box, w, h, zone.color, `${t(`zones.kind.${kind}`)} · ${zone.name}`, scale);
  };
  for (const zone of motionZones.value) draw('motion', zone, [], '26');
  for (const zone of objectZones.value) draw('object', zone, zone.type === 'intersect' ? [5, 5] : [], '33');
  for (const zone of alertZones.value) draw('alert', zone, [2, 4], '1f');
}

function labelBox(
  ctx: CanvasRenderingContext2D,
  box: [number, number, number, number],
  w: number,
  h: number,
  color: string,
  text: string,
  scale: number,
  below = false,
): void {
  const pad = 3 * scale;
  const lineHeight = 14 * scale;
  const width = ctx.measureText(text).width + pad * 2;
  const x = Math.min(Math.max(box[0] * w, 0), Math.max(w - width, 0));
  const top = box[1] * h;
  let y = below ? top + box[3] * h : top - lineHeight;
  if (y < 0) y = top;
  if (y + lineHeight > h) y = h - lineHeight;

  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, lineHeight);
  ctx.fillStyle = '#000';
  ctx.fillText(text, x + pad, y + pad * 0.5);
}

function coverPrivacy(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#000';
  for (const zone of privacyZones.value) {
    if (zone.points.length < 3) continue;
    ctx.beginPath();
    for (const [index, [x, y]] of zone.points.entries()) {
      const px = (x / 100) * w;
      const py = (y / 100) * h;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
}

function redrawThumbs(): void {
  for (const [index, canvas] of thumbCanvases) {
    const frame = frames.value[index];
    if (frame?.thumb) drawThumb(canvas, frame.thumb);
  }
}

function frameAspect(frame: TraceFrame): string {
  if (frame.thumb) return `${frame.thumb.width} / ${frame.thumb.height}`;
  return `${pictureSize.value.w} / ${pictureSize.value.h}`;
}

function covers(tracked: [number, number, number, number], box: [number, number, number, number]): boolean {
  const cx = box[0] + box[2] / 2;
  const cy = box[1] + box[3] / 2;
  return cx >= tracked[0] && cx <= tracked[0] + tracked[2] && cy >= tracked[1] && cy <= tracked[1] + tracked[3];
}

function rawTaken(tick: TraceTick, det: TraceDetection): boolean {
  const box: [number, number, number, number] = [det.x, det.y, det.width, det.height];
  if (!tick.external) return tick.world.some((obj) => covers(obj.box, box));
  // a camera report often spans the whole frame, only an assist box it kept for the same label counts
  return missedThreshold(det) === undefined && tick.world.some((obj) => obj.label.toLowerCase() === det.label.toLowerCase() && covers(obj.box, box));
}

function missedThreshold(det: TraceDetection): number | undefined {
  const min = thresholds.value[det.label];
  return min !== undefined && det.confidence < Math.fround(min) ? min : undefined;
}

function relativeSeconds(tMs: number): string {
  return ((tMs - props.event.startTime) / 1000).toFixed(1);
}

function offset(tMs: number): string {
  return formatNumber((tMs - props.event.startTime) / 1000, {
    style: 'unit',
    unit: 'second',
    unitDisplay: 'narrow',
    signDisplay: 'always',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

function frameSource(tick: TraceTick): string {
  const parts: string[] = [];
  if (tick.src) parts.push(tick.src);
  if (tick.rtp !== undefined) parts.push(`rtp ${tick.rtp}`);
  return parts.join(' · ');
}

function statusClass(frameStatus: TraceFrameStatus): string {
  switch (frameStatus) {
    case 'exact':
      return 'bg-green-600/80 text-white';
    case 'approx':
      return 'bg-amber-500/80 text-black';
    default:
      return 'bg-white/20 text-white';
  }
}

function objectId(obj: TraceTick['world'][number]): string {
  return obj.state === 'external' || obj.state === 'reported' ? '' : ` #${obj.id}`;
}

function stateText(tick: TraceTick, obj: TraceTick['world'][number]): string {
  if (obj.state === 'reported' || (obj.state === 'external' && !foundByAssist(tick, obj))) return t('event_trace.state.external');
  if (obj.state === 'external') return t('event_trace.state.assist');
  return textOr(`event_trace.state.${obj.state}`, obj.state);
}

function foundByAssist(tick: TraceTick, obj: TraceTick['world'][number]): boolean {
  return tick.detections.some((det) => det.label.toLowerCase() === obj.label.toLowerCase() && missedThreshold(det) === undefined);
}

function objectLabel(tick: TraceTick, obj: TraceTick['world'][number]): string {
  return [`${obj.label} ${formatPercent(obj.score ?? obj.conf)}${objectId(obj)}`, stateText(tick, obj), ...lastSure(obj)].join(' · ');
}

function objectText(tick: TraceTick, obj: TraceTick['world'][number]): string {
  return [`${obj.label}${objectId(obj)}`, stateText(tick, obj), formatPercent(obj.score ?? obj.conf), ...lastSure(obj)].join(' · ');
}

function lastSure(obj: TraceTick['world'][number]): string[] {
  return obj.score === undefined ? [] : [t('event_trace.view.last_sure', { value: formatPercent(obj.conf) })];
}

function triggerText(trigger: EventTrigger): string {
  const parts = [trigger.type === 'audio' && trigger.label ? textOr(audioLabelKey(trigger.label), trigger.label) : textOr(eventKindKey(trigger.type), trigger.type)];
  if (trigger.lineName) parts.push(trigger.lineName);
  if (trigger.type === 'line-crossing' && trigger.label) parts.push(textOr(eventKindKey(trigger.label), trigger.label));
  // older events only know the first and last hit
  const spans: [number, number][] = trigger.occurrences ?? [[trigger.firstSeen, trigger.lastSeen]];
  parts.push(spans.map(offsetSpan).join(', '));
  if (trigger.score !== undefined) parts.push(formatPercent(trigger.score));
  return parts.join(' · ');
}

function offsetSpan([from, to]: [number, number]): string {
  const start = offset(from);
  return to - from < 1000 ? start : t('timeline.page.from_to', { from: start, to: offset(to) });
}

function eventText(e: TraceTick['events'][number]): string {
  const id = e.state === 'external' || e.state === 'crossed' ? '' : ` #${e.id}`;
  return `${e.kind} ${e.label}${id}`;
}

function attributeText(attr: NonNullable<TraceTick['attrs']>[number]): string {
  const dropped = attr.weak ? ` · ${t('event_trace.view.dropped')}` : '';
  return `${attr.type}:${attr.label} ${formatPercent(attr.conf)}${attr.parent !== undefined ? ` (#${attr.parent})` : ''}${dropped}`;
}

function missText(read: NonNullable<TraceTick['reads']>[number]): string {
  const name = read.closest ?? '';
  const score = formatPercent(read.closestScore ?? 0);
  if (!read.runnerUp) return t('event_trace.face.closest', { name, score });
  return t('event_trace.face.undecided', { name, score, runnerUp: read.runnerUp, runnerUpScore: formatPercent(read.runnerUpScore ?? 0) });
}

function faceText(read: NonNullable<TraceTick['reads']>[number]): string {
  return read.parent === undefined ? t('events.kind.face') : `${t('events.kind.face')} #${read.parent}`;
}

function readText(read: NonNullable<TraceTick['reads']>[number]): string {
  const face = faceText(read);
  const seen = read.match ? `${read.match} ${formatPercent(read.score ?? 0)}` : read.closest ? missText(read) : t('event_trace.face.no_match');
  let vote = '';
  if (read.single) vote = t('event_trace.face.decided_by_camera');
  else if (read.name) vote = t('event_trace.face.named', { name: read.name });
  else if (read.leader) vote = t('event_trace.face.votes', { name: read.leader, votes: read.votes ?? 0, reads: read.reads ?? 0 });
  return `${face} · ${seen}${vote ? ` · ${vote}` : ''}`;
}

function droppedFinding(attr: NonNullable<TraceTick['attrs']>[number]): string {
  const saved = trace.value?.config;
  const settings = props.camera.detectionSettings;
  if (attr.type === 'face') {
    const min = saved?.face?.confidence ?? settings?.face?.confidence ?? 0.5;
    return t('event_trace.reason.below_threshold', { label: t('events.kind.face'), min: formatPercent(min) });
  }
  const plate = saved?.licensePlate ?? settings?.licensePlate;
  const label = `${t('events.kind.license_plate')} ${attr.label}`;
  if (attr.weak === 'ocr') return t('event_trace.reason.plate_unsure', { label, value: formatPercent(attr.conf), min: formatPercent(plate?.ocrConfidence ?? 0.9) });
  if (attr.weak === 'length') return t('event_trace.reason.plate_short', { label, count: plate?.minLength ?? 4 });
  return t('event_trace.reason.below_threshold', { label, min: formatPercent(plate?.confidence ?? 0.3) });
}

function rawFinding(det: TraceDetection, tick: TraceTick): string {
  const { label } = det;
  const box: BoundingBox = { x: det.x, y: det.y, width: det.width, height: det.height };
  const min = missedThreshold(det);
  if (min !== undefined) return t('event_trace.reason.below_threshold', { label, min: formatPercent(min) });
  if (tick.external && !tick.world.some((obj) => obj.label.toLowerCase() === label.toLowerCase())) return t('event_trace.reason.assist_other_label', { label });
  if (droppingPrivacyZones.value.some((zone) => boxIntersectsPolygon(box, zone.points))) return t('event_trace.reason.in_privacy_zone', { label });
  if (objectZones.value.length > 0) {
    const inside = objectZones.value.filter((zone) => boxMatchesZone(box, zone.points, zone.type));
    if (inside.length === 0) return t('event_trace.reason.outside_object_zones', { label });
    const allowed = inside.some((zone) => zone.labels.length === 0 || zone.labels.some((l) => l.toLowerCase() === label.toLowerCase()));
    if (!allowed) return t('event_trace.reason.label_not_in_zone', { label, zones: formatList(inside.map((zone) => zone.name)) });
  }
  if (det.clipped) return t('event_trace.reason.cut_off', { label });
  return t('event_trace.reason.not_confirmed', { label });
}

function nearestFrameIndex(tMs: number): number {
  let best = -1;
  let bestDistance = Infinity;
  for (const [index, frame] of frames.value.entries()) {
    const distance = Math.abs(frame.tick.tMs - tMs);
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  }
  return best;
}

function togglePlayback(): void {
  if (showPlayback.value) {
    const at = playheadMs.value;
    nvrController.stop();
    showPlayback.value = false;
    ended.value = false;
    const index = nearestFrameIndex(at);
    if (index >= 0 && index !== selectedIndex.value) select(index);
    return;
  }
  playheadMs.value = selected.value?.tick.tMs ?? props.event.startTime;
  showPlayback.value = true;
  ended.value = false;
  nvrController.play(playheadMs.value * 1000);
}

function togglePlay(): void {
  const mode = nvrController.mode.value;
  if (mode === 'play') {
    nvrController.pause();
    return;
  }
  if (ended.value) {
    ended.value = false;
    playheadMs.value = props.event.startTime;
    nvrController.play(playheadMs.value * 1000);
    return;
  }
  if (mode === 'pause') {
    nvrController.resume();
    return;
  }
  nvrController.play(playheadMs.value * 1000);
}

function jumpTo(tMs: number): void {
  playheadMs.value = tMs;
  ended.value = false;
  if (nvrController.mode.value === 'play') nvrController.seek(tMs * 1000);
  else nvrController.scrub(tMs * 1000, true);
}

function currentPlayheadMs(): number {
  // read by the scrubber, so the 10 Hz playhead re-renders only the scrubber and not the whole trace
  return playheadMs.value;
}

function onScrubDown(tMs: number): void {
  scrubbing.value = true;
  wasPlayingBeforeScrub = nvrController.mode.value === 'play';
  applyScrub(tMs, true);
}

function onScrubUp(tMs: number): void {
  scrubbing.value = false;
  playheadMs.value = tMs;
  ended.value = false;
  if (wasPlayingBeforeScrub) nvrController.play(tMs * 1000);
  else nvrController.scrub(tMs * 1000, true);
}

function applyScrub(tMs: number, force = false): void {
  playheadMs.value = tMs;
  const now = performance.now();
  if (!force && now - lastScrubSent < SCRUB_INTERVAL_MS) return;
  lastScrubSent = now;
  nvrController.scrub(tMs * 1000, true);
}

async function exportBundle(): Promise<void> {
  if (bundleBusy.value) return;
  bundleBusy.value = true;
  try {
    await download({ filename: `trace-${props.camera.name}-${props.event.id.slice(0, 8)}.zip`, build: buildBundle });
  } catch (error) {
    log.error('Trace bundle failed:', error);
    toast.add({ severity: 'error', summary: t('event_trace.view.bundle_failed'), detail: extractErrorMessage(error), life: 5000 });
  } finally {
    bundleBusy.value = false;
  }
}

async function buildBundle(transfer: DownloadTransfer): Promise<Blob> {
  const encoder = new TextEncoder();
  const setup = trace.value?.config ?? null;
  const range = bundleClipRange();
  const [ticks, clip, pictures] = await Promise.all([allTicks(), exportClip(range, transfer), bundleFrames(transfer.signal)]);
  const entries: ZipEntry[] = [];

  const clipRange = clip && range ? { clipStartMs: range.startMs, clipEndMs: range.endMs } : {};
  entries.push({
    name: 'event.json',
    data: encoder.encode(JSON.stringify({ camera: { id: props.camera._id, name: props.camera.name }, event: props.event, ...clipRange }, null, 2)),
  });

  const lines = [JSON.stringify({ setup, exportedAt: Date.now(), ticks: ticks.length, total: total.value }), ...ticks.map((tick) => JSON.stringify({ tick }))];
  entries.push({ name: 'trace.jsonl', data: encoder.encode(`${lines.join('\n')}\n`) });

  if (clip) entries.push({ name: 'clip.mp4', data: clip });
  entries.push(...pictures);

  return buildStoredZip(entries);
}

async function bundleFrames(signal: AbortSignal): Promise<ZipEntry[]> {
  const candidates = [...frames.value.entries()].filter(([, frame]) => {
    const tick = frame.tick;
    return tick.world.length > 0 || Boolean(tick.attrs?.length) || tick.detections.length > 0;
  });
  const entries: ZipEntry[] = [];
  for (let start = 0; start < candidates.length && entries.length < BUNDLE_MAX_FRAMES && !signal.aborted; start += BUNDLE_FRAME_GROUP) {
    const group = candidates.slice(start, start + BUNDLE_FRAME_GROUP);
    const found = await exactFrames(group.map(([, frame]) => frame.tick));
    for (const [index, frame] of group) {
      const hit = found.get(frame.tick);
      if (!hit) continue;
      try {
        if (entries.length >= BUNDLE_MAX_FRAMES) continue;
        const canvas = document.createElement('canvas');
        drawPicture(canvas, hit.bitmap, frame.tick);
        const jpeg = await canvasToJpeg(canvas);
        if (!jpeg) continue;
        const status = hit.exact ? 'exact' : 'approx';
        entries.push({ name: `frames/${String(index).padStart(4, '0')}_${relativeSeconds(frame.tick.tMs)}s_${status}.jpg`, data: jpeg });
      } finally {
        hit.bitmap.close();
      }
    }
  }
  return entries;
}

function bundleClipRange(): { startMs: number; endMs: number } | undefined {
  const { startTime, endTime } = props.event;
  if (!endTime) return undefined;
  if (endTime - startTime <= BUNDLE_CLIP_MS) return { startMs: startTime, endMs: endTime };
  const center = selected.value?.tick.tMs ?? startTime;
  const startMs = Math.min(Math.max(center - BUNDLE_CLIP_MS / 2, startTime), endTime - BUNDLE_CLIP_MS);
  return { startMs, endMs: startMs + BUNDLE_CLIP_MS };
}

async function exportClip(range: { startMs: number; endMs: number } | undefined, transfer: DownloadTransfer): Promise<Uint8Array<ArrayBuffer> | undefined> {
  if (!nvrAvailable.value || !range) return undefined;
  try {
    const result = await exportRange(props.event.cameraId, range.startMs, range.endMs);
    const clip = await fetchDownloadBlob(result.url, transfer);
    return new Uint8Array(await clip.arrayBuffer());
  } catch (error) {
    if (transfer.signal.aborted) throw error;
    log.warn('Clip export for the trace bundle failed:', error);
    return undefined;
  }
}

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Uint8Array<ArrayBuffer> | undefined> {
  return new Promise((resolve) => {
    canvas.toBlob(async (blob) => resolve(blob ? new Uint8Array(await blob.arrayBuffer()) : undefined), 'image/jpeg', 0.85);
  });
}

function closesBySwipe(target: Node): boolean {
  return Boolean(viewRef.value?.closesBySwipe(target));
}

function updateHeaderActions(): void {
  if (!dialogRefProps.headerActions) return;
  dialogRefProps.headerActions.value = [
    {
      icon: DownloadIcon,
      tooltip: t('event_trace.view.download_bundle'),
      onClick: () => exportBundle(),
      loading: bundleBusy.value,
      disabled: status.value !== 'ready',
    },
  ];
}

watch(
  playerRef,
  (el, _, onCleanup) => {
    if (el) onCleanup(nvrController.claimContainer(el));
  },
  { immediate: true },
);

useIntervalFn(() => {
  if (!showPlayback.value || scrubbing.value || nvrController.mode.value === 'idle') return;
  const us = playheadUs(nvrController);
  if (us <= 0) return;
  const tMs = us / 1000;
  if (nvrController.mode.value === 'play' && tMs >= windowEndMs.value) {
    nvrController.pause();
    ended.value = true;
    playheadMs.value = windowEndMs.value;
    return;
  }
  playheadMs.value = Math.min(Math.max(tMs, props.event.startTime), windowEndMs.value);
}, 100);

watch(frames, (list) => {
  if (selectedIndex.value < 0 && list.length > 0) {
    select(targetMs === undefined ? 0 : Math.max(nearestFrameIndex(targetMs), 0));
    targetMs = undefined;
  }
  nextTick(() => {
    redrawThumbs();
    showDueThumb();
  });
});

watch(selectedTick, (tick) => {
  showStage(tick);
  nextTick(() => viewRef.value?.showThumb(selectedIndex.value));
  if (tick) jumpAt.value = new Date(tick.tMs);
  if (showPlayback.value && tick) jumpTo(tick.tMs);
});

watch([stagePicture, stageIsOwnFrame, stageTick, stageCanvasRef, showZones], () => nextTick(drawStage));

watch(
  status,
  (value) => {
    if (value === 'ready') nextTick(revealSelected);
    updateHeaderActions();
  },
  { immediate: true },
);

watch(bundleBusy, updateHeaderActions);

watch(
  () => props.openedAt,
  () => {
    if (props.startAtMs !== undefined && status.value === 'ready') jumpToMs(props.startAtMs);
  },
);

onBeforeUnmount(() => {
  clearTimeout(thumbTimer);
  if (showPlayback.value) nvrController.stop();
});

onMounted(() => {
  load(props.event.cameraId, props.event.id, props.startAtMs);
});

defineExpose({
  closesBySwipe,
});
</script>
