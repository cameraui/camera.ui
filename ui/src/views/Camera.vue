<template>
  <div
    :class="{
      'pt-2': !phoneLayout,
      'px-2': !phoneLayout,
      'relative z-20 bg-(--ground-background)': swipeBackStyle,
    }"
    :style="swipeBackStyle"
  >
    <div class="w-full h-full flex relative" :class="book ? 'flex-row' : 'flex-col lg:flex-row gap-0 lg:gap-2'">
      <div
        ref="cameraColumnRef"
        class="w-full flex flex-col"
        :class="{
          'h-full': !phoneLayout || book,
          'shrink-0': book,
          // 'h-[50%]': phoneLayout,
        }"
        :style="{
          width: book ? `${book.crease}px` : undefined,
          paddingRight: sideTimeline ? `${sideTimelineWidth + SIDE_TIMELINE_GAP}px` : '0px',
        }"
      >
        <div
          ref="cameraPaneRef"
          :class="{
            'cui-status-under': edgeToEdge && !book,
            'cui-camera-fold camera-toolbar-background': cameraFold,
            'cui-tabletop': tabletop,
            'cui-book': book,
            flex: !phoneLayout,
            'h-full': paneFillsColumn || book,
          }"
          :style="{
            height: tabletop ? `${tabletop.crease}px` : undefined,
            paddingBottom: tabletop ? `${tabletop.margin}px` : book ? 'max(var(--safe-area-inset-bottom), 1rem)' : undefined,
            '--cui-crease-margin': book ? `${book.margin}px` : undefined,
            maxHeight: recordingsInSheet ? undefined : `min(${cameraShare * 100}%, calc(100% - ${TABS_MIN_HEIGHT}px))`,
            minHeight: edgeToEdge ? 'calc(var(--cui-status-bottom) + 60px)' : undefined,
          }"
        >
          <CuiCameraPipCard
            ref="cameraCardRef"
            :key="cameraName"
            v-model:source-role="qualityRole"
            :back-button="phoneLayout || edgeToEdge"
            :camera-info="cameraName"
            :flat-card="phoneLayout"
            :resizable="smBreakpoint"
            player-format
            :control-microphone-button="!phoneLayout || cameraCardIsFullscreen"
            :toolbar-ask-button="assistantReady && !phoneLayout"
            :toolbar-timeline-button="cardTimeline"
            fullscreen-timeline
            :toolbar-description-button="nvrAvailable"
            :event-description="currentDescription"
            :current-event="currentTraceEvent"
            @open-trace="openTraceAtPlayhead"
            :pip-camera="pipCameraQuery"
            @open-camera="openPipCamera"
            :camera-name-overlay="false"
            :card-fit="paneFillsColumn || cameraFold ? 'contain' : 'aspect'"
            show-shortcuts
            view-transition
            class="flex-1 h-full min-w-0"
          />
        </div>

        <div
          v-if="!recordingsInSheet"
          class="group relative z-10 h-3 -my-0.5 shrink-0 flex items-center justify-center cursor-ns-resize touch-none select-none"
          @pointerdown="onSplitStart"
          @pointermove="onSplitMove"
          @pointerup="onSplitEnd"
          @pointercancel="onSplitEnd"
          @dblclick="cameraShare = CAMERA_SHARE_DEFAULT"
        >
          <div class="w-9 h-1 rounded-full bg-surface-400/50 group-hover:bg-surface-400" />
        </div>

        <Card
          v-if="!recordingsInSheet"
          class="cui-card flex-1 min-h-0"
          :pt="{
            content: { class: 'overflow-hidden h-full flex flex-col' },
            body: { class: 'h-full' },
          }"
        >
          <template #content>
            <div v-if="!isContentReady" class="h-full flex items-center justify-center">
              <ProgressSpinner class="w-[32px] h-[32px]" stroke-width="4" />
            </div>
            <Tabs v-else v-model:value="cameraTab" lazy class="h-full flex flex-col">
              <TabList class="shrink-0">
                <Tab v-if="can('events:read', cameraId)" value="0" class="pt-0 text-sm">{{ $t('common.noun.recordings') }}</Tab>
                <Tab value="1" class="pt-0 text-sm">{{ $t('common.noun.cameras') }}</Tab>
                <Tab v-if="can('shares:read', cameraId)" value="2" class="pt-0 text-sm">{{ $t('cameras.share.title') }}</Tab>
              </TabList>

              <TabPanels class="camera-tab-panels px-0 pb-0 flex-1 min-h-0">
                <TabPanel v-if="can('events:read', cameraId)" value="0" class="!overflow-hidden">
                  <CuiCameraRecordings
                    v-if="cameraId"
                    :key="cameraId"
                    :camera-id="cameraId"
                    :camera-name="cameraName"
                    :camera="camera"
                    @scroll-to-event="onScrollToEvent"
                  />
                </TabPanel>
                <TabPanel value="1">
                  <CuiCameraTable :active-camera="cameraName" />
                </TabPanel>
                <TabPanel v-if="can('shares:read', cameraId)" value="2">
                  <CuiCameraShares v-if="cameraId" :camera-id="cameraId" :camera-name="cameraName" />
                </TabPanel>
              </TabPanels>
            </Tabs>
          </template>
        </Card>
      </div>

      <div
        v-if="!cardTimeline"
        v-show="!cameraCardIsFullscreen"
        id="camera-sidebar"
        :class="{
          'min-w-[300px]': smBreakpoint,
          'border-t-[1px] border-color': phoneLayout && !book,
          'flex-1 min-w-0 border-l-[1px] border-color cui-book-timeline': book,
          fixed: sideTimeline,
        }"
        :style="{
          width: sideTimeline ? `${sideTimelineWidth}px` : undefined,
          right: sideTimeline ? (edgeToEdge ? '0.5rem' : 'calc(var(--safe-area-inset-right) + 0.5rem)') : undefined,
          bottom: sideTimeline ? 'var(--cui-bottom-gap)' : undefined,
          height: book
            ? '100%'
            : tabletop
              ? `calc(100% - ${tabletop.crease}px)`
              : `calc(100% - ${topbarOffset}px - var(--safe-area-inset-top) - 0.5rem - var(--cui-bottom-gap))`,
          paddingTop: tabletop ? `${tabletop.margin}px` : undefined,
          paddingLeft: book ? `${book.margin}px` : undefined,
          background: cameraFold ? 'var(--card-background)' : undefined,
          '--twsa-inset-bottom': timelineControlsInset,
        }"
      />
    </div>

    <CuiBottomSheet v-if="recordingsInSheet && isContentReady" v-model="showMobileSheet" height="70vh" max-height="85vh">
      <Tabs :key="cameraName" v-model:value="cameraTab" lazy class="h-full flex flex-col">
        <TabList class="shrink-0 w-full mt-5">
          <Tab v-if="can('events:read', cameraId)" value="0" class="pt-0 text-sm flex-1">{{ $t('common.noun.recordings') }}</Tab>
          <Tab value="1" class="pt-0 text-sm flex-1">{{ $t('common.noun.cameras') }}</Tab>
          <Tab v-if="can('shares:read', cameraId)" value="2" class="pt-0 text-sm flex-1">{{ $t('cameras.share.title') }}</Tab>
        </TabList>
        <TabPanels class="mobile-sheet-panels px-0 pb-0 flex-1 min-h-0">
          <TabPanel v-if="can('events:read', cameraId)" value="0" class="h-full !overflow-hidden">
            <CuiCameraRecordings v-if="cameraId" :key="cameraId" :camera-id="cameraId" :camera-name="cameraName" :camera="camera" @scroll-to-event="onScrollToEvent" />
          </TabPanel>
          <TabPanel value="1" class="h-full overflow-auto">
            <CuiCameraTable :active-camera="cameraName" />
          </TabPanel>
          <TabPanel v-if="can('shares:read', cameraId)" value="2" class="h-full overflow-auto">
            <CuiCameraShares v-if="cameraId" :camera-id="cameraId" :camera-name="cameraName" />
          </TabPanel>
        </TabPanels>
      </Tabs>
    </CuiBottomSheet>

    <Teleport :key="cameraName" :to="horizontalTimeline ? (cameraCardRef?.timelineTarget ?? '#timeline-container') : '#camera-sidebar'" defer>
      <CuiTimeline
        ref="cuiTimelineRef"
        :key="cameraName"
        v-model:segment="timelineSegment"
        :camera-ids="cameraId ? [cameraId] : []"
        :loading="!isContentReady"
        :flat-card="phoneLayout || horizontalTimeline"
        :type="!horizontalTimeline ? 'vertical' : 'horizontal'"
        :views="timelineViews"
        :find-count="findCount"
        :show-zoom="true"
        :initial-timestamp="startTs"
        :only-events="findKeys"
        :class="{
          'absolute bottom-0 left-0 w-full h-[200px] max-h-full': horizontalTimeline,
          'h-full': !horizontalTimeline,
        }"
        :card-class="{
          'h-full': horizontalTimeline,
        }"
        :transparent="horizontalTimeline"
        :dark-mode="cameraCardIsFullscreen"
        :hide-overlay="cameraCardIsFullscreen"
        :trim-mode="!!trimMode"
        :trim-variant="trimMode"
        :export-available="can('export:write', cameraId)"
        :lock-available="can('recordings:write', cameraId) && !cameraCardIsFullscreen"
        :delete-available="can('delete:write', cameraId) && !cameraCardIsFullscreen"
        :locks="recordingLocks.locks.value"
        :ignore-bottom-safe-area="!horizontalTimeline"
        :md-breakpoint="phoneBreakpoint || phoneLayout"
        :zone-filter-active="gridSearchActive"
        :zone-has-regions="gridSearchRegions.length > 0"
        :zone-box-matcher="zoneBoxMatcher"
        @scrolling="onTimelineScroll"
        @toggle-zone-filter="toggleZoneFilter"
        @toggle-export-mode="toggleTrimMode('export')"
        @toggle-lock-mode="toggleTrimMode('keep')"
        @toggle-delete-mode="toggleTrimMode('delete')"
        @lock-select="openRecordingLocks"
        @show-locks="openRecordingLocks()"
      >
        <template #bottom-right>
          <div class="flex gap-2 items-center empty:hidden" :class="horizontalTimeline ? 'flex-row-reverse' : 'flex-col-reverse'">
            <Button
              v-if="phoneLayout && !trimMode && can('talk:write', cameraId)"
              v-tooltip.left="{ value: $t('live.player.two_way_audio') }"
              rounded
              severity="primary"
              :disabled="cameraCardRef?.micButtonDisabled ?? true"
              class="shadow-md pointer-events-auto w-[46px] h-[46px]"
              @click="cameraCardRef?.toggleMicrophone(undefined, true)"
            >
              <template #icon>
                <i-mage:microphone-fill v-if="cameraCardRef?.micActive" width="100%" height="100%" />
                <i-mage:microphone-mute-fill v-else width="100%" height="100%" />
              </template>
            </Button>

            <Button
              v-if="recordingsInSheet && !cameraCardIsFullscreen && !trimMode"
              v-tooltip.left="{ value: $t('common.action.more') }"
              rounded
              severity="secondary"
              class="shadow-md pointer-events-auto w-[42px] h-[42px]"
              @click="showMobileSheet = true"
            >
              <template #icon>
                <i-ri:menu-5-line width="100%" height="100%" />
              </template>
            </Button>

            <Button
              v-if="phoneLayout && assistantReady && !cameraCardIsFullscreen && !trimMode"
              v-tooltip.left="{ value: $t('assistant.chat.ask') }"
              rounded
              severity="secondary"
              class="shadow-md pointer-events-auto w-[42px] h-[42px]"
              @click="cameraCardRef?.askAssistant()"
            >
              <template #icon>
                <i-tabler:sparkles width="100%" height="100%" />
              </template>
            </Button>

            <CuiTimelineExport v-if="trimMode === 'export' && cameraId" :timeline="cuiTimelineRef" :camera-id="cameraId" :horizontal="horizontalTimeline" />

            <CuiTimelineLock v-if="trimMode === 'keep'" :horizontal="horizontalTimeline" :loading="rangeLocking" @confirm="onRangeLock" />

            <Button
              v-if="trimMode === 'delete'"
              v-tooltip.left="{ value: $t('recordings.delete.selection') }"
              rounded
              severity="danger"
              :loading="rangeDeleting"
              class="shadow-md pointer-events-auto"
              :class="horizontalTimeline ? 'cui-button-small' : 'w-[42px] h-[42px]'"
              @click="confirmRangeDelete"
            >
              <template #icon>
                <i-mdi:delete-outline width="100%" height="100%" />
              </template>
            </Button>

            <template v-if="horizontalTimeline && timelineSegment === 'timeline'">
              <Button
                v-tooltip.left="{ value: $t('common.action.zoom_in') }"
                rounded
                severity="secondary"
                :disabled="(cuiTimelineRef?.zoomLevel ?? 0) >= 8"
                class="shadow-md pointer-events-auto"
                :class="horizontalTimeline ? 'cui-button-small' : 'w-[42px] h-[42px]'"
                @click="cuiTimelineRef?.zoomIn()"
              >
                <template #icon>
                  <i-tabler:zoom-in width="100%" height="100%" />
                </template>
              </Button>
              <Button
                v-tooltip.left="{ value: $t('common.action.zoom_out') }"
                rounded
                severity="secondary"
                :disabled="(cuiTimelineRef?.zoomLevel ?? 0) <= 0"
                class="shadow-md pointer-events-auto"
                :class="horizontalTimeline ? 'cui-button-small' : 'w-[42px] h-[42px]'"
                @click="cuiTimelineRef?.zoomOut()"
              >
                <template #icon>
                  <i-tabler:zoom-out width="100%" height="100%" />
                </template>
              </Button>
            </template>
          </div>
        </template>

        <template #find="{ layout }">
          <CuiFindObjectView :layout @open="openFindMatch" @show-all="openSimilarSearch" />
        </template>
      </CuiTimeline>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { CuiTimeline, playheadUs, useEventStore, useNvrPlayback, useRecordingExport, useRecordingLocks } from '@camera.ui/nvr';

