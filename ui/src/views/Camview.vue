<template>
  <div class="h-full w-full relative" :class="{ 'dark-mode': !(editMode && fixedLayout) }">
    <CuiTopNavbar :left-offset="navbarOffset" animate>
      <template #left>
        <CuiTopNavbarItem
          v-if="!newView && currentView"
          type="dropdown"
          :label="currentView.name"
          :menu-open="menuRef?.isOpen"
          :disabled="isLoading || editView || Boolean(rearrangeDraft)"
          @click="(e) => menuRef?.toggleMenu(e)"
        />

        <CuiTopNavbarItem v-else-if="newView && viewForm.name" :label="viewForm.name" :disabled="isLoading" />
      </template>

      <template #right>
        <CuiTopNavbarItem
          v-if="!editMode && currentView"
          v-tooltip.bottom="{ value: rearrangeMode ? $t('views.camview.rearrange_done') : $t('views.camview.rearrange') }"
          :aria-label="rearrangeMode ? $t('views.camview.rearrange_done') : $t('views.camview.rearrange')"
          :active="rearrangeMode"
          :disabled="isLoading || (fixedLayout && Boolean(expandedCameraId))"
          @click="toggleRearrange"
        >
          <template #icon>
            <i-mdi:cursor-move v-if="!rearrangeMode" width="100%" height="100%" />
            <i-mdi:check v-else width="100%" height="100%" />
          </template>
        </CuiTopNavbarItem>

        <CuiTopNavbarItem
          v-if="!editMode && currentView && rearrangeMode && !fixedLayout && !smBreakpoint"
          v-tooltip.bottom="{ value: $t('views.camview.rearrange_fit_aspect') }"
          @click="viewDndRef?.fitAspectRatios()"
        >
          <template #icon>
            <i-mingcute:grid-2-fill width="100%" height="100%" />
          </template>
        </CuiTopNavbarItem>

        <CuiTopNavbarItem
          v-if="!editMode && currentView && rearrangeMode && !fixedLayout && !smBreakpoint"
          v-tooltip.bottom="{ value: $t('views.camview.rearrange_auto') }"
          @click="viewDndRef?.compactGrid()"
        >
          <template #icon>
            <i-mdi:auto-fix width="100%" height="100%" />
          </template>
        </CuiTopNavbarItem>

        <CuiTopNavbarItem
          v-if="!editMode && currentView"
          v-tooltip.bottom="{ value: $t('views.camview.card_fit') }"
          :active="cardFit !== 'aspect'"
          :menu-open="cardFitMenuRef?.isOpen"
          @click="(e) => cardFitMenuRef?.toggleMenu(e)"
        >
          <template #icon>
            <i-mdi:arrow-expand-all width="100%" height="100%" />
          </template>
        </CuiTopNavbarItem>

        <CuiTopNavbarItem
          v-if="!editMode && currentView"
          v-tooltip.bottom="{ value: timelineState ? $t('components.form.tooltip.hide_timeline') : $t('components.form.tooltip.show_timeline') }"
          :active="timelineState"
          @click="timelineState = !timelineState"
        >
          <template #icon>
            <i-mingcute:timeline-line v-if="!timelineState" width="100%" height="100%" />
            <i-mingcute:timeline-fill v-else width="100%" height="100%" />
          </template>
        </CuiTopNavbarItem>

        <Divider v-if="!editMode && currentView" layout="vertical" />

        <CuiTopNavbarItem
          v-if="!editMode && currentView"
          :disabled="rearrangeMode"
          v-tooltip.bottom="{ value: $t('components.form.tooltip.delete') }"
          @click="openDialog('removeView')"
        >
          <template #icon>
            <i-mdi:delete width="100%" height="100%" />
          </template>
        </CuiTopNavbarItem>

        <CuiTopNavbarItem
          v-if="!editView && !newView && currentView"
          :disabled="rearrangeMode"
          v-tooltip.bottom="{ value: $t('components.form.tooltip.edit') }"
          :aria-label="$t('components.form.tooltip.edit')"
          @click="startEdit"
        >
          <template #icon>
            <i-mdi:pencil width="100%" height="100%" />
          </template>
        </CuiTopNavbarItem>

        <CuiTopNavbarItem
          v-if="!editView && !newView"
          :disabled="rearrangeMode"
          v-tooltip.bottom="{ value: $t('components.form.tooltip.new') }"
          :aria-label="$t('components.form.tooltip.new')"
          @click="newViewMenuRef?.toggleMenu"
        >
          <template #icon>
            <i-mdi:plus
              class="transform transition-transform duration-300"
              :class="{
                'rotate-45': newViewMenuRef?.isOpen,
              }"
              width="100%"
              height="100%"
            />
          </template>
        </CuiTopNavbarItem>

        <CuiTopNavbarItem v-if="editView || newView" :label="$t('components.form.button.cancel')" @click="editView ? (editView = false) : (newView = false)" />

        <CuiTopNavbarItem
          v-if="editView || newView"
          :label="$t('components.form.button.save')"
          :disabled="isLoading"
          primary
          @click="changeOrAddView"
        />
      </template>
    </CuiTopNavbar>

    <div
      class="w-full h-full flex relative"
      :class="{ 'flex-row': sideTimeline, 'flex-col': !sideTimeline }"
      :style="{
        paddingTop: `${TOPNAVBAR_HEIGHT}px`,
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
            :key="uiSettings.camview.viewid + (newView ? '-new' : editView ? '-edit' : '-view')"
            :cameras="cameras?.result || []"
            :edit-mode="newView || editView"
            :rearrange-mode="rearrangeMode"
            :view-size
            :grid="layout?.grid"
            :title="layout?.name"
            :cards
            :camera-card-props
            :camera-card-models
            :fullscreen-inset-bottom="fullscreenTimelineShown ? timelineHeight : undefined"
            @drop="dropCamera"
            @remove="removeCamera"
            @change-view-size="openDialog('editView')"
            @expand="expandCamera"
            @fullscreen="onCameraFullscreen"
            @rearrange="rearrangeCamera"
            @swap-slots="swapSlots"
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
                :aria-label="fullscreenControlsCollapsed ? $t('views.camview.controls_show') : $t('views.camview.controls_hide')"
                @click="fullscreenControlsCollapsed = !fullscreenControlsCollapsed"
              >
                <template #icon>
                  <i-tabler:layout-bottombar-expand v-if="fullscreenControlsCollapsed" class="w-5 h-5" />
                  <i-tabler:layout-bottombar-collapse v-else class="w-5 h-5" />
                </template>
              </Button>
            </template>

            <template #fullscreen>
              <CuiCamviewControls
                v-model:collapsed="fullscreenControlsCollapsed"
                v-bind="controlsProps"
                :fab="false"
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
        right: sideTimeline ? `${sideWidth}px` : '0',
        transition: 'bottom 0.25s ease-out, right 0.25s ease-out',
      }"
      @mic="toggleIntercom"
    />

    <CuiMenu ref="menuRef" :items />

    <CuiMenu ref="cardFitMenuRef" :items="cardFitItems" />

    <CuiMenu ref="newViewMenuRef" :items="addViewItems" />
  </div>
