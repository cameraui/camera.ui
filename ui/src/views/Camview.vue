<template>
  <div class="h-full w-full dark-mode relative">
    <CuiTopNavbar v-if="navbarShown" :left-offset="navbarOffset" animate>
      <template #left>
        <CuiTopNavbarItem
          v-if="!newView && views?.result.length"
          type="dropdown"
          :label="currentView?.name ?? $t('views.camview.title')"
          :menu-open="menuRef?.isOpen"
          :disabled="isLoading || editView"
          @click="(e) => menuRef?.toggleMenu(e)"
        />

        <CuiTopNavbarItem v-else-if="newView && viewForm.name" :label="viewForm.name" :disabled="isLoading" />
      </template>

      <template v-if="!editMode && currentView" #right>
        <CuiTopNavbarItem
          v-tooltip.bottom="{ value: $t('views.camview.card_fit') }"
          :active="cardFit !== 'aspect'"
          :menu-open="cardFitMenuRef?.isOpen"
          @click="(e) => cardFitMenuRef?.toggleMenu(e)"
        >
          <template #icon>
            <i-mdi:arrow-expand-all width="100%" height="100%" />
          </template>
        </CuiTopNavbarItem>

        <CuiTopNavbarItem v-if="timelineViews.includes('find')" v-tooltip.bottom="{ value: $t('views.camview.find_object') }" :active="findArmed" @click="toggleFindMode">
          <template #icon>
            <i-tabler:zoom-scan width="100%" height="100%" />
          </template>
        </CuiTopNavbarItem>

        <CuiTopNavbarItem
          v-tooltip.bottom="{ value: controlsCollapsed ? $t('views.camview.controls_show') : $t('views.camview.controls_hide') }"
          :active="!controlsCollapsed"
          @click="controlsCollapsed = !controlsCollapsed"
        >
          <template #icon>
            <ControlsShowIcon v-if="controlsCollapsed" width="100%" height="100%" />
            <ControlsHideIcon v-else width="100%" height="100%" />
          </template>
        </CuiTopNavbarItem>

        <CuiTopNavbarItem
          v-tooltip.bottom="{ value: timelineState ? $t('components.form.tooltip.hide_timeline') : $t('components.form.tooltip.show_timeline') }"
          :active="timelineState"
          @click="timelineState = !timelineState"
        >
          <template #icon>
            <i-mingcute:timeline-line v-if="!timelineState" width="100%" height="100%" />
            <i-mingcute:timeline-fill v-else width="100%" height="100%" />
          </template>
        </CuiTopNavbarItem>
      </template>
    </CuiTopNavbar>

    <div
      class="w-full h-full flex relative"
      :class="{ 'flex-row': sideTimeline, 'flex-col': !sideTimeline }"
      :style="{
        paddingTop: `${navbarShown ? TOPNAVBAR_HEIGHT : 0}px`,
      }"
    >
      <div
        class="flex relative z-1 camview-content-transition"
        :class="{
          'h-full items-center justify-center': sideTimeline || !views?.result.length,
          'w-full items-start justify-start': !sideTimeline && views?.result.length,
        }"
        :style="contentContainerStyle"
      >
        <div v-if="viewPending" class="flex flex-col w-full h-full items-center justify-center">
          <ProgressSpinner v-if="true" class="w-[30px] h-[30px] m-0" stroke-width="5" />
        </div>

        <div v-else-if="!currentView && !newView" class="flex flex-col w-full h-full">
          <CuiEmptyState :title="$t('views.camview.no_views_configured')" :hint="$t('views.camview.no_views_configured_hint')">
            <template #icon>
              <i-mingcute:grid-fill />
            </template>
          </CuiEmptyState>
        </div>

        <div v-else-if="currentView || newView" class="w-full h-full" :class="{ 'p-2 pb-0': !smBreakpoint }">
          <CuiCameraViewDnD
            ref="viewDndRef"
            v-model:panel="panelOpen"
            :key="uiSettings.camview.viewid + (newView ? '-new' : '-view')"
            :cameras="cameras?.result || []"
            :edit-mode="newView || editView"
            :editable="Boolean(currentView)"
            :can-fill="canFillCameras"
            :selecting="selectionMode"
            :selected-ids="selectedIds"
            :view-size="newView ? viewForm.viewSize : viewSize"
            :cards
            :camera-card-props
            :camera-card-models
            :fullscreen-inset-bottom="fullscreenTimelineShown ? timelineHeight : undefined"
            :scroll-end="railScrollEnd"
            :hold-groups="playbackActive"
            @drop="dropCamera"
            @update="updateCard"
            @select="(camera: DBCamera) => toggleSelection(camera._id)"
            @remove="removeCamera"
            @fill="fillCameras"
            @clear="clearCameras"
            @change-view-size="openDialog('editView')"
            @expand="expandCamera"
            @fullscreen="onCameraFullscreen"
            @layout="applyLayout"
            @add="addCamera"
            @add-place="(frame?: GsLayoutItem) => addPlace(undefined, frame)"
            @remove-place="removePlace"
            @remove-empty="removeEmptyPlaces"
            @edit="editView = true"
          >
            <template #fullscreen-actions>
              <Button
                severity="secondary"
                rounded
                class="cui-fs-button"
                :aria-label="timelineState ? $t('components.form.tooltip.hide_timeline') : $t('components.form.tooltip.show_timeline')"
                @click="timelineState = !timelineState"
              >
                <template #icon>
                  <i-mingcute:timeline-line v-if="!timelineState" class="w-5 h-5" />
                  <i-mingcute:timeline-fill v-else class="w-5 h-5" />
                </template>
              </Button>

              <Button
                severity="secondary"
                rounded
                class="cui-fs-button"
                :aria-label="controlsCollapsed ? $t('views.camview.controls_show') : $t('views.camview.controls_hide')"
                @click="controlsCollapsed = !controlsCollapsed"
              >
                <template #icon>
                  <i-tabler:layout-bottombar-expand v-if="controlsCollapsed" class="w-5 h-5" />
                  <i-tabler:layout-bottombar-collapse v-else class="w-5 h-5" />
                </template>
              </Button>
            </template>

            <template #fullscreen>
              <CuiCamviewControls
                v-model:collapsed="controlsCollapsed"
                v-bind="controlsProps"
                class="fixed inset-x-0 z-[2147483647] px-2 dark-mode"
                :style="{
                  bottom: fullscreenTimelineShown ? `calc(var(--safe-area-inset-bottom) + ${timelineHeight})` : 'calc(var(--safe-area-inset-bottom) + 0.5rem)',
                  transition: 'bottom 0.25s ease-out',
                }"
                @mic="toggleIntercom"
              />
            </template>
          </CuiCameraViewDnD>
        </div>
      </div>

      <Teleport :to="topmostFullscreen" :disabled="!isFullscreen">
        <Transition
          :name="verticalTimeline ? 'slide-left' : 'slide-up'"
          @before-enter="timelineSpaceOccupied = true"
          @after-enter="timelineAnimating = false"
          @before-leave="timelineSpaceOccupied = false"
        >
          <CuiTimeline
            v-if="timelineState && !fullscreenCameraId"
            ref="cuiTimelineRef"
            v-model:segment="timelineSegment"
            :views="timelineViews"
            :find-count="findCount"
            :camera-ids="timelineCameraIds"
            :event-camera-ids="viewCameraIds"
            :camera-names="cameraNameMap"
            :initial-timestamp="timelineInitialTimestamp"
            :only-events="findKeys"
            @event-select="onTimelineEventSelect"
            :loading="timelineAnimating"
            :type="verticalTimeline ? 'vertical' : 'horizontal'"
            dark-mode
            :md-breakpoint="phoneBreakpoint"
            class="shrink-0 transition-[left] duration-200"
            :class="{
              'h-full pt-2 pr-2 pb-[var(--cui-bottom-gap)]': verticalTimeline,
              'h-[200px] pt-2 px-2 pb-2 pb-safe-offset fixed right-safe-offset-0 z-10': !verticalTimeline,
              'p-0! pt-2! border-color': smBreakpoint,
            }"
            :card-class="{
              '!shadow-xl': true,
              '!rounded-none border-l-0! border-r-0!': smBreakpoint,
            }"
            :style="timelineStyle"
            :locale-settings="timelineLocaleSettings"
            :trim-mode="exportMode"
            trim-variant="export"
            :export-available="Boolean(exportCameraId)"
            :locks="recordingLocks.locks.value"
            @lock-select="openRecordingLocks"
            @toggle-export-mode="exportMode = !exportMode"
          >
            <template #bottom-right>
              <div v-if="exportMode && exportCameraId" class="flex gap-2 items-center" :class="verticalTimeline ? 'flex-col-reverse' : 'flex-row-reverse'">
                <CuiTimelineExport :timeline="cuiTimelineRef" :camera-id="exportCameraId" :horizontal="!verticalTimeline" />
              </div>
            </template>

            <template #find="{ layout }">
              <CuiFindObjectView :layout @open="openFindMatch" @show-all="openSimilarSearch" />
            </template>
          </CuiTimeline>
        </Transition>
      </Teleport>
    </div>

    <CuiCamviewControls
      v-if="!editMode && currentView && !isFullscreen"
      v-model:collapsed="controlsCollapsed"
      v-bind="controlsProps"
      class="absolute left-0 z-11 px-2 dark-mode"
      :style="{
        bottom: controlsBottom,
        right: `${sideWidth}px`,
        transition: 'bottom 0.25s ease-out, right 0.25s ease-out',
      }"
      @mic="toggleIntercom"
    />

    <CuiMenu ref="menuRef" :items />

    <CuiMenu ref="cardFitMenuRef" :items="cardFitItems" />

    <CuiFloatingButtonGroup
      v-if="editMode || !isFullscreen"
      :offset="editLayout ? undefined : fabOffset"
      :scroll-y="editLayout ? undefined : viewDndRef?.scrollY"
      :force-visible="editLayout"
      :hidden="controlsCoverFabs"
      :style="editLayout ? undefined : fabLift"
    >
      <CuiFabMenu
        v-if="placedCameras.length && (!editMode || selectingFromView)"
        v-model:open="selectionMode"
        :count="selectedIds.size"
        :label="$t('views.camview.select')"
        :close-label="$t('components.form.tooltip.cancel_selection')"
        @select-all="!allSelected && toggleSelectAll()"
        @delete="removeSelected"
      >
        <template v-if="selectedIds.size">
          <CuiFloatingButton
            :tooltip-props="{ value: $t('components.form.label.activity_mode') }"
            :button-props="{ severity: 'secondary' }"
            :icon="ActivityModeIcon"
            :icon-props="{ width: '100%', height: '100%' }"
            @click="(event: MouseEvent) => openBulkMenu('activity', event)"
          />
          <CuiFloatingButton
            :tooltip-props="{ value: $t('views.camview.picture') }"
            :button-props="{ severity: 'secondary' }"
            :icon="SnapshotIcon"
            :icon-props="{ width: '100%', height: '100%' }"
            @click="(event: MouseEvent) => openBulkMenu('picture', event)"
          />
          <CuiFloatingButton
            :tooltip-props="{ value: $t('views.camview.remove_selected') }"
            :button-props="{ severity: 'danger' }"
            :icon="TrashIcon"
            :icon-props="{ width: '100%', height: '100%' }"
            @click="removeSelected"
          />
        </template>
        <CuiFloatingButton
          :tooltip-props="{ value: allSelected ? $t('components.form.tooltip.deselect_all') : $t('components.form.tooltip.select_all') }"
          :button-props="{ severity: allSelected ? 'primary' : 'secondary' }"
          :icon="SelectAllIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="toggleSelectAll"
        />
      </CuiFabMenu>
      <CuiEditBar
        :open="editLayout && !selectionMode"
        discardable
        :done-disabled="cards.every((c) => c.lastDroppedCamera === undefined)"
        @done="changeOrAddView"
        @discard="cancelEdit"
      >
        <CuiFloatingButton
          v-if="placedCameras.length"
          :tooltip-props="{ value: $t('views.camview.rearrange_auto') }"
          :button-props="{ severity: 'secondary' }"
          :icon="ArrangeIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="viewDndRef?.compactGrid()"
        />
        <CuiFloatingButton
          tonal
          class="camview-panel-toggle"
          :tooltip-props="{ value: $t('views.camview.cameras') }"
          :button-props="{ severity: 'secondary', 'aria-expanded': panelOpen }"
          :icon="PlusIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="panelOpen = !panelOpen"
        />
      </CuiEditBar>
      <CuiFloatingButton
        v-if="currentView"
        :tooltip-props="{ value: $t('views.camview.edit_view') }"
        :button-props="{ severity: 'secondary', disabled: editMode }"
        :icon="PencilIcon"
        :icon-props="{ width: '100%', height: '100%' }"
        @click="editView = true"
      />
      <CuiFloatingButton
        v-else-if="!viewPending"
        :tooltip-props="{ value: $t('views.camview.new_view') }"
        :button-props="{ class: 'text-white' }"
        :icon="NewViewIcon"
        :icon-props="{ width: '30px', height: '30px' }"
        @click="openDialog('newView')"
      />
    </CuiFloatingButtonGroup>

    <CuiMenu ref="bulkMenuRef" :items="bulkMenuItems" :sheet="!lgBreakpoint" />

    <CuiMenu ref="controlMenuRef" :items="controlMenuItems" :sheet="!isFullscreen" :popover="{ appendTo: topmostFullscreen ?? 'body' }" />
  </div>