import { AssistantQuery } from '@/api/routes/assistant.js';
import { CamerasQuery } from '@/api/routes/cameras.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { cameraAspectRatio, extractErrorMessage } from '@/common/utils.js';
import { FindObjectKey } from '@/components/CuiFindObjectView/types.js';
import { GridSearchKey } from '@/components/CuiGridSearch/types.js';
import { boxOverlapsRegions } from '@/components/CuiGridSearch/utils.js';
import { useLockLabels } from '@/components/CuiTimelineLock/useLockLabels.js';

import type CuiCameraPipCard from '@/components/CuiCameraPipCard/CuiCameraPipCard.vue';
import type { DeleteRangeProps } from '@/components/CuiDialog/templates/DeleteRange/types.js';
import type { FindPick } from '@/components/CuiFindObjectView/types.js';
import type { SimilarResultOpen } from '@/components/CuiSimilarResults/types.js';
import type { EventDescription, RecordedEvent, RecordingLock, TrimVariant } from '@camera.ui/nvr';
import type { BoundingBox, StreamingRole } from '@camera.ui/sdk';

const CuiCameraRecordings = asyncComponent(() => import('@/components/CuiCameraRecordings/CuiCameraRecordings.vue'));
const CuiCameraTable = asyncComponent(() => import('@/components/CuiCameraTable/CuiCameraTable.vue'));
const CuiCameraShares = asyncComponent(() => import('@/components/CuiCameraShares/CuiCameraShares.vue'));
const CuiBottomSheet = asyncComponent(() => import('@/components/CuiBottomSheet/CuiBottomSheet.vue'));
const DeleteRangeDialog = asyncComponent(() => import('@/components/CuiDialog/templates/DeleteRange/DeleteRange.vue'));