</template>

<script setup lang="ts">
import { useTopmostFullscreenElement } from '@camera.ui/browser';
import { CuiTimeline, useMultiNvrPlayback } from '@camera.ui/nvr';
import StreamingModeMseIcon from '~icons/cbi/iosfacetime';
import ActivityModeActivityIcon from '~icons/fluent/pulse-24-filled';
import SpeakerOnIcon from '~icons/heroicons/speaker-wave-16-solid';
import SpeakerOffIcon from '~icons/heroicons/speaker-x-mark-16-solid';
import ActivityModeSleepIcon from '~icons/icon-park-solid/sleep';
import StreamingModeAutoIcon from '~icons/material-symbols/motion-photos-auto-outline-rounded';
import NewViewIcon from '~icons/mdi/card-plus-outline';
import ActivityModePerCameraIcon from '~icons/mdi/cctv';
import DetectionsOnIcon from '~icons/mdi/motion-sensor';
import DetectionsOffIcon from '~icons/mdi/motion-sensor-off';
import ActivityModeWebcamIcom from '~icons/mdi/webcam';
import FullscreenOffIcon from '~icons/mingcute/fullscreen-exit-fill';
import FullscreenOnIcon from '~icons/mingcute/fullscreen-fill';
import SourceRoleHighIcon from '~icons/mynaui/letter-h-square-solid';
import SourceRoleLowIcon from '~icons/mynaui/letter-l-square-solid';
import SourceRoleMidIcon from '~icons/mynaui/letter-m-square-solid';
import StreamingModeWebrtcIcon from '~icons/simple-icons/webrtc';

