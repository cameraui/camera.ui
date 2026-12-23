<template>
  <div class="event-trace flex flex-col h-full min-h-0 overflow-hidden text-wrap">
    <div v-if="status === 'loading'" class="flex items-center justify-center py-12">
      <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
    </div>

    <div v-else-if="status === 'empty'" class="text-sm text-muted text-center py-12">
      {{ $t('views.recordings.trace.empty') }}
    </div>

    <div v-else-if="status === 'unavailable'" class="text-sm text-muted text-center py-12">
      {{ $t('views.recordings.trace.unavailable') }}
    </div>

    <template v-else-if="status === 'ready'">
      <div ref="stageRef" class="stage relative w-full bg-black shrink-0 overflow-hidden">
        <VueZoomable
          v-model:pan="stagePan"
          v-model:zoom="stageZoomLevel"
          :pan-enabled="stageZoomLevel > 1"
          :enable-control-button="false"
          :dbl-click-enabled="false"
          :min-zoom="1"
          :max-zoom="STAGE_MAX_ZOOM"
          :selector="`[data-stage-zoom='${zoomId}']`"
          zoom-origin="pointer"
          class="absolute inset-0 flex items-center justify-center"
          :class="{ 'zoom-constraining': stageConstraining }"
          @panned="onStageZoomPan"
          @zoom="onStageZoomPan"
          @dblclick="onStageDoubleClick"
          @touchstart="onStageTouchStart"
          @touchend="onStageTouchEnd"
        >
          <div ref="frameRef" :data-stage-zoom="zoomId" class="frame relative" :style="{ '--ar-w': stageAspect.w, '--ar-h': stageAspect.h }">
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
                  <span v-if="stageLoading || selected?.status === 'pending' || framesStatus === 'loading'">{{ $t('views.recordings.trace.loading_frames') }}</span>
                  <span v-else-if="!stageNotice">{{ $t('views.recordings.trace.missing') }}</span>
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
          </div>
        </VueZoomable>

        <div v-if="stageNotice" class="absolute inset-0 z-[4] flex items-center justify-center bg-black/60 pointer-events-none">
          <CuiMediaNotice :title="$t(stageNotice.title)" :hint="$t(stageNotice.hint)">
            <template #icon><component :is="stageNotice.icon" /></template>
          </CuiMediaNotice>
        </div>

        <div v-if="stageMinimapStyle" class="zoom-minimap" :style="stageMinimapBoxStyle ?? undefined">
          <div class="zoom-minimap-viewport" :style="stageMinimapStyle" />
        </div>

        <div class="absolute top-2 right-2 z-[5] dark-mode">
          <Button
            v-tooltip.bottom="{ value: $t('views.recordings.trace.zones') }"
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

        <div class="absolute bottom-0 inset-x-0 z-[5] dark-mode">
          <div class="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent pointer-events-none" />
          <div class="relative flex items-center gap-2 px-3 pb-2 pt-6">
            <Button v-tooltip.top="{ value: playButtonHint }" text severity="contrast" class="control-bar-btn" @click="showPlayback ? togglePlay() : togglePlayback()">
              <template #icon>
                <i-tabler:player-pause v-if="isPlaying" class="w-[18px] h-[18px]" />
                <i-tabler:player-play v-else class="w-[18px] h-[18px]" />
              </template>
            </Button>
            <template v-if="showPlayback">
              <Button v-tooltip.top="{ value: $t('views.recordings.trace.show_frame') }" text severity="contrast" class="control-bar-btn" @click="togglePlayback">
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
            <template v-else-if="selected">
              <span class="font-mono text-sm text-white ml-1">+{{ relativeSeconds(selected.tick.tMs) }}s</span>
              <span class="text-xs text-white/70">{{ formatTime(selected.tick.tMs) }}</span>
              <span :class="['text-[10px] px-1.5 py-0.5 rounded-lg font-semibold', statusClass(selected.status)]">
                {{ $t(`views.recordings.trace.status_${selected.status}`) }}
              </span>
              <span class="ml-auto text-[10px] font-mono text-white/50">{{ frameSource(selected.tick) }}</span>
            </template>
          </div>
        </div>
      </div>

      <div class="bg-black shrink-0">
        <div class="flex items-center gap-2 h-7 px-4 pt-2 text-[10px] text-white/50 whitespace-nowrap overflow-hidden">
          <span class="shrink-0">{{ $t('views.recordings.trace.summary', { loaded: frames.length, total }) }}</span>
          <form class="flex items-center gap-1 shrink-0 dark-mode" @submit.prevent="jumpToTime">
            <DatePicker
              v-model="jumpAt"
              v-tooltip.top="{ value: $t('views.recordings.trace.jump_to_time') }"
              time-only
              show-seconds
              hour-format="24"
              size="small"
              :aria-label="$t('views.recordings.trace.jump_to_time')"
              :pt="{ pcInputText: { root: { class: '!h-5 !w-[84px] !px-1.5 !py-0 !text-[11px] tabular-nums' } } }"
              @keydown.enter.prevent="jumpToTime"
            />
            <Button type="submit" text severity="contrast" class="control-bar-btn !w-5 !h-5" :disabled="!jumpAt">
              <template #icon>
                <i-tabler:arrow-right class="w-3.5 h-3.5" />
              </template>
            </Button>
          </form>
          <ProgressSpinner
            v-if="framesStatus === 'loading'"
            v-tooltip.top="{ value: $t('views.recordings.trace.loading_frames') }"
            class="w-[12px] h-[12px] m-0 shrink-0"
            stroke-width="6"
          />
          <span
            v-if="codecFallback"
            v-tooltip.top="{ value: $t('views.recordings.trace.codec_fallback') }"
            class="ml-auto min-w-0 flex items-center gap-1 text-amber-400"
          >
            <i-mdi:alert-outline class="w-3.5 h-3.5 shrink-0" />
            <span class="truncate">{{ $t('views.recordings.trace.codec_fallback_short') }}</span>
          </span>
        </div>
        <div class="relative">
          <Button
            v-if="hasEarlier"
            v-tooltip.top="{ value: $t('views.recordings.trace.earlier') }"
            rounded
            severity="secondary"
            class="!absolute left-2 top-1/2 -translate-y-1/2 z-[2] cui-icon-md shadow-md opacity-80 hover:opacity-100"
            :loading="earlierBusy"
            @click="showEarlier"
          >
            <template #icon>
              <i-tabler:chevron-left class="w-4 h-4" />
            </template>
          </Button>
          <div ref="stripRef" class="strip flex gap-2 px-4 pt-2 pb-3 overflow-x-auto" @scroll.passive="onStripScroll">
            <button
              v-for="(frame, index) in frames"
              :key="frame.tick.tMs"
              type="button"
              class="thumb shrink-0 rounded-lg overflow-hidden bg-black border-2 transition cursor-pointer"
              :class="index === selectedIndex ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100 hover:border-white/40'"
              :style="{ width: `${THUMB_WIDTH}px`, aspectRatio: frameAspect(frame) }"
              v-tooltip.top="{ value: `+${relativeSeconds(frame.tick.tMs)}s · ${formatTime(frame.tick.tMs)}` }"
              @click="select(index)"
            >
              <canvas v-if="frame.thumb" :ref="(el) => setThumbCanvas(index, el)" class="block w-full h-full" />
              <div v-else class="w-full h-full flex items-center justify-center text-[10px] text-white/50 px-1 text-center">+{{ relativeSeconds(frame.tick.tMs) }}s</div>
            </button>
          </div>
        </div>
      </div>

      <div class="flex-1 min-h-0 overflow-y-auto">
        <div v-if="selected" class="flex flex-col gap-2 px-4 py-3" :class="{ 'pb-safe-offset-3': mdBreakpoint }">
          <div class="tile">
            <div class="tile-head">
              <i-tabler:activity class="w-3.5 h-3.5" />
              <span>{{ $t('views.recordings.trace.motion_boxes') }}</span>
            </div>
            <span class="tile-value text-color">{{ selected.tick.motion?.length ?? 0 }}</span>
          </div>

          <div class="tile">
            <div class="tile-head">
              <i-tabler:focus-centered class="w-3.5 h-3.5" />
              <span>{{ $t('views.recordings.trace.objects') }}</span>
            </div>
            <div v-if="selected.tick.world.length" class="chips">
              <span v-for="(obj, i) in selected.tick.world" :key="i" class="chip">
                <span class="chip-dot" :style="{ background: STATE_COLORS[obj.state] ?? '#fff' }" />
                {{ objectText(selected.tick, obj) }}
              </span>
            </div>
            <span v-else class="tile-empty">–</span>
          </div>

          <div class="tile">
            <div class="tile-head">
              <i-tabler:id class="w-3.5 h-3.5" />
              <span>{{ $t('views.recordings.trace.attributes') }}</span>
            </div>
            <div v-if="selected.tick.attrs?.length" class="chips">
              <span v-for="(attr, i) in selected.tick.attrs" :key="i" class="chip">
                <span class="chip-dot" :style="{ background: ATTRIBUTE_COLORS[attr.type] ?? '#fff' }" />
                {{ attributeText(attr) }}
              </span>
            </div>
            <span v-else class="tile-empty">–</span>
          </div>

          <div v-if="shownReads.length" class="tile">
            <div class="tile-head">
              <i-tabler:face-id class="w-3.5 h-3.5" />
              <span>{{ $t('views.recordings.trace.face_reads') }}</span>
            </div>
            <div class="chips">
              <span v-for="(read, i) in shownReads" :key="i" class="chip">
                <span class="chip-dot" :style="{ background: ATTRIBUTE_COLORS.face }" />
                {{ readText(read) }}
              </span>
            </div>
          </div>

          <div class="tile">
            <div class="tile-head">
              <i-tabler:eye class="w-3.5 h-3.5" />
              <span>{{ $t('views.recordings.trace.raw_detections') }}</span>
            </div>
            <div v-if="selected.tick.detections.length" class="chips">
              <span v-for="(det, i) in selected.tick.detections" :key="i" class="chip">{{ det.label }} {{ pct(det.confidence) }}</span>
            </div>
            <span v-else class="tile-empty">{{ selected.tick.objectRan === false ? $t('views.recordings.trace.detector_idle') : '–' }}</span>
          </div>

          <div class="tile">
            <div class="tile-head">
              <i-tabler:camera-bolt class="w-3.5 h-3.5" />
              <span>{{ $t('views.recordings.trace.camera_report') }}</span>
            </div>
            <div v-if="selected.tick.witness?.length" class="chips">
              <span v-for="(label, i) in selected.tick.witness" :key="i" class="chip">{{ label }}</span>
            </div>
            <span v-else class="tile-empty">–</span>
          </div>

          <div class="tile">
            <div class="tile-head">
              <i-tabler:route class="w-3.5 h-3.5" />
              <span>{{ $t('views.recordings.trace.world_events') }}</span>
            </div>
            <div v-if="selected.tick.events.length" class="chips">
              <span v-for="(e, i) in selected.tick.events" :key="i" class="chip">{{ eventText(e) }}</span>
            </div>
            <span v-else class="tile-empty">–</span>
          </div>

          <div class="tile">
            <div class="tile-head">
              <i-tabler:bolt class="w-3.5 h-3.5" />
              <span>{{ $t('views.recordings.trace.triggers') }}</span>
            </div>
            <div v-if="triggerTexts.length" class="chips">
              <span v-for="(text, i) in triggerTexts" :key="i" class="chip">{{ text }}</span>
            </div>
            <span v-else class="tile-empty">–</span>
          </div>

          <div class="tile">
            <div class="tile-head">
              <i-tabler:info-circle class="w-3.5 h-3.5" />
              <span>{{ $t('views.recordings.trace.info') }}</span>
            </div>
            <div v-if="findings.length" class="chips">
              <span v-for="(finding, i) in findings" :key="i" class="chip">
                <span class="text-muted">{{ $t(`views.recordings.trace.scope_${finding.scope}`) }}</span>
                {{ finding.text }}
              </span>
            </div>
            <span v-else class="tile-empty">–</span>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { playheadUs, useEventTrace, useNvrPlayback, useRecordingExport } from '@camera.ui/nvr';