</template>

<script setup lang="ts">
import { useTopmostFullscreenElement } from '@camera.ui/browser';
import { CuiTimeline, useMultiNvrPlayback, useRecordingLocks } from '@camera.ui/nvr';
import StreamingModeMseIcon from '~icons/cbi/iosfacetime';
import ActivityModeIcon from '~icons/fluent/pulse-24-filled';
import SelectAllIcon from '~icons/fluent/select-all-on-20-filled';
import SpeakerOnIcon from '~icons/heroicons/speaker-wave-16-solid';
import SpeakerOffIcon from '~icons/heroicons/speaker-x-mark-16-solid';
import StreamingModeAutoIcon from '~icons/material-symbols/motion-photos-auto-outline-rounded';
import ArrangeIcon from '~icons/mdi/auto-fix';
import SnapshotIcon from '~icons/mdi/camera-timer';
import TrashIcon from '~icons/mdi/delete-outline';
import DetectionsOnIcon from '~icons/mdi/motion-sensor';
import DetectionsOffIcon from '~icons/mdi/motion-sensor-off';
import PencilIcon from '~icons/mdi/pencil-outline';
import PlusIcon from '~icons/mdi/plus';
import FullscreenOffIcon from '~icons/mingcute/fullscreen-exit-fill';
import FullscreenOnIcon from '~icons/mingcute/fullscreen-fill';
import SourceRoleHighIcon from '~icons/mynaui/letter-h-square-solid';
import SourceRoleLowIcon from '~icons/mynaui/letter-l-square-solid';
import SourceRoleMidIcon from '~icons/mynaui/letter-m-square-solid';
import StreamingModeWebrtcIcon from '~icons/simple-icons/webrtc';
import ControlsHideIcon from '~icons/tabler/layout-bottombar-collapse';
import ControlsShowIcon from '~icons/tabler/layout-bottombar-expand';
import NewViewIcon from '~icons/typcn/plus';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { UsersQuery } from '@/api/routes/users.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { deepToRaw } from '@/common/utils.js';
import CuiCameraViewDnD from '@/components/CuiCameraViewDnD/CuiCameraViewDnD.vue';
import { framesOf, freeFrame, isTemplate, placeCards, smallestFrame, templateCards, tileCameras, tileOf, viewCards } from '@/components/CuiCameraViewDnD/tiles.js';
import { GRID_SCALE, MAX_VIEW_TILES, VIEW_GRID_INFO } from '@/components/CuiCameraViewDnD/types.js';
import { ACTIVITY_MODE_ITEMS, useTileOptions } from '@/components/CuiCameraViewDnD/useTileOptions.js';
import { FindObjectKey } from '@/components/CuiFindObjectView/types.js';
import { TOPNAVBAR_HEIGHT } from '@/components/CuiTopNavbar/types.js';