const assistantQuery = new AssistantQuery();
const camerasQuery = new CamerasQuery();
const eventStore = useEventStore();

const log = useLogger();
const toast = useCuiToast();
const dialog = useCuiDialog();
const i18n = useI18n();
const route = useRoute();
const router = useRouter();
const assistantActions = useAssistantActions();
const { openEventTrace } = useEventTraceDialog();
const { openSimilarSearch, openOnCamera, cameraSearch, forgetCameraSearch } = useSimilarSearchRoute();
const { xmdBreakpoint, smBreakpoint, phoneBreakpoint, shortBreakpoint } = useSharedCuiBreakpoint();
const { topbarOffset, edgeToEdge, cameraFold } = useSharedCuiStates();
const { isLocked: isAppLocked } = useAppLock();
const { statusOverVideo } = storeToRefs(useThemeStore());
const { isAvailable: nvrAvailable } = useRecordingExport();
const { data: assistantStatus } = assistantQuery.getAssistantStatusQuery();

const routerStore = useRouterStore();

const cameraName = computed(() => route.params.cameraname as string);

const { data: camera } = camerasQuery.getCameraQuery(cameraName);

const CAMERA_SHARE_DEFAULT = 0.5;
const CAMERA_SHARE_MIN = 0.2;
const TABS_MIN_HEIGHT = 160;
const SIDE_TIMELINE_WIDTH = 400;
const SIDE_TIMELINE_MIN_WIDTH = 280;
const SIDE_TIMELINE_GAP = 8;
const CAMERA_CARD_CHROME = { x: 2, y: 62 };
const TALK_WAIT_MS = 30_000;

