<template>
  <div class="camera-stream-event-container">
    <div class="stream-wrapper">
      <CuiCameraCard
        ref="cameraCardRef"
        :key="camera.name"
        v-model:source-role="qualityRole"
        activity-mode="always-on"
        streaming-mode="auto"
        :camera-info="camera.name"
        flat-card
        :resizable="mdBreakpoint"
        player-format
        :swipe-closes="mdBreakpoint"
        :card-props="{ pt: { root: { class: { '!rounded-lg': true } } } }"
        :camera-name-overlay="false"
        :toolbar="false"
        :subcontrol="true"
        :subcontrol-ptz-button="false"
        :control-pip-button="nativePip"
        :control-microphone-button="false"
      />

      <Transition
        enter-active-class="transition-all duration-300 ease-out"
        enter-from-class="opacity-0 -translate-y-2"
        enter-to-class="opacity-100 translate-y-0"
        leave-active-class="transition-all duration-200 ease-in"
        leave-from-class="opacity-100 translate-y-0"
        leave-to-class="opacity-0 -translate-y-2"
      >
        <div v-if="currentDescription && showDescription" class="ai-description-overlay">
          <i-tabler:sparkles class="w-4 h-4 text-white/90 shrink-0 mt-0.5" />
          <div class="min-w-0">
            <p class="text-sm font-semibold text-white">{{ currentDescription.title }}</p>
            <p class="text-xs text-white/85 mt-1">{{ currentDescription.description }}</p>
          </div>
        </div>
      </Transition>
    </div>

    <CuiTimeline
      ref="cuiTimelineRef"
      :key="camera.name"
      v-model:segment="timelineSegment"
      :views="timelineViews"
      :find-count="findCount"
      :camera-ids="[camera._id]"
      :initial-timestamp="eventTimestamp"
      :loading="!isContentReady"
      :type="mdBreakpoint ? 'vertical' : 'horizontal'"
      :ignore-bottom-safe-area="mdBreakpoint"
      :show-zoom="false"
      :show-date="false"
      :md-breakpoint="mdBreakpoint"
      :only-events="findKeys"
      :locks="recordingLocks.locks.value"
      class="flex w-full border-t-[1px] border-color"
      :class="mdBreakpoint ? 'h-full min-h-0' : 'h-[200px] shrink-0'"
      :card-class="{
        'mt-auto': !mdBreakpoint,
      }"
      flat-card
      @scrolling="onTimelineScroll"
      @lock-select="openRecordingLocks"
    >
      <template #find="{ layout }">
        <CuiFindObjectView :layout @open="openFindMatch" @show-all="showAllSimilar" />
      </template>
    </CuiTimeline>
  </div>
</template>

<script setup lang="ts">
import { CuiTimeline, useEventStore, useNvrPlayback, useRecordingExport, useRecordingLocks } from '@camera.ui/nvr';
import DownloadIcon from '~icons/tabler/download';
import TraceIcon from '~icons/tabler/list-search';
import SparklesIcon from '~icons/tabler/sparkles';

import { nativePip } from '@/common/pipService.js';
import { extractErrorMessage } from '@/common/utils.js';
import { FindObjectKey } from '@/components/CuiFindObjectView/types.js';

import type CuiCameraCard from '@/components/CuiCameraCard/CuiCameraCard.vue';
import type { SimilarSearchRequest } from '@/components/CuiSimilarPicker/types.js';
import type { SimilarResultOpen } from '@/components/CuiSimilarResults/types.js';
import type { DialogRefProps } from '@/composables/useCuiDialog.js';
import type { EventDescription, RecordingLock } from '@camera.ui/nvr';
import type { StreamingRole } from '@camera.ui/sdk';
import type { DynamicDialogInstance } from 'openvue/dynamicdialogoptions';
import type { Ref } from 'vue';
import type { CameraStreamEventProps } from './types.js';

const props = defineProps<CameraStreamEventProps>();

const log = useLogger();
const toast = useCuiToast();
const { t } = useI18n();
const { mdBreakpoint } = useSharedCuiBreakpoint();
const { isAvailable: nvrAvailable, exportRange } = useRecordingExport();
const { openEventTrace } = useEventTraceDialog();
const { openSimilarSearch } = useSimilarSearchRoute();
const eventStore = useEventStore();

const dialogRef = inject<Ref<DynamicDialogInstance>>('dialogRef')!;
const dialogRefProps = inject<DialogRefProps>('dialogRefProps')!;
const headerToggles = inject<Record<number, boolean>>('dialogHeaderToggles', {});
const dialogTitle = inject<Ref<string> | undefined>('dialogTitle', undefined);

const cameraCardRef = useTemplateRef<InstanceType<typeof CuiCameraCard>>('cameraCardRef');
const cuiTimelineRef = useTemplateRef<InstanceType<typeof CuiTimeline>>('cuiTimelineRef');
const camera = shallowRef(props.camera);
const eventTimestamp = ref(props.eventTimestamp);
const isContentReady = ref(false);
const qualityRole = ref<StreamingRole>();
const isDownloading = ref(false);

useTimelineEntryMenu(cuiTimelineRef);
const find = useFindObject({ searchable: () => Boolean(camera.value?.assignments?.object) });
const { segment: timelineSegment, views: timelineViews, keys: findKeys, count: findCount } = find;

provide(FindObjectKey, find);
if (props.similarPick) find.add(props.similarPick.camera, props.similarPick.request);

let playbackStarted = false;

const playbackSourceRole = computed(() => camera.value.interfaceSettings?.playbackSource ?? 'auto');