import VueZoomable from 'vue-zoomable';
import DownloadIcon from '~icons/tabler/download';

import { detectionStyle } from '@/common/detectionLabels.js';
import { PLAYBACK_NOTICES } from '@/components/CuiMediaNotice/types.js';
import { audioLabelKey, detectionLabelKey, sensorLabelKey } from '@/common/eventLabels.js';
import { extractErrorMessage, randomLetter } from '@/common/utils.js';
import { buildStoredZip } from '@/utils/zipStore.js';
import { boxIntersectsPolygon, boxMatchesZone } from '@/utils/zoneGeometry.js';
import { noticeKey } from '../EpisodePlayer/playback.js';
import EventTraceScrubber from './EventTraceScrubber.vue';
import { isShownRead } from './reads.js';

import type { DialogRefProps } from '@/composables/useCuiDialog.js';
import type { ZipEntry } from '@/utils/zipStore.js';
import type { TraceDetection, TraceFrame, TraceFrameStatus, TraceTick } from '@camera.ui/nvr';
import type { AlertZone, BoundingBox, EventTrigger, MotionZone, ObjectZone, PrivacyZone } from '@camera.ui/sdk';
import type { EventTraceProps } from './types.js';

interface TraceFinding {
  scope: 'frame' | 'event';
  text: string;
}