const cameraCardRef = useTemplateRef<InstanceType<typeof CuiCameraPipCard>>('cameraCardRef');
const cuiTimelineRef = useTemplateRef<InstanceType<typeof CuiTimeline>>('cuiTimelineRef');
const cameraColumnRef = useTemplateRef('cameraColumnRef');
const cameraPaneRef = useTemplateRef('cameraPaneRef');
const cameraShare = useLocalStorage('cui-camera-view-split', CAMERA_SHARE_DEFAULT);
const isContentReady = ref(!routerStore.isTransitioning);
const wasTimelineActive = ref(false);
const showMobileSheet = ref(false);
const gridSearchActive = ref(false);
const gridSearchRegions = ref<import('@/components/CuiGridSearch/types').GridRegion[]>([]);
const qualityRole = ref<StreamingRole>();
const consumedStartTs = ref<number>();
const rangeDeleting = ref(false);
const rangeLocking = ref(false);
const trimMode = ref<TrimVariant>();
const chosenTab = ref('0');

let reopenTimeline = false;
let splitFrom: { y: number; height: number } | undefined;
let routeSearch = cameraSearch();

useTimelineEntryMenu(cuiTimelineRef);

const cameraId = computed(() => camera.value?._id);

const recordingLocks = useRecordingLocks(
  cameraId,
  computed(() => can('recordings:read', cameraId.value)),
);
const { openRecordingLocks } = useRecordingLocksDialog(recordingLocks, jumpToLock);
const { lockRangeLabel } = useLockLabels();