import type { CuiCameraCardModels, CuiCameraCardProps } from '@/components/CuiCameraCard/types.js';
import type { StoredTiles } from '@/components/CuiCameraViewDnD/tiles.js';
import type { CardState, GsLayoutItem, TilePatch } from '@/components/CuiCameraViewDnD/types.js';
import type { CuiCamviewControlItem, CuiCamviewControlsProps } from '@/components/CuiCamviewControls/types.js';
import type { CamviewFormProps } from '@/components/CuiDialog/templates/CamviewForm/types.js';
import type { FindPick } from '@/components/CuiFindObjectView/types.js';
import type CuiMenu from '@/components/CuiMenu/CuiMenu.vue';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { SimilarResultOpen } from '@/components/CuiSimilarResults/types.js';
import type { VideoStreamingMode } from '@camera.ui/browser';
import type { RecordingLock, TimelineSegment } from '@camera.ui/nvr';
import type { CameraActivityMode, StreamingRole } from '@camera.ui/sdk';
import type { CamviewTileFrame, DBCamera, DBCamviewCardFit, DBCamviewLayout, DBCamviewLayoutCamera, DBCamviewViewSize } from '@shared/types';
import type { HTMLAttributes } from 'vue';

const CamviewFormDialog = asyncComponent(() => import('@/components/CuiDialog/templates/CamviewForm/CamviewForm.vue'));

interface PlayerControls {
  muted: boolean;
  sourceRole: StreamingRole;
  streamingMode: VideoStreamingMode;
}

const usersQuery = new UsersQuery();
const camerasQuery = new CamerasQuery();

const SOURCE_ROLE_ITEMS = [
  { role: 'high-resolution', key: 'high', icon: SourceRoleHighIcon },
  { role: 'mid-resolution', key: 'mid', icon: SourceRoleMidIcon },
  { role: 'low-resolution', key: 'low', icon: SourceRoleLowIcon },
] as const;
const STREAMING_MODE_ITEMS = [
  { mode: 'auto', icon: StreamingModeAutoIcon },
  { mode: 'webrtc', icon: StreamingModeWebrtcIcon },
  { mode: 'mse', icon: StreamingModeMseIcon },
] as const;

const props = withDefaults(
  defineProps<{
    navbarWidth?: number;
    navbarLeft?: number;
  }>(),
  {
    navbarWidth: 0,
    navbarLeft: 0,
  },
);

const { t } = useI18n();
const timelineLocaleSettings = useTimelineLocale();
const dialog = useCuiDialog();
const { activityItems, pictureItems } = useTileOptions();
const { bottombarHeight, verticalBars } = useSharedCuiStates();
const { smBreakpoint, lgBreakpoint, phoneBreakpoint, shortBreakpoint } = useSharedCuiBreakpoint();
const topmostFullscreen = useTopmostFullscreenElement();
const { openOnCamera, openSimilarSearch } = useSimilarSearchRoute();

const authStore = useAuthStore();
const { user } = storeToRefs(authStore);