import { CAMVIEW_MAX_SLOTS, camviewSlotCount } from '@shared/types';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { UsersQuery } from '@/api/routes/users.js';
import { deepToRaw } from '@/common/utils.js';
import { assignCameraToSlot, swapCameraSlots } from '@/components/CuiCameraViewDnD/assignments.js';
import CuiCameraViewDnD from '@/components/CuiCameraViewDnD/CuiCameraViewDnD.vue';
import CamviewFormDialog from '@/components/CuiDialog/templates/CamviewForm/CamviewForm.vue';
import { FindObjectKey } from '@/components/CuiFindObjectView/types.js';
import { TOPNAVBAR_HEIGHT } from '@/components/CuiTopNavbar/types.js';

import type { CuiCameraCardModels, CuiCameraCardProps } from '@/components/CuiCameraCard/types.js';
import type { CardState } from '@/components/CuiCameraViewDnD/types.js';
import type { CuiCamviewControlItem, CuiCamviewControlsProps } from '@/components/CuiCamviewControls/types.js';
import type { CamviewFormProps } from '@/components/CuiDialog/templates/CamviewForm/types.js';
import type { FindPick } from '@/components/CuiFindObjectView/types.js';
import type CuiMenu from '@/components/CuiMenu/CuiMenu.vue';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { SimilarResultOpen } from '@/components/CuiSimilarResults/types.js';
import type { VideoStreamingMode } from '@camera.ui/browser';
import type { StreamingRole } from '@camera.ui/sdk';
import type { DBCamera, DBCamviewCardFit, DBCamviewLayout, DBCamviewLayoutCamera } from '@shared/types';
import type { HTMLAttributes } from 'vue';

interface PlayerControls {
  muted: boolean;
  sourceRole: StreamingRole;
  streamingMode: VideoStreamingMode;
}

const usersQuery = new UsersQuery();
const camerasQuery = new CamerasQuery();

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
const { bottombarHeight } = useSharedCuiStates();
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
const newViewMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('newViewMenuRef');
const cardFitMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('cardFitMenuRef');
const viewDndRef = useTemplateRef<InstanceType<typeof CuiCameraViewDnD>>('viewDndRef');
const cuiTimelineRef = useTemplateRef<InstanceType<typeof CuiTimeline>>('cuiTimelineRef');
const viewForm = ref<DBCamviewLayout>({} as DBCamviewLayout);
const editView = ref(false);
const newView = ref(false);
const rearrangeMode = ref(false);
const rearrangeDraft = shallowRef<DBCamviewLayoutCamera[]>();
const toast = useCuiToast();
const timelineState = ref(false);
const timelineSpaceOccupied = ref(false);
const timelineAnimating = ref(false);
const micPending = ref(false);
const controlsCollapsed = useLocalStorage('cui-camview-controls-collapsed', false);
const fullscreenControlsCollapsed = ref(true);
const exportMode = ref(false);
const gridPlayers = reactive<PlayerControls>({ muted: true, sourceRole: 'low-resolution', streamingMode: 'auto' });
const expandedPlayer = ref<PlayerControls>();
const draftCards = ref<CardState[]>([]);
const cardFitOverride = ref<DBCamviewCardFit>();
const expandedCameraId = ref<string | null>(null);
const fullscreenCameraId = ref<string | null>(null);
const cameraCardModels = reactive<CuiCameraCardModels>({
  sourceRole: gridPlayers.sourceRole,
  activityMode: uiSettings.value.camview.activityMode,
  streamingMode: gridPlayers.streamingMode,
});