const cameraTab = computed({
  get: () => (chosenTab.value === '0' && !can('events:read', cameraId.value) ? '1' : chosenTab.value),
  set: (tab) => (chosenTab.value = tab),
});
const cameraCardIsFullscreen = computed(() => Boolean(cameraCardRef.value?.isFullscreen));
const tabletop = computed(() => (cameraFold.value?.posture === 'tabletop' ? cameraFold.value : undefined));
const book = computed(() => (cameraFold.value?.posture === 'book' ? cameraFold.value : undefined));
const phoneLayout = computed(() => smBreakpoint.value || Boolean(cameraFold.value));
const cardTimeline = computed(() => xmdBreakpoint.value && !shortBreakpoint.value && !cameraFold.value);
const sideTimeline = computed(() => !phoneLayout.value && !cardTimeline.value);
const recordingsInSheet = computed(() => phoneLayout.value || shortBreakpoint.value);
const paneFillsColumn = computed(() => !phoneLayout.value && recordingsInSheet.value);
const timelineControlsInset = computed(() => {
  if (cameraFold.value) return 'max(var(--safe-area-inset-bottom), 2rem)';
  if (sideTimeline.value && edgeToEdge.value) return 'max(var(--safe-area-inset-bottom), calc(var(--cui-rail-bottom) - var(--cui-bottom-gap) - 0.5rem))';
  return undefined;
});
const assistantReady = computed(() => can('assistant:write') && assistantStatus.value?.state === 'ready');
const horizontalTimeline = computed(() => cardTimeline.value || cameraCardIsFullscreen.value);

const find = useFindObject({
  shown: () => !horizontalTimeline.value || Boolean(cameraCardRef.value?.timelineState),
  searchable: () => Boolean(camera.value?.assignments?.object),
});
const { segment: timelineSegment, views: timelineViews, keys: findKeys, count: findCount } = find;

const currentDescription = computed<EventDescription | undefined>(() => cuiTimelineRef.value?.currentEventDescription);

const currentTraceEvent = computed<RecordedEvent | undefined>(() => {
  const id = cuiTimelineRef.value?.currentEvent?.id;
  return id ? eventStore.getEvent(id) : undefined;
});

const cameraColumn = useElementSize(cameraColumnRef, undefined, { box: 'border-box' });
const cameraPane = useElementSize(cameraPaneRef);