const uiStore = useUiStore();
const { uiSettings } = storeToRefs(uiStore);

const { data: cameras, isLoading: camerasLoading } = camerasQuery.getCamerasQuery({ page: 1, pageSize: -1 });
const { data: views, isLoading: viewsLoading } = usersQuery.getViewsQuery(user.value?.username ?? '', { page: 1, pageSize: -1 });
const { mutate: deleteView, isPending: removeViewPending } = usersQuery.removeViewQuery();
const { mutateAsync: addView, isPending: addViewPending } = usersQuery.createViewQuery();
const { mutateAsync: patchView, isPending: patchViewPending } = usersQuery.patchViewQuery();
const { mutateAsync: patchViewSilent } = usersQuery.patchViewQuerySilent();

const { navbarWidth, navbarLeft } = toRefs(props);
const menuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('menuRef');
const bulkMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('bulkMenuRef');
const cardFitMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('cardFitMenuRef');
const controlMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('controlMenuRef');
const viewDndRef = useTemplateRef<InstanceType<typeof CuiCameraViewDnD>>('viewDndRef');
const cuiTimelineRef = useTemplateRef<InstanceType<typeof CuiTimeline>>('cuiTimelineRef');
const viewForm = ref<DBCamviewLayout>({} as DBCamviewLayout);
const editView = ref(false);
const selectingFromView = ref(false);
const newView = ref(false);
const panelOpen = ref(false);
const timelineState = ref(false);
const timelineSpaceOccupied = ref(false);
const timelineAnimating = ref(false);
const micPending = ref(false);
const controlsCollapsed = ref(true);
const exportMode = ref(false);
const gridPlayers = reactive<PlayerControls>({ muted: true, sourceRole: 'low-resolution', streamingMode: 'auto' });
const expandedPlayer = ref<PlayerControls>();
const cards = ref<CardState[]>([]);
const cardFitOverride = ref<DBCamviewCardFit>();
const activityModeOverride = ref<CameraActivityMode | null>();
const expandedCameraId = ref<string | null>(null);
const fullscreenCameraId = ref<string | null>(null);
const cameraCardModels = reactive<CuiCameraCardModels>({
  sourceRole: gridPlayers.sourceRole,
  streamingMode: gridPlayers.streamingMode,
});

useTimelineEntryMenu(cuiTimelineRef);

let beforeFind: { shown: boolean; segment: TimelineSegment } | undefined;
let pristineEdit: string | undefined;

const timelineClearance = 'calc(192px + var(--cui-bottom-gap))';
const editBarClearance = 'calc(var(--cui-fab-bottom) - var(--cui-bottom-bar) + 3.75rem)';
const timelineHeight = '200px';

const unplacedCameras = computed(() => {
  const placed = new Set(cards.value.flatMap((card) => tileCameras(card.lastDroppedCamera, card.group)).map((camera) => camera._id));
  return (cameras.value?.result ?? []).filter((camera) => !placed.has(camera._id));
});
const canFillCameras = computed(() => unplacedCameras.value.length > 0 && cards.value.some((card) => !card.lastDroppedCamera && !card.removed));
const placedCameras = computed(() => cards.value.flatMap((card) => (card.lastDroppedCamera ? [card.lastDroppedCamera] : [])));
const places = computed(() => cards.value.filter((card) => !card.removed));
const { selectionMode, selectedIds, allSelected, exitSelectionMode, toggleSelectAll, toggleSelection } = useCardSelection(placedCameras, (camera) => camera._id);
const selectedCards = computed(() => cards.value.filter((card) => card.lastDroppedCamera && selectedIds.value.has(card.lastDroppedCamera._id)));

const isLoading = computed(() => camerasLoading.value || viewsLoading.value || removeViewPending.value || addViewPending.value || patchViewPending.value);
const viewPending = computed(
  () => (camerasLoading.value && !cameras.value) || (viewsLoading.value && !views.value) || removeViewPending.value || addViewPending.value || patchViewPending.value,
);

const navbarOffset = computed(() => navbarWidth.value + navbarLeft.value);

const cardFit = computed<DBCamviewCardFit>(() => cardFitOverride.value ?? currentView.value?.cardFit ?? 'aspect');

const cardFitItems = computed<MenuItem[]>(() =>
  (['aspect', 'contain', 'fill', 'cover'] as const).map((fit) => ({
    label: t(`views.camview.card_fit_${fit}`),
    description: t(`views.camview.card_fit_${fit}_info`),
    active: cardFit.value === fit,
    onClick: () => setCardFit(fit),
  })),
);

const cameraCardProps = computed<Partial<CuiCameraCardProps>>(() => ({
  doubleClickZoom: false,
  flatCard: true,
  cardFit: cardFit.value,
  cameraNameOverlay: true,
  control: true,
  controlFsButton: !isFullscreen.value,
  toolbar: false,
  expandableCard: viewSize.value > 1 && !smBreakpoint.value,
  detectionIndicatorOverlay: detectionsEnabled.value,
  detectionIconsOverlay: detectionsEnabled.value,
  boundingBoxOverlay: false,
  cardClickAction: smBreakpoint.value ? 'redirect' : 'expand',
  viewTransition: true,
  fullscreenShortcuts: true,
  fullscreenTimeline: true,
  embeddedTimeline: true,
  cardProps: {
    pt: {
      root: {
        style: 'background: #000',
      },
    },
  },
}));

const gridEndGap = computed(() => {
  if (editLayout.value) return editBarClearance;
  return bottombarHeight.value > 0 ? '4px' : 'var(--cui-bottom-gap)';
});

// a timeline below the grid leaves a short window no height for the cameras
const sideTimeline = computed(() => lgBreakpoint.value || (shortBreakpoint.value && !smBreakpoint.value));
const sideTimelineWidth = computed(() => (lgBreakpoint.value ? 400 : 300));

// without a bar below, the grid scrolls to the screen edge and ends on the pill's line
const railScrollEnd = computed(() => (verticalBars.value && (sideTimeline.value || !timelineSpaceOccupied.value) ? gridEndGap.value : undefined));

const controlsBottom = computed(() => {
  if (sideTimeline.value) return 'var(--cui-bottom-gap)';
  if (timelineSpaceOccupied.value) return timelineClearance;
  return bottombarHeight.value > 0 ? '0.5rem' : 'var(--cui-bottom-gap)';
});

const sideWidth = computed(() => (sideTimeline.value && timelineSpaceOccupied.value ? sideTimelineWidth.value : 0));