const timelineClearance = 'calc(192px + var(--cui-bottom-gap))';
const timelineHeight = '200px';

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
  expandableCard: slotCount.value > 1,
  detectionIndicatorOverlay: !rearrangeMode.value && detectionsEnabled.value,
  detectionIconsOverlay: !rearrangeMode.value && detectionsEnabled.value,
  boundingBoxOverlay: false,
  cardClickAction: 'expand',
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

const gridEndGap = computed(() => (bottombarHeight.value > 0 ? '4px' : 'var(--cui-bottom-gap)'));

// a timeline below the grid leaves a short window no height for the cameras
const sideTimeline = computed(() => lgBreakpoint.value || (shortBreakpoint.value && !smBreakpoint.value));
const sideTimelineWidth = computed(() => (lgBreakpoint.value ? 400 : 300));

const controlsBottom = computed(() => {
  if (sideTimeline.value) return 'var(--cui-bottom-gap)';
  if (timelineSpaceOccupied.value) return timelineClearance;
  return bottombarHeight.value > 0 ? '0.5rem' : 'var(--cui-bottom-gap)';
});

const sideWidth = computed(() => (timelineSpaceOccupied.value ? sideTimelineWidth.value : 0));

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
      paddingBottom: gridEndGap.value,
      overflowY: 'scroll',
    };
  } else {
    return {
      height: '100%',
      paddingBottom: timelineSpaceOccupied.value ? timelineClearance : gridEndGap.value,
      overflowY: 'scroll',
    };
  }
});

const editMode = computed(() => editView.value || newView.value);

const find = useFindObject({
  shown: () => timelineState.value && !fullscreenCameraId.value && !editMode.value && !rearrangeMode.value,
  pickable: () => !rearrangeMode.value,
  searchable: () => (cameras.value?.result ?? []).some((camera) => viewCameraIds.value.includes(camera._id) && Boolean(camera.assignments?.object)),
});
const { segment: timelineSegment, views: timelineViews, keys: findKeys, count: findCount } = find;

const isFullscreen = computed(() => Boolean(viewDndRef.value?.isFullscreen));
const fullscreenTimelineShown = computed(() => isFullscreen.value && timelineState.value && !fullscreenCameraId.value);
const verticalTimeline = computed(() => sideTimeline.value && !isFullscreen.value);

const timelineStyle = computed<HTMLAttributes['style']>(() => {
  if (verticalTimeline.value) return { width: `${sideTimelineWidth.value}px` };
  if (isFullscreen.value) return { left: 'var(--safe-area-inset-left)', bottom: 'var(--safe-area-inset-bottom)' };
  return { left: `calc(${navbarOffset.value}px + var(--safe-area-inset-left))`, bottom: 'calc(var(--cui-bottom-bar) + var(--cui-bottom-gap) - 0.5rem)' };
});

const detectionsEnabled = computed(() => uiSettings.value.camview.detections !== false);

const activityMode = computed(() => uiSettings.value.camview.activityMode);
const effectiveGridActivityMode = computed(() => activityMode.value ?? (fixedLayout.value ? 'activity' : undefined));

const controlActivityMode = computed(() => (expandedPlayer.value ? activityMode.value : effectiveGridActivityMode.value));

const playerControls = computed(() => expandedPlayer.value ?? gridPlayers);