const { leaveCamera } = useBackNavigation();
const { style: swipeBackStyle } = useSwipeDismiss(cameraPaneRef, {
  enabled: () => cameraCardRef.value?.swipeBackEnabled ?? false,
  onDismiss: leaveCamera,
});

const cameraAspect = computed(() => cameraAspectRatio(camera.value));

const sideTimelineWidth = computed(() => {
  if (!shortBreakpoint.value || !cameraPane.height.value) return SIDE_TIMELINE_WIDTH;
  const cardWidth = (cameraPane.height.value - CAMERA_CARD_CHROME.y) * cameraAspect.value + CAMERA_CARD_CHROME.x;
  const rest = cameraColumn.width.value - cardWidth - SIDE_TIMELINE_GAP;
  return Math.round(Math.min(SIDE_TIMELINE_WIDTH, Math.max(SIDE_TIMELINE_MIN_WIDTH, rest)));
});

const playbackSourceRole = computed(() => camera.value?.interfaceSettings?.playbackSource ?? 'auto');

const nvrController = useNvrPlayback(
  computed(() => cameraId.value ?? ''),
  { sourceRole: playbackSourceRole },
);

const startTs = computed(() => {
  const raw = route.query.startTs;
  const val = Number(raw);
  return raw && !isNaN(val) ? val : undefined;
});

const pipCameraQuery = computed(() => (typeof route.query.pip === 'string' && route.query.pip ? route.query.pip : undefined));

provide(GridSearchKey, { active: gridSearchActive, regions: gridSearchRegions });
provide(FindObjectKey, find);

function openPipCamera(name: string): void {
  const query: Record<string, string> = { pip: cameraName.value };
  if (nvrController.mode.value !== 'idle') query.startTs = String(Math.floor(playheadUs(nvrController) / 1000));
  router.push({ path: `/cameras/${encodeURIComponent(name)}`, query, state: { pipFullscreen: cameraCardIsFullscreen.value } });
}

function openTraceAtPlayhead(): void {
  const event = currentTraceEvent.value;
  if (!event || !camera.value) return;
  const atMs = cuiTimelineRef.value?.currentTimeMs;
  openEventTrace(event, camera.value, atMs ? Math.floor(atMs) : undefined);
}

function zoneBoxMatcher(box: BoundingBox): boolean {
  return boxOverlapsRegions(box, gridSearchRegions.value);
}

function toggleZoneFilter(): void {
  gridSearchActive.value = !gridSearchActive.value;
  if (!gridSearchActive.value) gridSearchRegions.value = [];
}

if (!isContentReady.value) {
  const stop = watch(
    () => routerStore.isTransitioning,
    (active) => {
      if (!active) {
        isContentReady.value = true;
        stop();
      }
    },
  );

  setTimeout(() => {
    if (!isContentReady.value) {
      isContentReady.value = true;
      stop();
    }
  }, 1000);
}

function onTimelineScroll(scrolling: boolean) {
  try {
    cameraCardRef.value?.timelineScroll(scrolling);
  } catch {}
}

function onSplitStart(e: PointerEvent): void {
  const pane = cameraPaneRef.value;
  if (!pane) return;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  splitFrom = { y: e.clientY, height: pane.offsetHeight };
}

function onSplitMove(e: PointerEvent): void {
  const column = cameraColumnRef.value?.clientHeight;
  if (!splitFrom || !column) return;
  const share = (splitFrom.height + e.clientY - splitFrom.y) / column;
  cameraShare.value = Math.min(Math.max(share, CAMERA_SHARE_MIN), 1 - TABS_MIN_HEIGHT / column);
}

function onSplitEnd(): void {
  splitFrom = undefined;
}

function openCardTimeline(): void {
  if (cameraCardRef.value?.timelineState === false) cameraCardRef.value.toggleTimeline();
}

function onScrollToEvent(timestamp: number) {
  cuiTimelineRef.value?.scrollToEvent(timestamp);
}

function openFindMatch({ event, camera: matchCamera, timestamp }: SimilarResultOpen, pick: FindPick): void {
  if (event.cameraId === cameraId.value) {
    find.releaseAll(false);
    onScrollToEvent(timestamp);
    return;
  }
  if (matchCamera) openOnCamera(matchCamera.name, timestamp, pick.request);
}