const fabOffset = computed(() => (sideWidth.value ? `calc(${sideWidth.value}px + 1.25rem + var(--safe-area-inset-right))` : undefined));

const controlsCoverFabs = computed(() => smBreakpoint.value && !verticalBars.value && !controlsCollapsed.value && !!currentView.value && !editMode.value);

const fabLift = computed<HTMLAttributes['style']>(() => {
  const lifts: string[] = [];
  if (!sideTimeline.value && timelineSpaceOccupied.value) lifts.push(timelineClearance);
  return lifts.length ? { bottom: `calc(var(--cui-fab-bottom) + ${lifts.join(' + ')})` } : undefined;
});

const contentContainerStyle = computed<HTMLAttributes['style']>(() => {
  if (!views.value?.result.length) {
    return {
      width: '100%',
      height: '100%',
      overflowY: 'scroll',
    };
  } else if (sideTimeline.value) {
    return {
      width: sideWidth.value ? `calc(100% - ${sideWidth.value}px)` : '100%',
      height: '100%',
      paddingBottom: railScrollEnd.value ? undefined : gridEndGap.value,
      overflowY: 'scroll',
    };
  } else {
    return {
      height: '100%',
      paddingBottom: timelineSpaceOccupied.value ? timelineClearance : railScrollEnd.value ? undefined : gridEndGap.value,
      overflowY: 'scroll',
    };
  }
});

const editMode = computed(() => editView.value || newView.value);
const editLayout = computed(() => editMode.value && !selectingFromView.value);
const navbarShown = computed(() => Boolean(views.value?.result.length) || newView.value);

const find = useFindObject({
  shown: () => timelineState.value && !fullscreenCameraId.value && !editMode.value,
  pickable: () => !editMode.value,
  holdToPick: false,
  searchable: () => (cameras.value?.result ?? []).some((camera) => viewCameraIds.value.includes(camera._id) && Boolean(camera.assignments?.object)),
});
const { segment: timelineSegment, views: timelineViews, armed: findArmed, keys: findKeys, count: findCount } = find;

const isFullscreen = computed(() => Boolean(viewDndRef.value?.isFullscreen));
const fullscreenTimelineShown = computed(() => isFullscreen.value && timelineState.value && !fullscreenCameraId.value);
const verticalTimeline = computed(() => sideTimeline.value && !isFullscreen.value);

const timelineStyle = computed<HTMLAttributes['style']>(() => {
  if (verticalTimeline.value) return { width: `${sideTimelineWidth.value}px` };
  if (isFullscreen.value) return { left: 'var(--safe-area-inset-left)', bottom: 'var(--safe-area-inset-bottom)' };
  return { left: `calc(${navbarOffset.value}px + var(--safe-area-inset-left))`, bottom: 'calc(var(--cui-bottom-bar) + var(--cui-bottom-gap) - 0.5rem)' };
});

const detectionsEnabled = computed(() => uiSettings.value.camview.detections !== false);

const activityMode = computed(() => (activityModeOverride.value === undefined ? currentView.value?.activityMode : activityModeOverride.value) ?? undefined);

const playerControls = computed(() => expandedPlayer.value ?? gridPlayers);
const currentSourceRole = computed(() => SOURCE_ROLE_ITEMS.find((item) => item.role === playerControls.value.sourceRole) ?? SOURCE_ROLE_ITEMS[0]);
const currentStreamingMode = computed(() => STREAMING_MODE_ITEMS.find((item) => item.mode === playerControls.value.streamingMode) ?? STREAMING_MODE_ITEMS[2]);
const currentActivityMode = computed(() => ACTIVITY_MODE_ITEMS.find((item) => item.mode === activityMode.value) ?? ACTIVITY_MODE_ITEMS[0]);

const controlsStart = computed<CuiCamviewControlItem[]>(() => {
  const { muted } = playerControls.value;
  const resolution = currentSourceRole.value;
  const streaming = currentStreamingMode.value;
  return [
    {
      id: 'resolution',
      label: `${t('components.form.tooltip.resolution')}: ${t(`components.form.tooltip.source_role_${resolution.key}`)}`,
      icon: resolution.icon,
      onClick: (event) => openControlMenu('resolution', event),
    },
    {
      id: 'streaming',
      label: `${t('components.form.tooltip.mode')}: ${t(`components.form.tooltip.streaming_mode_${streaming.mode}`)}`,
      icon: streaming.icon,
      onClick: (event) => openControlMenu('streaming', event),
    },
    {
      id: 'mute',
      label: muted ? t('components.form.tooltip.unmute') : t('components.form.tooltip.mute'),
      icon: muted ? SpeakerOffIcon : SpeakerOnIcon,
      onClick: togglePlayerMute,
    },
  ];
});

const controlsEnd = computed<CuiCamviewControlItem[]>(() => [
  {
    id: 'detections',
    label: `${t('components.form.tooltip.detections')}: ${detectionsEnabled.value ? t('components.form.tooltip.detections_on') : t('components.form.tooltip.detections_off')}`,
    icon: detectionsEnabled.value ? DetectionsOnIcon : DetectionsOffIcon,
    onClick: () => (uiSettings.value.camview.detections = !detectionsEnabled.value),
  },
  {
    id: 'activity',
    label: `${t('components.form.label.activity_mode')}: ${t(`components.form.tooltip.activity_mode_${currentActivityMode.value.key}`)}`,
    icon: currentActivityMode.value.icon,
    onClick: (event) => openControlMenu('activity', event),
  },
  {
    id: 'fullscreen',
    label: isFullscreen.value ? t('components.form.tooltip.fullscreen_off') : t('components.form.tooltip.fullscreen_on'),
    icon: isFullscreen.value ? FullscreenOffIcon : FullscreenOnIcon,
    onClick: toggleFullscreen,
  },
]);

const controlMenu = ref<'resolution' | 'streaming' | 'activity'>('resolution');
const bulkMenu = ref<'activity' | 'picture'>('activity');

const bulkMenuItems = computed<MenuItem[]>(() =>
  bulkMenu.value === 'activity'
    ? activityItems(sharedValue('activityMode'), (mode) => updateSelected({ activityMode: mode }))
    : pictureItems(sharedValue('snapshotInterval'), (seconds) => updateSelected({ snapshotInterval: seconds })),
);