const controlsStart = computed<CuiCamviewControlItem[]>(() => {
  const { muted, sourceRole, streamingMode } = playerControls.value;
  return [
    {
      id: 'resolution',
      label:
        sourceRole === 'low-resolution'
          ? `${t('components.form.tooltip.resolution')}: ${t('components.form.tooltip.source_role_low')}`
          : sourceRole === 'mid-resolution'
            ? `${t('components.form.tooltip.resolution')}: ${t('components.form.tooltip.source_role_mid')}`
            : `${t('components.form.tooltip.resolution')}: ${t('components.form.tooltip.source_role_high')}`,
      icon: sourceRole === 'low-resolution' ? SourceRoleLowIcon : sourceRole === 'mid-resolution' ? SourceRoleMidIcon : SourceRoleHighIcon,
      onClick: () => togglePlayerSourceRole(),
    },
    {
      id: 'streaming',
      label:
        streamingMode === 'auto'
          ? `${t('components.form.tooltip.mode')}: ${t('components.form.tooltip.streaming_mode_auto')}`
          : streamingMode === 'webrtc'
            ? `${t('components.form.tooltip.mode')}: ${t('components.form.tooltip.streaming_mode_webrtc')}`
            : `${t('components.form.tooltip.mode')}: ${t('components.form.tooltip.streaming_mode_mse')}`,
      icon: streamingMode === 'auto' ? StreamingModeAutoIcon : streamingMode === 'webrtc' ? StreamingModeWebrtcIcon : StreamingModeMseIcon,
      onClick: () => togglePlayerStreamingMode(),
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
    label: `${t('components.form.label.activity_mode')}: ${
      !controlActivityMode.value
        ? t('components.form.tooltip.activity_mode_per_camera')
        : controlActivityMode.value === 'always-on'
          ? t('components.form.tooltip.activity_mode_always_on')
          : controlActivityMode.value === 'standby'
            ? t('components.form.tooltip.activity_mode_standby')
            : t('components.form.tooltip.activity_mode_activity')
    }`,
    icon: !controlActivityMode.value
      ? ActivityModePerCameraIcon
      : controlActivityMode.value === 'always-on'
        ? ActivityModeWebcamIcom
        : controlActivityMode.value === 'standby'
          ? ActivityModeSleepIcon
          : ActivityModeActivityIcon,
    onClick: togglePlayerActivityMode,
  },
  {
    id: 'fullscreen',
    label: isFullscreen.value ? t('components.form.tooltip.fullscreen_off') : t('components.form.tooltip.fullscreen_on'),
    icon: isFullscreen.value ? FullscreenOffIcon : FullscreenOnIcon,
    onClick: toggleFullscreen,
  },
]);

const controlsProps = computed<CuiCamviewControlsProps>(() => ({
  start: controlsStart.value,
  end: controlsEnd.value,
  micActive: viewDndRef.value?.micActive ?? false,
  micAvailable: viewDndRef.value?.micAvailable ?? false,
  micLoading: micPending.value,
  disabled: isLoading.value,
}));

const currentView = computed(() => views.value?.result.find((v) => v._id === uiSettings.value.camview.viewid) ?? views.value?.result[0]);

const layout = computed(() => (editMode.value ? viewForm.value : currentView.value));
const viewSize = computed(() => layout.value?.viewSize ?? 1);
const slotCount = computed(() => camviewSlotCount(viewSize.value, layout.value?.grid));
const fixedLayout = computed(() => viewSize.value === CAMVIEW_MAX_SLOTS);

const savedCards = computed(() => {
  const current = currentView.value;
  const slots = emptyCards(current ? camviewSlotCount(current.viewSize, current.grid) : 1);
  if (!current) return slots;

  const overrides = current.viewSize === CAMVIEW_MAX_SLOTS ? undefined : uiSettings.value.camview.layouts?.[layoutKey(current._id)];
  const available = new Map(cameras.value?.result.map((camera) => [camera._id, camera]));
  for (const assignment of rearrangeDraft.value ?? current.cameras) {
    const slot = slots[assignment.index];
    if (!slot) continue;

    slot.lastDroppedCamera = available.get(assignment.cameraId);
    const position = overrides?.find((override) => override.index === assignment.index && (!override.cameraId || override.cameraId === assignment.cameraId));
    if (position) {
      slot.x = position.x;
      slot.y = position.y;
      slot.colSpan = position.w;
      slot.rowSpan = position.h;
    }
  }
  return slots;
});
const cards = computed(() => (editMode.value ? draftCards.value : savedCards.value));

const viewCameraIds = computed(() => {
  return currentView.value?.cameras?.map((c) => c.cameraId) ?? [];
});

const timelineCameraIds = computed(() => {
  const id = expandedCameraId.value;
  return id && viewCameraIds.value.includes(id) ? [id] : viewCameraIds.value;
});

const exportCameraId = computed(() => (timelineCameraIds.value.length === 1 ? timelineCameraIds.value[0] : undefined));

const playbackCameraIds = computed(() => {
  const id = fullscreenCameraId.value;
  return id && viewCameraIds.value.includes(id) ? [id] : timelineCameraIds.value;
});

const cameraNameMap = computed(() => {
  const map: Record<string, string> = {};
  for (const cam of cameras.value?.result ?? []) map[cam._id] = cam.name;
  return map;
});

const playbackRole = computed(() => (playerControls.value.sourceRole === 'high-resolution' ? 'auto' : (playerControls.value.sourceRole ?? 'low-resolution')));
const { master } = useMultiNvrPlayback(viewCameraIds, { sourceRole: playbackRole, scrubRole: 'low', activeIds: playbackCameraIds });

const timelineInitialTimestamp = computed(() =>
  master.mode.value !== 'idle' && master.currentTimestamp.value > 0 ? Math.floor(master.currentTimestamp.value / 1000) : undefined,
);

const items = computed(() => {
  const menuItems: MenuItem[] = [];

  for (const view of views.value?.result || []) {
    menuItems.push({
      label: view.name,
      active: view._id === currentView.value?._id,
      onClick: () => selectView(view),
    });
  }

  return menuItems;
});

const addViewItems = computed<MenuItem[]>(() => {
  return [
    {
      label: t('views.camview.new_view'),
      icon: NewViewIcon,
      onClick: () => openDialog('newView'),
    },
  ];
});

provide(FindObjectKey, find);

function openDialog(type: 'newView' | 'editView' | 'removeView') {
  switch (type) {
    case 'newView':
    case 'editView': {
      const isEdit = type === 'editView';
      const title = isEdit ? t('components.dialog.title.edit_view') : t('components.dialog.title.new_view');

      dialog.openComponentDialog<CamviewFormProps>(CamviewFormDialog, {
        data: {
          title,
          loading: isLoading,
          confirmText: t('components.form.button.next'),
          contentProps: {
            form: isEdit ? viewForm.value : undefined,
            type: 'view',
            cameras: cameras.value?.result || [],
            views: views.value?.result || [],
          },
        },
        onConfirm: (data: DBCamviewLayout | undefined) => {
          if (!data) return;

          if (isEdit) {
            const previous = viewForm.value;
            const geometryChanged = previous.viewSize !== data.viewSize || previous.grid?.rows !== data.grid?.rows || previous.grid?.columns !== data.grid?.columns;
            if (geometryChanged) {
              draftCards.value = emptyCards(camviewSlotCount(data.viewSize, data.grid)).map((slot) => ({
                ...slot,
                lastDroppedCamera: draftCards.value[slot.index]?.lastDroppedCamera,
              }));
            }
          } else {
            draftCards.value = emptyCards(camviewSlotCount(data.viewSize, data.grid));
            newView.value = true;
          }
          viewForm.value = data;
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

  const addedCameras: DBCamviewLayoutCamera[] = cards.value
    .filter((card) => card.lastDroppedCamera)
    .map((card): DBCamviewLayoutCamera => ({
      cameraId: card.lastDroppedCamera!._id,
      index: card.index,
      colSpan: card.colSpan,
      rowSpan: card.rowSpan,
    }))
    .sort((a, b) => a.index - b.index);

  const viewData = deepToRaw(viewForm.value);
  viewData.cameras = addedCameras;

  if (viewData._id) {
    const previous = currentView.value;
    const view = await patchView({ username: user.value.username, viewid: viewData._id, viewData });
    if (previous && (previous.viewSize !== view.viewSize || previous.grid?.rows !== view.grid?.rows || previous.grid?.columns !== view.grid?.columns)) {
      delete uiSettings.value.camview.layouts?.[`desktop:${view._id}`];
      delete uiSettings.value.camview.layouts?.[`mobile:${view._id}`];
    }
    saveView(view);
  } else {
    const view = await addView({ username: user.value.username, viewData });
    saveView(view);
  }
}

function emptyCards(count: number): CardState[] {
  return Array.from({ length: count }, (_, index) => ({ accept: 'camera', index }));
}

function startEdit(): void {
  if (!currentView.value) return;
  viewForm.value = deepToRaw(currentView.value);
  draftCards.value = savedCards.value.map((card) => ({ ...card }));
  editView.value = true;
}

function dropCamera(index: number, camera: DBCamera): void {
  assignCameraToSlot(draftCards.value, index, camera);
}

function removeCamera(camera: DBCamera): void {
  const index = draftCards.value.findIndex((card) => card.lastDroppedCamera?._id === camera._id);
  assignCameraToSlot(draftCards.value, index);
}

function layoutKey(viewId: string): string {
  return `${smBreakpoint.value ? 'mobile' : 'desktop'}:${viewId}`;
}

async function toggleRearrange(): Promise<void> {
  const view = currentView.value;
  const username = user.value?.username;
  if (!view || !username || isLoading.value) return;

  if (!rearrangeMode.value) {
    if (fixedLayout.value) rearrangeDraft.value = view.cameras;
    rearrangeMode.value = true;
    return;
  }

  const assignments = rearrangeDraft.value;
  if (assignments && assignments !== view.cameras) {
    try {
      await patchView({ username, viewid: view._id, viewData: { cameras: assignments } });
    } catch {
      toast.add({ severity: 'error', detail: t('views.camview.grid_rearrange_failed'), life: 5000 });
      return;
    }
  }

  rearrangeDraft.value = undefined;
  rearrangeMode.value = false;
}

function swapSlots(from: number, to: number): void {
  if (!rearrangeDraft.value || isLoading.value) return;
  rearrangeDraft.value = swapCameraSlots(rearrangeDraft.value, from, to, slotCount.value);
}

function rearrangeCamera(cameras: DBCamviewLayoutCamera[]): void {
  const viewId = currentView.value?._id;
  if (!viewId) return;

  if (!uiSettings.value.camview.layouts) {
    uiSettings.value.camview.layouts = {};
  }
  uiSettings.value.camview.layouts[layoutKey(viewId)] = cameras.map((c) => ({
    index: c.index,
    cameraId: c.cameraId,
    x: c.x ?? 0,
    y: c.y ?? 0,
    w: c.colSpan ?? 1,
    h: c.rowSpan ?? 1,
  }));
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
  const current = expandedCameraId.value;
  if (!current || !payload.cameraId || payload.cameraId === current) return;
  if (!viewCameraIds.value.includes(payload.cameraId)) return;
  viewDndRef.value?.expandCameraById(payload.cameraId);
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

function togglePlayerActivityMode() {
  const mode = controlActivityMode.value;
  uiSettings.value.camview.activityMode = !mode || (fixedLayout.value && !expandedPlayer.value && mode === 'activity')
    ? 'always-on'
    : mode === 'always-on'
      ? 'standby'
      : mode === 'standby'
        ? (fixedLayout.value && !expandedPlayer.value ? undefined : 'activity')
        : undefined;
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

watch(activityMode, (mode) => (cameraCardModels.activityMode = mode));

watch(isFullscreen, () => {
  fullscreenControlsCollapsed.value = true;
});

// the selection belongs to one camera in a mounted timeline
watch([exportCameraId, timelineState, fullscreenCameraId], () => {
  exportMode.value = false;
});

watch([editMode, rearrangeMode, () => currentView.value?._id], () => find.releaseAll(true));

watch(timelineSegment, (segment) => {
  if (segment === 'find') timelineState.value = true;
});

watch(
  () => currentView.value?._id,
  () => {
    rearrangeDraft.value = undefined;
    rearrangeMode.value = false;
    cardFitOverride.value = undefined;
    Object.assign(gridPlayers, { muted: true, sourceRole: 'low-resolution', streamingMode: 'auto' });
  },
);

watch(
  currentView,
  (view) => {
    if (view && uiSettings.value.camview.viewid !== view._id) uiSettings.value.camview.viewid = view._id;
  },
  { immediate: true },
);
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