function confirmRangeDelete() {
  const tl = cuiTimelineRef.value;
  if (!tl?.trimStartMs || !tl?.trimEndMs || !cameraId.value) return;

  const { trimStartMs, trimEndMs } = tl;
  const locked = recordingLocks.locks.value.filter((lock) => lock.startMs < trimEndMs && lock.endMs > trimStartMs);
  if (locked.length) {
    dialog.openComponentDialog<DeleteRangeProps>(DeleteRangeDialog, {
      data: {
        title: i18n.t('common.message.confirm'),
        confirmText: i18n.t('common.action.remove'),
        confirmButtonProps: { severity: 'danger' },
        contentProps: { lockedRanges: locked.map((lock) => lockRangeLabel(lock.startMs, lock.endMs)) },
      },
      onConfirm: (includeLocked: boolean) => onRangeDelete(includeLocked),
    });
    return;
  }

  dialog.openTextDialog({
    data: {
      title: i18n.t('common.message.confirm'),
      contentText: i18n.t('recordings.delete.range_confirm'),
      confirmText: i18n.t('common.action.remove'),
      confirmButtonProps: {
        severity: 'danger',
      },
    },
    onConfirm: () => onRangeDelete(),
  });
}

async function onRangeDelete(includeLocked = false) {
  const tl = cuiTimelineRef.value;
  if (!tl?.trimStartMs || !tl?.trimEndMs || !cameraId.value) return;

  if (!nvrAvailable.value) return;

  rangeDeleting.value = true;
  try {
    const result = await eventStore.deleteRange(cameraId.value, tl.trimStartMs, tl.trimEndMs, includeLocked);
    if (result.endMs > result.startMs) {
      toast.add({ severity: 'success', detail: i18n.t('recordings.delete.range_deleted'), life: 4000 });
      trimMode.value = undefined;
    } else if (tl.trimEndMs > Date.now() - 3 * 60_000) {
      toast.add({ severity: 'info', detail: i18n.t('recordings.delete.range_too_recent'), life: 5000 });
    } else {
      toast.add({ severity: 'info', detail: i18n.t('recordings.delete.range_empty'), life: 4000 });
    }
  } catch (error) {
    log.error('Range delete failed:', error);
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 5000 });
  } finally {
    rangeDeleting.value = false;
  }
}

async function onRangeLock(durationMs: number) {
  const tl = cuiTimelineRef.value;
  if (!tl?.trimStartMs || !tl?.trimEndMs) return;

  rangeLocking.value = true;
  try {
    await recordingLocks.lock(Math.floor(tl.trimStartMs), Math.ceil(tl.trimEndMs), durationMs);
    toast.add({ severity: 'success', detail: i18n.t('recordings.lock.range_locked'), life: 4000 });
    trimMode.value = undefined;
  } catch (error) {
    log.error('Range lock failed:', error);
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 5000 });
  } finally {
    rangeLocking.value = false;
  }
}

function jumpToLock(lock: RecordingLock) {
  timelineSegment.value = 'timeline';
  nvrController.play(lock.startMs * 1000);
  cuiTimelineRef.value?.scrollToTime(lock.startMs);
}

async function startTalk(name: string): Promise<void> {
  const ready = () => !isAppLocked.value && cameraCardRef.value?.micButtonDisabled === false;
  // a microphone that opens long after the tap would surprise whoever holds the phone
  const inTime = await until(ready).toBe(true, { timeout: TALK_WAIT_MS });
  if (inTime && cameraName.value === name) cameraCardRef.value?.toggleMicrophone(true, true);
}

function toggleTrimMode(mode: TrimVariant): void {
  trimMode.value = trimMode.value === mode ? undefined : mode;
}

watch(
  () => cameraCardRef.value?.timelineState,
  (open) => {
    if (open === false) trimMode.value = undefined;
  },
);

watch(
  startTs,
  (ts) => {
    if (ts) {
      nvrController.mode.value = 'play';
    }
  },
  { immediate: true, flush: 'sync' },
);

watch(
  [cameraId, startTs],
  ([id, ts]) => {
    if (!id || !ts) return;
    if (consumedStartTs.value === ts) return;
    if (camera.value?.name !== cameraName.value) return;
    consumedStartTs.value = ts;
    nvrController.play(ts * 1000);
    // a later deep link on the same page must move the timeline too, only the first mount centres on it by itself
    cuiTimelineRef.value?.scrollToTime(ts);
    router.replace({ query: { ...route.query, startTs: undefined } });
  },
  { immediate: true },
);