const controlMenuItems = computed<MenuItem[]>(() => {
  if (controlMenu.value === 'resolution') {
    const group = t('components.form.tooltip.resolution');
    return SOURCE_ROLE_ITEMS.map((item) => ({
      group,
      label: t(`components.form.tooltip.source_role_${item.key}`),
      icon: item.icon,
      active: item === currentSourceRole.value,
      onClick: () => togglePlayerSourceRole(item.role),
    }));
  }
  if (controlMenu.value === 'streaming') {
    const group = t('components.form.tooltip.mode');
    return STREAMING_MODE_ITEMS.map((item) => ({
      group,
      label: t(`components.form.tooltip.streaming_mode_${item.mode}`),
      icon: item.icon,
      active: item === currentStreamingMode.value,
      onClick: () => togglePlayerStreamingMode(item.mode),
    }));
  }
  const group = t('components.form.label.activity_mode');
  return ACTIVITY_MODE_ITEMS.map((item) => ({
    group,
    label: t(`components.form.tooltip.activity_mode_${item.key}`),
    description: t(`components.form.hint.activity_mode_${item.key}`),
    icon: item.icon,
    active: item === currentActivityMode.value,
    onClick: () => setActivityMode(item.mode),
  }));
});

const controlsProps = computed<CuiCamviewControlsProps>(() => ({
  start: controlsStart.value,
  end: controlsEnd.value,
  micActive: viewDndRef.value?.micActive ?? false,
  micAvailable: viewDndRef.value?.micAvailable ?? false,
  micLoading: micPending.value,
  disabled: isLoading.value,
}));

const currentView = computed(() => {
  const view = views.value?.result.find((v) => v._id === uiSettings.value.camview.viewid) || views.value?.result[0];

  if (view) {
    viewForm.value = view;
    uiSettings.value.camview.viewid = view._id;
  } else {
    viewForm.value = {} as DBCamviewLayout;
  }

  return view;
});

const viewCameraIds = computed(() => currentView.value?.cameras?.flatMap((c) => [c.cameraId, ...(c.group ?? [])]) ?? []);

const timelineCameraIds = computed(() => {
  const id = expandedCameraId.value;
  return id && viewCameraIds.value.includes(id) ? [id] : viewCameraIds.value;
});

const isAdmin = computed(() => hasPermission(undefined, 'admin'));

const exportCameraId = computed(() => (timelineCameraIds.value.length === 1 ? timelineCameraIds.value[0] : undefined));

// a group plays back only the camera it shows
const playbackCameraIds = computed(() => {
  const id = fullscreenCameraId.value ?? expandedCameraId.value;
  return id && viewCameraIds.value.includes(id) ? [id] : (viewDndRef.value?.shownCameraIds ?? viewCameraIds.value);
});

const cameraNameMap = computed(() => {
  const map: Record<string, string> = {};
  for (const cam of cameras.value?.result ?? []) map[cam._id] = cam.name;
  return map;
});

const playbackRole = computed(() => (playerControls.value.sourceRole === 'high-resolution' ? 'auto' : (playerControls.value.sourceRole ?? 'low-resolution')));
const { master } = useMultiNvrPlayback(viewCameraIds, { sourceRole: playbackRole, scrubRole: 'low', activeIds: playbackCameraIds });
const recordingLocks = useRecordingLocks(exportCameraId, isAdmin);
const { openRecordingLocks } = useRecordingLocksDialog(recordingLocks, jumpToLock);
const playbackActive = computed(() => master.mode.value !== 'idle');

const timelineInitialTimestamp = computed(() =>
  master.mode.value !== 'idle' && master.currentTimestamp.value > 0 ? Math.floor(master.currentTimestamp.value / 1000) : undefined,
);

const viewSize = computed<DBCamviewViewSize>(() => {
  if (editMode.value && viewForm.value.viewSize > 0) {
    return viewForm.value.viewSize;
  } else if (currentView.value) {
    return currentView.value.viewSize;
  } else {
    return 1;
  }
});

const items = computed<MenuItem[]>(() => [
  ...(views.value?.result ?? []).map((view) => ({
    label: view.name,
    active: view._id === currentView.value?._id,
    onClick: () => selectView(view),
  })),
  { key: 'new', label: t('views.camview.new_view'), icon: markRaw(PlusIcon), position: 'footer', onClick: () => openDialog('newView') },
  ...(currentView.value
    ? [{ key: 'delete', label: t('views.camview.delete_view'), icon: markRaw(TrashIcon), position: 'footer' as const, onClick: () => openDialog('removeView') }]
    : []),
]);

provide(FindObjectKey, find);

function openDialog(type: 'newView' | 'editView' | 'removeView') {
  switch (type) {
    case 'newView':
    case 'editView': {
      const isEdit = type === 'editView';
      const title = isEdit ? t('components.dialog.title.edit_view') : t('components.dialog.title.new_view');

      if (isEdit) editView.value = true;

      dialog.openComponentDialog<CamviewFormProps>(CamviewFormDialog, {
        data: {
          title,
          loading: isLoading,
          confirmText: t('components.form.button.next'),
          contentProps: {
            form: isEdit ? viewForm.value : undefined,
            views: views.value?.result || [],
          },
        },
        onConfirm: (data: DBCamviewLayout | undefined) => {
          if (data) {
            viewForm.value = data;
          }
          if (!isEdit) newView.value = true;
        },
        onCancel: () => {
          newView.value = false;
        },
      });
      break;
    }
    case 'removeView':
      dialog.openTextDialog({
        data: {
          title: t('components.dialog.title.confirm'),
          confirmText: t('components.form.button.remove'),
          contentText: t('components.dialog.message.confirm_remove_layout'),
          confirmButtonProps: {
            severity: 'danger',
          },
        },
        onConfirm: removeView,
      });
      break;
  }
}

function toggleFindMode(): void {
  if (findArmed.value) {
    const before = beforeFind;
    find.endSearch();
    timelineSegment.value = before?.segment ?? 'timeline';
    if (before && !before.shown) timelineState.value = false;
    return;
  }
  if (timelineSegment.value !== 'find') {
    timelineSegment.value = 'find';
    return;
  }
  beforeFind = { shown: false, segment: 'timeline' };
  timelineState.value = true;
}

function cancelEdit(): void {
  if (editView.value) editView.value = false;
  else newView.value = false;
}

function selectView(view: DBCamviewLayout): void {
  uiSettings.value.camview.viewid = view._id;
}

function removeView() {
  if (!currentView.value || !user.value) {
    return;
  }

  deleteView(
    { username: user.value.username, viewid: currentView.value._id },
    {
      onSuccess: (data) => {
        if (data.length) {
          uiSettings.value.camview.viewid = data[0]._id;
        } else {
          uiSettings.value.camview.viewid = undefined;
        }
      },
    },
  );
}