const nvrController = useNvrPlayback(
  computed(() => camera.value._id),
  { sourceRole: playbackSourceRole },
);

const recordingLocks = useRecordingLocks(
  computed(() => camera.value._id),
  computed(() => can('recordings:read', camera.value._id)),
);
const { openRecordingLocks } = useRecordingLocksDialog(recordingLocks, jumpToLock);

const isLoading = computed(() => Boolean(dialogRefProps.loading?.value));
const showDescription = computed(() => headerToggles[0] ?? false);
const currentDescription = computed<EventDescription | undefined>(() => {
  return cuiTimelineRef.value?.currentEventDescription;
});
const hasCurrentEvent = computed(() => Boolean(cuiTimelineRef.value?.currentEvent));
const isLive = computed(() => cuiTimelineRef.value?.isLive ?? true);
function openTrace(): void {
  const current = cuiTimelineRef.value?.currentEvent;
  const event = current ? eventStore.getEvent(current.id) : undefined;
  if (!event) return;
  const at = nvrController.currentTimestamp.value > 0 ? Math.floor(nvrController.currentTimestamp.value / 1000) : undefined;
  openEventTrace(event, camera.value, at);
}

async function handleDownload(): Promise<void> {
  if (isDownloading.value) return;
  const ev = cuiTimelineRef.value?.currentEvent;
  if (!ev) return;
  if (!nvrAvailable.value) return;

  isDownloading.value = true;
  try {
    const result = await exportRange(ev.cameraId, ev.startMs, ev.endMs, { sourceRole: nvrController.effectiveRole.value || undefined });
    await download({ url: result.url, filename: result.filename });
  } catch (error) {
    log.error('Download failed:', error);
    toast.add({ severity: 'error', summary: t('recordings.page.download_failed'), detail: extractErrorMessage(error), life: 5000 });
  } finally {
    isDownloading.value = false;
  }
}

function openFindMatch({ event, camera: matchCamera, timestamp }: SimilarResultOpen): void {
  find.releaseAll(false);
  if (event.cameraId === camera.value._id) {
    cuiTimelineRef.value?.scrollToEvent(timestamp);
    return;
  }
  if (!matchCamera) return;
  camera.value = matchCamera;
  eventTimestamp.value = timestamp;
  if (dialogTitle) dialogTitle.value = matchCamera.name;
  nvrController.play(timestamp * 1000);
}

function showAllSimilar(requests: SimilarSearchRequest[]): void {
  dialogRef.value.close();
  openSimilarSearch(requests);
}

function jumpToLock(lock: RecordingLock): void {
  timelineSegment.value = 'timeline';
  nvrController.play(lock.startMs * 1000);
  cuiTimelineRef.value?.scrollToTime(lock.startMs);
}

function onTimelineScroll(scrolling: boolean) {
  cameraCardRef.value?.timelineScroll(scrolling);
}

function closesBySwipe(target: Node): boolean {
  const card = cameraCardRef.value;
  return Boolean(card?.swipeBackEnabled && card.videoContainer?.contains(target));
}

function resolveGoTo(): string | undefined {
  const liveMs = nvrController.currentTimestamp.value > 0 ? Math.floor(nvrController.currentTimestamp.value / 1000) : eventTimestamp.value;
  if (!liveMs) return `/cameras/${encodeURIComponent(camera.value.name)}`;
  return `/cameras/${encodeURIComponent(camera.value.name)}?startTs=${liveMs}`;
}

watch(
  [hasCurrentEvent, isLive, isDownloading, nvrAvailable, () => can('analysis:read', camera.value._id), () => can('export:write', camera.value._id)],
  ([hasEvent, live, , , mayAnalyse, mayExport]) => {
    if (!dialogRefProps.headerActions) return;
    const eventActionable = !live && hasEvent && nvrAvailable.value;
    dialogRefProps.headerActions.value = [
      { icon: SparklesIcon, tooltip: t('live.player.ai_descriptions'), toggle: true, onClick: () => {} },
      ...(mayAnalyse ? [{ icon: TraceIcon, tooltip: t('event_trace.view.open'), onClick: openTrace, disabled: !eventActionable }] : []),
      ...(mayExport
        ? [{ icon: DownloadIcon, tooltip: t('recordings.page.download'), onClick: handleDownload, loading: isDownloading.value, disabled: !eventActionable }]
        : []),
    ];
  },
  { immediate: true },
);

if (eventTimestamp.value) {
  nvrController.mode.value = 'play';
  nvrController.loading.value = true;
}

watch(
  [nvrAvailable, eventTimestamp],
  ([available, ts]) => {
    if (!available || !ts || playbackStarted) return;
    playbackStarted = true;
    nvrController.play(ts * 1000);
  },
  { immediate: true },
);

onMounted(() => {
  setTimeout(() => {
    isContentReady.value = true;
  }, 300);
});

defineExpose({
  isLoading,
  closesBySwipe,
  resolveGoTo,
});
</script>

<style scoped>
.camera-stream-event-container {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 100%;
  overflow: hidden;
  contain: inline-size;
}

.stream-wrapper {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
}

.stream-wrapper > :first-child {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}

.ai-description-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  padding: 0.75rem 1rem 1.25rem;
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  background: linear-gradient(to bottom, rgba(0, 0, 0, 0.85) 0%, rgba(0, 0, 0, 0.65) 55%, transparent 100%);
  pointer-events: none;
  z-index: 5;
  border-top-left-radius: inherit;
  border-top-right-radius: inherit;
}
</style>