watch(
  () => route.query.talk,
  (talk) => {
    if (!talk) return;
    router.replace({ query: { ...route.query, talk: undefined } });
    if (nvrController.isActive.value) nvrController.stop();
    startTalk(cameraName.value);
  },
  { immediate: true },
);

watch(cameraName, () => {
  routeSearch = cameraSearch();
  find.endSearch();
});

watch(
  () => (camera.value?.name === cameraName.value ? camera.value : undefined),
  (loaded) => {
    if (!loaded || !routeSearch) return;
    find.add(loaded, routeSearch);
    routeSearch = undefined;
  },
  { immediate: true },
);

watch(
  () => find.picks.value.length,
  (count) => {
    if (!count && !routeSearch) forgetCameraSearch();
  },
);

watch([timelineSegment, cameraCardRef], ([segment]) => {
  if (segment === 'find' && horizontalTimeline.value) openCardTimeline();
});

watch(
  cameraName,
  (_, oldName) => {
    if (oldName && cardTimeline.value && wasTimelineActive.value) {
      nextTick(() => {
        nextTick(() => {
          try {
            openCardTimeline();
          } catch {}
        });
      });
    }
  },
  { flush: 'pre' },
);

watch(
  () => cameraCardRef.value?.timelineState,
  (state) => {
    if (state !== undefined) {
      wasTimelineActive.value = state;
    }
  },
);

watch(cameraFold, async (now, before) => {
  if (Boolean(now) === Boolean(before)) return;
  if (now) {
    reopenTimeline = Boolean(cameraCardRef.value?.timelineState) && !cameraCardIsFullscreen.value;
    if (reopenTimeline) cameraCardRef.value?.toggleTimeline();
    return;
  }
  await nextTick();
  if (reopenTimeline && cardTimeline.value) openCardTimeline();
});

watchEffect((onCleanup) => {
  statusOverVideo.value = Boolean(tabletop.value);
  onCleanup(() => (statusOverVideo.value = false));
});

watch(cameraCardRef, (card) => {
  if (!card || !window.history.state?.pipFullscreen) return;
  // a reload must not bring the fullscreen back
  window.history.replaceState({ ...window.history.state, pipFullscreen: false }, '');
  if (!card.isFullscreen) card.toggleFs();
});

watch(cameraCardIsFullscreen, (fullscreen) => {
  if (fullscreen && trimMode.value !== 'export') trimMode.value = undefined;
});

onBeforeRouteUpdate((to, from) => {
  if (to.params.cameraname !== from.params.cameraname && nvrController.isActive.value) {
    nvrController.stop();
  }
});

onMounted(() => {
  camerasQuery.ensureCamerasList({ page: 1, pageSize: -1 }).catch(() => undefined);

  assistantActions.register({
    name: 'timeline.seek',
    description: 'Jump the recording of the open camera to a time. Args: { time: ISO 8601 with offset }.',
    run: (args) => {
      const time = Date.parse(String(args.time ?? ''));
      if (Number.isNaN(time)) throw new Error('time is not a valid ISO 8601 timestamp');
      nvrController.play(time * 1000);
      cuiTimelineRef.value?.scrollToTime(time);
      return `timeline at ${new Date(time).toLocaleString()}`;
    },
  });
  assistantActions.register({
    name: 'timeline.zoom',
    description: 'Zoom the timeline of the open camera. Args: { direction: "in" | "out" }.',
    run: (args) => {
      if (args.direction === 'in') cuiTimelineRef.value?.zoomIn();
      else cuiTimelineRef.value?.zoomOut();
      return `timeline zoomed ${args.direction === 'in' ? 'in' : 'out'}`;
    },
  });
});
</script>

<style scoped>
.cui-camera-fold :deep(.pip-main-position .p-card-content) {
  height: 100%;
}

.cui-camera-fold :deep(.pip-main-position #video-container) {
  flex: 1 1 0;
  min-height: 0;
}

.camera-tab-panels :deep(.p-tabpanel) {
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: none;
}

.camera-tab-panels :deep(.p-tabpanel::-webkit-scrollbar) {
  display: none;
}

.mobile-sheet-panels :deep(.p-tabpanel) {
  height: 100%;
  scrollbar-width: none;
}

.mobile-sheet-panels :deep(.p-tabpanel::-webkit-scrollbar) {
  display: none;
}
</style>