async function changeOrAddView(): Promise<void> {
  if (!user.value || Object.keys(viewForm.value).length === 0) {
    return;
  }

  if (editView.value && editSnapshot() === pristineEdit) {
    editView.value = false;
    return;
  }

  const addedCameras = layoutCameras();
  if (!addedCameras.length) {
    return;
  }

  const viewData = deepToRaw(viewForm.value);
  viewData.cameras = addedCameras;

  const view = viewData._id
    ? await patchView({ username: user.value.username, viewid: viewData._id, viewData })
    : await addView({ username: user.value.username, viewData });
  saveTiles(view._id);
  saveView(view);
}

function layoutCameras(): DBCamviewLayoutCamera[] {
  return cards.value
    .filter((card) => card.lastDroppedCamera)
    .map((card): DBCamviewLayoutCamera => ({
      cameraId: card.lastDroppedCamera!._id,
      index: card.index,
      colSpan: card.colSpan,
      rowSpan: card.rowSpan,
      activityMode: card.activityMode,
      snapshotInterval: card.snapshotInterval,
      group: card.group?.map((camera) => camera._id),
      rotate: card.rotate,
      follow: card.follow,
    }))
    .sort((a, b) => a.index - b.index);
}

function editSnapshot(): string {
  return JSON.stringify({ view: deepToRaw(viewForm.value), cameras: layoutCameras(), frames: framesOf(cards.value) });
}

function storedTiles(viewId: string | undefined): StoredTiles {
  if (!viewId) return {};
  const key = layoutKey(viewId);
  return { frames: uiSettings.value.camview.tiles?.[key], overrides: uiSettings.value.camview.layouts?.[key] };
}

function saveTiles(viewId: string): void {
  const camview = uiSettings.value.camview;
  const key = layoutKey(viewId);
  if (camview.layouts) delete camview.layouts[key];
  camview.tiles ??= {};
  if (isTemplate(cards.value, viewSize.value, smBreakpoint.value)) delete camview.tiles[key];
  else camview.tiles[key] = framesOf(cards.value);
}

function loadCards(): void {
  const view = newView.value ? undefined : currentView.value;
  cards.value = viewCards(viewSize.value, view, cameras.value?.result ?? [], storedTiles(view?._id), smBreakpoint.value);
}

function applyLayout(frames: CamviewTileFrame[]): void {
  for (const { index, x, y, w, h } of frames) {
    const card = cards.value[index];
    if (card) Object.assign(card, { x, y, colSpan: w, rowSpan: h });
  }
}

function addCamera(camera: DBCamera, frame?: GsLayoutItem): void {
  const empty = frame ? undefined : cards.value.find((card) => !card.lastDroppedCamera && !card.removed);
  if (empty) empty.lastDroppedCamera = camera;
  else addPlace(camera, frame);
}

function addPlace(camera?: DBCamera, frame?: GsLayoutItem): void {
  if (places.value.length >= MAX_VIEW_TILES) return;
  const at = frame ?? nextFrame(places.value);
  cards.value.push({ accept: 'camera', index: cards.value.length, lastDroppedCamera: camera, x: at.x, y: at.y, colSpan: at.w, rowSpan: at.h });
}

function nextFrame(shown: CardState[]): GsLayoutItem {
  const taken = framesOf(shown);
  if (smBreakpoint.value) return { x: 0, y: Math.max(-1, ...taken.map((frame) => frame.y)) + 1, w: 1, h: 1 };
  const size = smallestFrame(taken) ?? { w: GRID_SCALE, h: GRID_SCALE };
  return freeFrame(taken, size, VIEW_GRID_INFO[viewSize.value]?.cols ?? GRID_SCALE);
}

function removePlace(index: number): void {
  const card = cards.value[index];
  if (card && !card.lastDroppedCamera) card.removed = true;
}

function removeEmptyPlaces(): void {
  for (const card of cards.value) {
    if (!card.lastDroppedCamera) card.removed = true;
  }
}

function dropCamera(index: number, camera: DBCamera): void {
  Object.assign(cards.value[index], tileOf({ lastDroppedCamera: camera }));
}

function removeCamera(camera: DBCamera): void {
  for (const card of cards.value) {
    if (card.lastDroppedCamera?.name === camera.name) emptyCard(card);
  }
}

function emptyCard(card: CardState): void {
  Object.assign(card, tileOf({}));
}

function fillCameras(): void {
  const missing = unplacedCameras.value.slice();
  for (const card of cards.value) {
    if (!card.lastDroppedCamera && !card.removed) card.lastDroppedCamera = missing.shift();
  }
}

function clearCameras(): void {
  exitSelectionMode();
  for (const card of cards.value) emptyCard(card);
}

function updateCard(index: number, patch: TilePatch): void {
  const card = cards.value[index];
  if (card) Object.assign(card, patch);
}

function removeSelected(): void {
  if (!selectedIds.value.size) return;
  for (const card of selectedCards.value) emptyCard(card);
  exitSelectionMode();
}

function updateSelected(patch: TilePatch): void {
  for (const card of selectedCards.value) Object.assign(card, patch);
  if (selectingFromView.value) exitSelectionMode();
}

function sharedValue<K extends keyof TilePatch>(key: K): TilePatch[K] | null {
  const values = new Set(selectedCards.value.map((card) => card[key]));
  return values.size === 1 ? [...values][0] : null;
}

function openBulkMenu(menu: typeof bulkMenu.value, event: Event): void {
  bulkMenu.value = menu;
  bulkMenuRef.value?.toggleMenu(event);
}

function layoutKey(viewId: string): string {
  return `${smBreakpoint.value ? 'mobile' : 'desktop'}:${viewId}`;
}

function expandCamera(camera: DBCamera, expanded: boolean): void {
  expandedCameraId.value = expanded ? camera._id : null;
  // the expanded card mounts muted and with the card models, not with the grid's current state
  expandedPlayer.value = expanded
    ? { muted: true, sourceRole: cameraCardModels.sourceRole ?? 'low-resolution', streamingMode: cameraCardModels.streamingMode ?? 'auto' }
    : undefined;
}

function onCameraFullscreen(camera: DBCamera, active: boolean): void {
  if (active) fullscreenCameraId.value = camera._id;
  else if (fullscreenCameraId.value === camera._id) fullscreenCameraId.value = null;
}