const props = defineProps<EventTraceProps>();

const log = useLogger();
const toast = useCuiToast();
const { t } = useI18n();
const { mdBreakpoint } = useSharedCuiBreakpoint();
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

const THUMB_WIDTH = 144;
const STRIP_GAP = 8;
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
const stripRef = useTemplateRef<HTMLElement>('stripRef');
const stageRef = useTemplateRef<HTMLElement>('stageRef');
const frameRef = useTemplateRef<HTMLElement>('frameRef');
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

const zoomId = randomLetter();
const {
  zoom: stageZoomLevel,
  pan: stagePan,
  constraining: stageConstraining,
  minimapStyle: stageMinimapStyle,
  minimapBoxStyle: stageMinimapBoxStyle,
  onZoomPan: onStageZoomPan,
  onDoubleClick: onStageDoubleClick,
  onTouchStart: onStageTouchStart,
  onTouchEnd: onStageTouchEnd,
} = useStageZoom(stageRef, frameRef);

const selectedIndex = computed(() => frames.value.findIndex((f) => f.tick === selectedTick.value));
const selected = computed<TraceFrame | undefined>(() => frames.value[selectedIndex.value]);

const stageAspect = computed(() => {
  if (ownFrameSize.value) return ownFrameSize.value;
  const picture = stagePicture.value ?? selected.value?.thumb ?? frames.value.find((f) => f.thumb)?.thumb;
  return picture?.width ? { w: picture.width, h: picture.height } : { w: 16, h: 9 };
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

const findings = computed<TraceFinding[]>(() => {
  const tick = selected.value?.tick;
  if (!tick) return [];
  const out: TraceFinding[] = [];
  const frame = (text: string) => out.push({ scope: 'frame', text });
  const event = (text: string) => out.push({ scope: 'event', text });

  if (tick.objectRan !== false) {
    for (const det of tick.detections) {
      if (rawTaken(tick, det)) continue;
      frame(rawFinding(det, tick));
    }
  }
  if (tick.external && tick.objectRan && tick.detections.length === 0) frame(t('views.recordings.trace.hint_assist_empty'));
  for (const obj of tick.world) {
    if (obj.state === 'tentative') frame(t('views.recordings.trace.hint_tentative', { label: obj.label, id: obj.id }));
    if (obj.state === 'reported') frame(t('views.recordings.trace.hint_assist_missed', { label: obj.label }));
  }
  for (const attr of tick.attrs ?? []) {
    if (attr.weak) frame(droppedFinding(attr));
  }
  for (const read of shownReads.value) {
    const face = `face${read.parent !== undefined ? ` #${read.parent}` : ''}`;
    if (read.match && !read.name && !read.single) {
      frame(t('views.recordings.trace.hint_read_held', { face, name: read.match, votes: read.votes ?? 0, reads: read.reads ?? 0 }));
    } else if (!read.match && read.closest) {
      frame(t('views.recordings.trace.hint_read_missed', { face, seen: missText(read) }));
    }
  }
  for (const e of tick.events) {
    if (e.kind === 'objectEntered' && e.attested) frame(t('views.recordings.trace.hint_witness', { label: e.label, id: e.id }));
  }

  if (props.camera.notificationSettings?.enabled === false) event(t('views.recordings.trace.hint_notifications_off'));
  const segments = props.event.segments ?? [];
  if (segments.length === 0) {
    event(t('views.recordings.trace.hint_motion_only'));
    return out;
  }
  const detections = segments.flatMap((segment) => segment.detections);
  const blocked = detections.filter((d) => d.alert === false).map((d) => d.label);
  if (blocked.length > 0 && !detections.some((d) => d.alert !== false)) {
    event(t('views.recordings.trace.hint_outside_alert_zones', { labels: [...new Set(blocked)].join(', ') }));
  }
  return out;
});

const isPlaying = computed(() => nvrController.mode.value === 'play');
const playButtonHint = computed(() => {
  if (!showPlayback.value) return t('views.recordings.trace.playback');
  return isPlaying.value ? t('views.recordings.trace.pause') : t('views.recordings.trace.play');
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
  scrollThumbIntoView('instant');
  loadVisible();
}

function loadVisible(): void {
  const strip = stripRef.value;
  if (!strip) return;
  const step = THUMB_WIDTH + STRIP_GAP;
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
    const strip = stripRef.value;
    const scrollBefore = strip?.scrollLeft ?? 0;
    const added = await loadEarlier();
    if (added === 0) return;
    await nextTick();
    if (strip) strip.scrollLeft = scrollBefore + added * (THUMB_WIDTH + STRIP_GAP);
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
    labelBox(ctx, box, w, h, MOTION_COLOR, t('views.recordings.trace.motion_label'), scale);
  }

  ctx.setLineDash([5 * scale, 3 * scale]);
  for (const det of tick.detections) {
    if (rawTaken(tick, det)) continue;
    const box: [number, number, number, number] = [det.x, det.y, det.width, det.height];
    strokeBox(ctx, box, w, h, RAW_COLOR);
    labelBox(ctx, box, w, h, RAW_COLOR, `${det.label} ${pct(det.confidence)} ${t('views.recordings.trace.raw_label')}`, scale, true);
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
    labelBox(ctx, attr.box, w, h, color, `${attr.type}:${attr.label} ${pct(attr.conf)}${attr.weak ? ` ${t('views.recordings.trace.dropped_label')}` : ''}`, scale, true);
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
    labelBox(ctx, box, w, h, zone.color, `${t(`components.polygon.kind_${kind}`)} · ${zone.name}`, scale);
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

function scrollThumbIntoView(behavior: ScrollBehavior): void {
  const strip = stripRef.value;
  const thumb = strip?.children[selectedIndex.value];
  if (thumb instanceof HTMLElement) thumb.scrollIntoView({ block: 'nearest', inline: 'center', behavior });
}

function frameAspect(frame: TraceFrame): string {
  if (frame.thumb) return `${frame.thumb.width} / ${frame.thumb.height}`;
  return `${stageAspect.value.w} / ${stageAspect.value.h}`;
}

function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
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

function formatTime(tMs: number): string {
  return new Date(tMs).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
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
  if (obj.state === 'reported' || (obj.state === 'external' && !foundByAssist(tick, obj))) return t('views.recordings.trace.state_external');
  if (obj.state === 'external') return t('views.recordings.trace.state_assist');
  return t(`views.recordings.trace.state_${obj.state}`, obj.state);
}

function foundByAssist(tick: TraceTick, obj: TraceTick['world'][number]): boolean {
  return tick.detections.some((det) => det.label.toLowerCase() === obj.label.toLowerCase() && missedThreshold(det) === undefined);
}

function objectLabel(tick: TraceTick, obj: TraceTick['world'][number]): string {
  return `${obj.label} ${pct(obj.score ?? obj.conf)}${objectId(obj)} ${stateText(tick, obj)}${lastSure(obj, ' (', ')')}`;
}

function objectText(tick: TraceTick, obj: TraceTick['world'][number]): string {
  return `${obj.label}${objectId(obj)} · ${stateText(tick, obj)} · ${pct(obj.score ?? obj.conf)}${lastSure(obj, ' · ')}`;
}

function lastSure(obj: TraceTick['world'][number], before: string, after = ''): string {
  return obj.score === undefined ? '' : `${before}${t('views.recordings.trace.last_sure', { value: pct(obj.conf) })}${after}`;
}

function triggerText(trigger: EventTrigger): string {
  const parts = [t(trigger.type === 'audio' && trigger.label ? audioLabelKey(trigger.label) : sensorLabelKey(trigger.type))];
  if (trigger.lineName) parts.push(trigger.lineName);
  if (trigger.type === 'line-crossing' && trigger.label) parts.push(t(detectionLabelKey(trigger.label)));
  // older events only know the first and last hit
  const spans: [number, number][] = trigger.occurrences ?? [[trigger.firstSeen, trigger.lastSeen]];
  parts.push(spans.map(offsetSpan).join(', '));
  if (trigger.score !== undefined) parts.push(pct(trigger.score));
  return parts.join(' · ');
}

function offsetSpan([from, to]: [number, number]): string {
  const start = `+${relativeSeconds(from)}s`;
  return to - from < 1000 ? start : t('components.timeline.moment_range', { from: start, to: `+${relativeSeconds(to)}s` });
}

function eventText(e: TraceTick['events'][number]): string {
  const id = e.state === 'external' || e.state === 'crossed' ? '' : ` #${e.id}`;
  return `${e.kind} ${e.label}${id}`;
}

function attributeText(attr: NonNullable<TraceTick['attrs']>[number]): string {
  const dropped = attr.weak ? ` · ${t('views.recordings.trace.dropped_label')}` : '';
  return `${attr.type}:${attr.label} ${pct(attr.conf)}${attr.parent !== undefined ? ` (#${attr.parent})` : ''}${dropped}`;
}

function missText(read: NonNullable<TraceTick['reads']>[number]): string {
  const closest = { name: read.closest, score: pct(read.closestScore ?? 0) };
  if (!read.runnerUp) return t('views.recordings.trace.read_closest', closest);
  return t('views.recordings.trace.read_between', { ...closest, runnerUp: read.runnerUp, runnerUpScore: pct(read.runnerUpScore ?? 0) });
}

function readText(read: NonNullable<TraceTick['reads']>[number]): string {
  const face = `face${read.parent !== undefined ? ` #${read.parent}` : ''}`;
  const seen = read.match ? `${read.match} ${pct(read.score ?? 0)}` : read.closest ? missText(read) : t('views.recordings.trace.read_no_match');
  let vote = '';
  if (read.single) vote = t('views.recordings.trace.read_single');
  else if (read.name) vote = t('views.recordings.trace.read_named', { name: read.name });
  else if (read.leader) vote = t('views.recordings.trace.read_votes', { name: read.leader, votes: read.votes ?? 0, reads: read.reads ?? 0 });
  return `${face} · ${seen}${vote ? ` · ${vote}` : ''}`;
}

function droppedFinding(attr: NonNullable<TraceTick['attrs']>[number]): string {
  const saved = trace.value?.config;
  const settings = props.camera.detectionSettings;
  if (attr.type === 'face') {
    const min = saved?.face?.confidence ?? settings?.face?.confidence ?? 0.5;
    return t('views.recordings.trace.hint_below_threshold', { label: 'face', min: pct(min) });
  }
  const plate = saved?.licensePlate ?? settings?.licensePlate;
  const label = `plate ${attr.label}`;
  if (attr.weak === 'ocr') return t('views.recordings.trace.hint_plate_unsure', { label, value: pct(attr.conf), min: pct(plate?.ocrConfidence ?? 0.9) });
  if (attr.weak === 'length') return t('views.recordings.trace.hint_plate_short', { label, min: plate?.minLength ?? 4 });
  return t('views.recordings.trace.hint_below_threshold', { label, min: pct(plate?.confidence ?? 0.3) });
}

function rawFinding(det: TraceDetection, tick: TraceTick): string {
  const { label } = det;
  const box: BoundingBox = { x: det.x, y: det.y, width: det.width, height: det.height };
  const min = missedThreshold(det);
  if (min !== undefined) return t('views.recordings.trace.hint_below_threshold', { label, min: pct(min) });
  if (tick.external && !tick.world.some((obj) => obj.label.toLowerCase() === label.toLowerCase())) return t('views.recordings.trace.hint_assist_other_label', { label });
  if (droppingPrivacyZones.value.some((zone) => boxIntersectsPolygon(box, zone.points))) return t('views.recordings.trace.hint_in_privacy', { label });
  if (objectZones.value.length > 0) {
    const inside = objectZones.value.filter((zone) => boxMatchesZone(box, zone.points, zone.type));
    if (inside.length === 0) return t('views.recordings.trace.hint_outside_zones', { label });
    const allowed = inside.some((zone) => zone.labels.length === 0 || zone.labels.some((l) => l.toLowerCase() === label.toLowerCase()));
    if (!allowed) return t('views.recordings.trace.hint_label_not_in_zone', { label, zones: inside.map((zone) => zone.name).join(', ') });
  }
  if (det.clipped) return t('views.recordings.trace.hint_cut_off', { label });
  return t('views.recordings.trace.hint_not_confirmed', { label });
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
    toast.add({ severity: 'error', summary: t('views.recordings.trace.bundle_failed'), detail: extractErrorMessage(error), life: 5000 });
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

function updateHeaderActions(): void {
  if (!dialogRefProps.headerActions) return;
  dialogRefProps.headerActions.value = [
    {
      icon: DownloadIcon,
      tooltip: t('views.recordings.trace.bundle_hint'),
      onClick: () => exportBundle(),
      loading: bundleBusy.value,
      disabled: status.value !== 'ready',
    },
  ];
}

useEventListener(
  stripRef,
  'wheel',
  (e: WheelEvent) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      stripRef.value?.scrollBy({ left: e.deltaY });
    }
  },
  { passive: false },
);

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
  nextTick(() => scrollThumbIntoView('smooth'));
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
</script>

<style scoped>
.stage {
  height: clamp(200px, 42vh, 480px);
  container-type: size;
}

.frame {
  width: min(100cqw, calc(100cqh * var(--ar-w) / var(--ar-h)));
  height: min(100cqh, calc(100cqw * var(--ar-h) / var(--ar-w)));
}

.zoom-constraining :deep(> *) {
  transition: transform 0.15s ease-out !important;
}

.zoom-minimap {
  bottom: 56px;
  z-index: 5;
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

.tile {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  min-width: 0;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border-color);
  border-radius: 0.75rem;
  background: var(--card-background);
}

.tile-head {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-secondary-color);
}

.tile-value {
  font-size: 1.125rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
}

.tile-empty {
  font-size: 0.75rem;
  color: var(--text-secondary-color);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  max-width: 100%;
  padding: 0.125rem 0.5rem;
  border: 1px solid var(--border-color);
  border-radius: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-color);
}

.chip-dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 9999px;
  flex-shrink: 0;
}

.strip {
  scrollbar-width: none;
}

.strip::-webkit-scrollbar {
  display: none;
}
</style>