function onTimelineEventSelect(payload: { timestamp: number; cameraId?: string }): void {
  const id = payload.cameraId;
  if (!id || !viewCameraIds.value.includes(id)) return;
  const current = expandedCameraId.value;
  if (!current) viewDndRef.value?.showCamera(id);
  else if (id !== current) viewDndRef.value?.expandCameraById(id);
}

function jumpToLock(lock: RecordingLock): void {
  timelineSegment.value = 'timeline';
  master.play(lock.startMs * 1000);
  cuiTimelineRef.value?.scrollToTime(lock.startMs);
}

async function openFindMatch({ event, camera, timestamp }: SimilarResultOpen, pick: FindPick): Promise<void> {
  if (!viewCameraIds.value.includes(event.cameraId)) {
    if (camera) openOnCamera(camera.name, timestamp, pick.request);
    return;
  }
  find.releaseAll(false);
  await nextTick();
  cuiTimelineRef.value?.scrollToEvent(timestamp, event.cameraId);
}

function saveView(view: DBCamviewLayout): void {
  uiSettings.value.camview.viewid = view._id;
  newView.value = false;
  editView.value = false;
}

async function setActivityMode(mode: CameraActivityMode | undefined): Promise<void> {
  const view = currentView.value;
  const username = user.value?.username;
  if (!view || !username || activityMode.value === mode) return;

  activityModeOverride.value = mode ?? null;

  try {
    await patchViewSilent({ username, viewid: view._id, viewData: { activityMode: mode ?? null } });
  } catch {
    activityModeOverride.value = undefined;
  }
}

async function setCardFit(fit: DBCamviewCardFit): Promise<void> {
  const view = currentView.value;
  const username = user.value?.username;
  if (!view || !username || cardFit.value === fit) return;

  cardFitOverride.value = fit;

  try {
    await patchViewSilent({ username, viewid: view._id, viewData: { cardFit: fit } });
  } catch {
    cardFitOverride.value = undefined;
  }
}

function toggleFullscreen() {
  viewDndRef.value?.toggleFullscreen();
}

function togglePlayerMute() {
  const controls = playerControls.value;
  controls.muted = !controls.muted;
  viewDndRef.value?.toggleShownPlayerMute(controls.muted);
}

function openControlMenu(menu: typeof controlMenu.value, event: Event): void {
  controlMenu.value = menu;
  controlMenuRef.value?.toggleMenu(event);
}

async function togglePlayerSourceRole(state?: StreamingRole) {
  const controls = playerControls.value;
  let role = controls.sourceRole;
  role = state ? state : role === 'low-resolution' ? 'mid-resolution' : role === 'mid-resolution' ? 'high-resolution' : 'low-resolution';
  await viewDndRef.value?.toggleShownPlayerSourceRole(role);
  controls.sourceRole = role;
}

async function togglePlayerStreamingMode(state?: VideoStreamingMode) {
  const controls = playerControls.value;
  let currentMode = controls.streamingMode;

  if (currentMode === 'auto') {
    currentMode = 'webrtc';
  }

  const mode = state ? state : currentMode === 'mse' ? 'webrtc' : 'mse';
  await viewDndRef.value?.toggleShownPlayerStreamingMode(mode);
  controls.streamingMode = mode;
}

async function toggleIntercom(): Promise<void> {
  micPending.value = true;
  await viewDndRef.value?.toggleShownPlayerMicrophone(!viewDndRef.value.micActive);
  micPending.value = false;
}

watch(timelineState, (active) => {
  if (active) timelineAnimating.value = true;
});

watch(activityMode, (mode) => (cameraCardModels.activityMode = mode), { immediate: true });

// the selection belongs to one camera in a mounted timeline
watch([exportCameraId, timelineState, fullscreenCameraId], () => {
  exportMode.value = false;
});

watch([editMode, () => currentView.value?._id], () => find.releaseAll(true));

watch(
  () => timelineState.value && timelineSegment.value === 'find',
  (open) => {
    if (!open) find.releaseAll(true);
  },
);

watch(editMode, (editing) => {
  if (editing) return;
  exitSelectionMode();
  panelOpen.value = false;
});

watch(
  timelineSegment,
  (segment, previous) => {
    if (segment !== 'find') return;
    beforeFind = { shown: timelineState.value, segment: previous };
    timelineState.value = true;
  },
  { flush: 'sync' },
);

watch(
  () => currentView.value?._id,
  () => {
    cardFitOverride.value = undefined;
    activityModeOverride.value = undefined;
  },
);

// edits stay a draft until saved, nothing reloads the tiles while the editor is open
watch(
  [currentView, cameras, () => storedTiles(currentView.value?._id)],
  () => {
    if (!editMode.value) loadCards();
  },
  { deep: true, immediate: true },
);

watch(editMode, (editing) => {
  if (!editing) loadCards();
});

watch(editView, (editing) => {
  pristineEdit = editing ? editSnapshot() : undefined;
});

watch(selectionMode, async (selecting) => {
  if (selecting) {
    if (editMode.value) return;
    selectingFromView.value = true;
    editView.value = true;
    return;
  }
  if (!selectingFromView.value) return;
  try {
    await changeOrAddView();
  } finally {
    selectingFromView.value = false;
  }
});

watch(newView, (creating) => {
  if (creating) loadCards();
});

watch(viewSize, (size, before) => {
  if (editMode.value && size !== before) cards.value = templateCards(cards.value, size, smBreakpoint.value);
});

watch(smBreakpoint, (mobile) => {
  if (!editMode.value) loadCards();
  else placeCards(cards.value, viewSize.value, storedTiles(currentView.value?._id), mobile);
});
</script>

<style scoped>
.camview-content-transition {
  transition:
    width 0.3s ease-out,
    height 0.3s ease-out,
    padding-bottom 0.3s ease-out;
}

.slide-left-enter-active,
.slide-left-leave-active {
  position: absolute;
  right: 0;
  top: 55px;
  bottom: 0;
  transition:
    transform 0.3s ease-out,
    opacity 0.3s ease-out;
}

.slide-left-enter-from,
.slide-left-leave-to {
  transform: translateX(100%);
  opacity: 0;
}

.slide-up-enter-active,
.slide-up-leave-active {
  transition:
    transform 0.3s ease-out,
    opacity 0.3s ease-out;
}

.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(100%);
  opacity: 0;
}

.p-divider-vertical:before {
  border-inline-start: 1px solid #2d2d2d;
}
</style>
