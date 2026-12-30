<template>
  <div
    ref="rootRef"
    class="home-camera select-none"
    :class="{ 'no-tab-swipe': cameras.length > 1 }"
    :style="{ viewTransitionName: morphTarget ? 'camera-morph' : undefined }"
    :data-camera-morph="morphTarget || undefined"
  >
    <CuiCameraCard
      v-if="live"
      ref="cardRef"
      :key="shown._id"
      :camera-info="shown"
      flat-card
      :card-fit="pictureFit"
      :router-link="cameraPath"
      :toolbar="false"
      :control="fullscreen"
      :subcontrol="fullscreen"
      :double-click-zoom="false"
      :camera-name-overlay="false"
      :bounding-box-overlay="false"
      :compact-notice="!fullscreen"
      detection-indicator-overlay
      :detection-icons-overlay="fullscreen"
      fullscreen-shortcuts
      fullscreen-timeline
      embedded-timeline
      class="home-camera__view w-full h-full"
      :data-enter="direction"
      @fullscreen="onFullscreen"
    />
    <RouterLink v-else :key="shown._id" :to="cameraPath" class="home-camera__view block w-full h-full" :data-enter="direction">
      <CuiCameraSnapshot :camera="shown" width="100%" height="100%" :object-fit="pictureFit" show-timestamp compact-notice />
    </RouterLink>

    <div class="home-camera__top">
      <span v-if="live" class="home-camera__live">
        <span class="home-camera__live-dot" />
        {{ t('common.section.live') }}
      </span>
      <span class="home-camera__name">
        <span class="home-camera__heading">
          <span class="home-camera__title">{{ shown.name }}</span>
          <span v-for="state in states" :key="state.key" v-tooltip.top="state.label" role="img" :aria-label="state.label" class="home-camera__state">
            <component :is="state.icon" class="home-camera__state-icon" :style="{ color: state.color }" />
          </span>
        </span>
        <span v-if="room" class="home-camera__room">{{ room }}</span>
      </span>
      <span v-if="detection" class="home-camera__detection">
        <component :is="detectionStyle(detection.type).icon" class="home-camera__detection-icon" :style="{ color: detectionStyle(detection.type).color }" />
        {{ t(eventKindKey(detection.type)) }} · {{ timeAgo(detection.time) }}
      </span>
    </div>

    <div v-if="!editing" class="home-camera__bar" :class="{ 'home-camera__bar--open': open && layout === 'row' }">
      <CuiCameraSwitch v-if="cameras.length > 1" class="home-camera__switch" :cameras :shown-id="shown._id" :timed :rotate @show="show" />

      <div class="home-camera__end">
        <div v-if="playable" class="home-camera__actions" :inert="open && layout === 'row'">
          <Button
            v-tooltip.top="t(live ? 'home.camera.back_to_snapshot' : 'home.camera.watch_live')"
            severity="secondary"
            rounded
            class="dark-mode cui-icon-md"
            :aria-label="t(live ? 'home.camera.back_to_snapshot' : 'home.camera.watch_live')"
            @click="live = !live"
          >
            <template #icon>
              <i-solar:stop-bold v-if="live" width="60%" height="60%" />
              <i-solar:play-bold v-else width="70%" height="70%" />
            </template>
          </Button>
          <template v-if="live">
            <Button
              v-if="cardRef?.streamHasSound"
              v-tooltip.top="t(speakerOn ? 'common.action.mute' : 'common.action.unmute')"
              severity="secondary"
              rounded
              class="home-camera__extra dark-mode cui-icon-md"
              :aria-label="t(speakerOn ? 'common.action.mute' : 'common.action.unmute')"
              :aria-pressed="speakerOn"
              @click="cardRef.toggleMute()"
            >
              <template #icon>
                <i-heroicons:speaker-wave-16-solid v-if="speakerOn" width="100%" height="100%" />
                <i-heroicons:speaker-x-mark-16-solid v-else width="100%" height="100%" />
              </template>
            </Button>
            <Button
              v-if="cardRef?.streamHasIntercom && can('talk:write', shown._id)"
              v-tooltip.top="t(talking ? 'home.camera.stop_talking' : 'home.camera.talk')"
              :severity="talking ? 'primary' : 'secondary'"
              rounded
              class="home-camera__extra dark-mode cui-icon-md"
              :disabled="cardRef.micButtonDisabled"
              :aria-label="t(talking ? 'home.camera.stop_talking' : 'home.camera.talk')"
              :aria-pressed="talking"
              @click="cardRef.toggleMicrophone()"
            >
              <template #icon>
                <i-mdi:microphone v-if="talking" width="100%" height="100%" />
                <i-mdi:microphone-outline v-else width="100%" height="100%" />
              </template>
            </Button>
            <Button
              v-tooltip.top="t('home.camera.fullscreen')"
              severity="secondary"
              rounded
              class="dark-mode cui-icon-md"
              :aria-label="t('home.camera.fullscreen')"
              @click="cardRef?.toggleFs()"
            >
              <template #icon>
                <i-mdi:fullscreen width="100%" height="100%" />
              </template>
            </Button>
          </template>
        </div>
        <template v-if="tools.length">
          <Button
            v-if="layout === 'menu'"
            v-tooltip.top="t('home.camera.actions')"
            severity="secondary"
            rounded
            class="home-camera__more dark-mode cui-icon-md"
            :aria-label="t('home.camera.actions')"
            aria-haspopup="menu"
            @click="menuRef?.toggleMenu($event)"
          >
            <template #icon>
              <CuiDotsIcon :open="!!menuRef?.isOpen" class="home-camera__dots" />
            </template>
          </Button>
          <Button
            v-else
            v-tooltip.top="t('home.camera.actions')"
            severity="secondary"
            rounded
            class="home-camera__more dark-mode cui-icon-md"
            :aria-label="t('home.camera.actions')"
            :aria-expanded="open"
            @click="open = !open"
          >
            <template #icon>
              <CuiDotsIcon :open class="home-camera__dots" />
            </template>
          </Button>
        </template>
      </div>

      <div v-if="tools.length && layout !== 'menu'" class="home-camera__tools" :class="{ 'home-camera__tools--up': layout === 'column' }" :inert="!open">
        <Button
          v-for="tool in tools"
          :key="tool.key"
          v-tooltip.top="tool.label"
          :severity="tool.on ? 'primary' : 'secondary'"
          rounded
          class="dark-mode cui-icon-md"
          :loading="tool.busy"
          :aria-label="tool.label"
          :aria-pressed="tool.on"
          @click="tool.run()"
        >
          <template #icon>
            <component :is="tool.icon" width="100%" height="100%" />
          </template>
        </Button>
      </div>
    </div>

    <CuiMenu v-if="layout === 'menu' && tools.length" ref="menuRef" :items="toolItems" />
  </div>
</template>

<script lang="ts">
const shownCameras = new Map<string, string>();
const openedFrom = shallowRef<{ card: string; camera: string }>();
</script>

<script setup lang="ts">
import { useNvrPlayback, useRecordingExport } from '@camera.ui/nvr';
import VideoOffIcon from '~icons/fluent/video-off-32-filled';
import LogIcon from '~icons/icon-park-outline/terminal';
import SettingsIcon from '~icons/mdi/cog';
import PowerIcon from '~icons/mdi/power';

import { bulkPatchCamerasFn } from '@/api/routes/cameras.js';
import { inPrivacy, usePrivacyActive, usePrivacyLabel, usePrivacySwitch } from '@/common/cameraPrivacy.js';
import { detectionStyle } from '@/common/detectionLabels.js';
import { eventKindKey } from '@/common/eventLabels.js';
import { toneColor } from '@/common/sensorDisplay.js';
import { formatDayTime } from '@/common/format.js';
import { extractErrorMessage } from '@/common/utils.js';
import CuiCameraCard from '@/components/CuiCameraCard/CuiCameraCard.vue';
import { useRelativeTime } from '@/components/CuiSensorTile/useRelativeTime.js';

import { HOME_ACTION_LOOKS } from './actions.js';

import type { BulkPatchCamerasInput } from '@shared/types';
import type { MenuItem } from '../CuiMenu/types.js';
import type { CuiHomeCameraProps, HomeCameraState, HomeCameraTool } from './types.js';

const props = defineProps<CuiHomeCameraProps>();

const { t } = useI18n();
const { now, timeAgo } = useRelativeTime();
const drawer = useCuiCameraDrawer();
const toast = useCuiToast();
const queryClient = useQueryClient();
const { openCameraConsole } = useCameraConsoleDialog();
const { switching, setPrivacy } = usePrivacySwitch();
const { isAvailable: hasNvr } = useRecordingExport();

const routerStore = useRouterStore();

const RECENT_MS = 10 * 60_000;
const TOOL_STEP = 32;
const BAR_INSET = 16;
const TOP_ROOM = 64;

const rootRef = useTemplateRef<HTMLDivElement>('rootRef');
const cardRef = useTemplateRef<InstanceType<typeof CuiCameraCard>>('cardRef');
const menuRef = useTemplateRef('menuRef');

const live = ref(false);
const shownId = ref(shownCameras.get(props.camera._id) ?? props.camera._id);
const fullscreen = ref(false);
const open = ref(false);
const busy = ref<string>();

const { width: cardWidth, height: cardHeight } = useElementSize(rootRef);

const shown = computed(() => props.cameras.find((camera) => camera._id === shownId.value) ?? props.camera);
const isPrivate = usePrivacyActive(shown);
const privacyLabel = usePrivacyLabel(shown);
const room = computed(() => (shown.value.roomId ? props.roomNames.get(shown.value.roomId) : undefined));
const cameraPath = computed(() => `/cameras/${encodeURIComponent(shown.value.name)}`);
const morphTarget = computed(() => {
  if (routerStore.morphCamera !== shown.value.name) return false;
  if (openedFrom.value?.camera === shown.value._id) return openedFrom.value.card === props.camera._id;
  return shown.value._id === props.camera._id;
});
const talking = computed(() => !!cardRef.value?.micActive);
const speakerOn = computed(() => !!cardRef.value?.speakerOn);
const detection = computed(() => {
  if (isPrivate.value) return undefined;
  const latest = props.detections.get(shown.value._id);
  if (!latest) return undefined;
  // the home lists get no ticks, a running event is now
  if (latest.active) return { ...latest, time: now.value.getTime() };
  return now.value.getTime() - latest.time < RECENT_MS ? latest : undefined;
});
const followable = computed(
  () => new Map([...props.activity].filter(([id]) => props.cameras.some((camera) => camera._id === id && !camera.disabled && !inPrivacy(camera)))),
);
const pictureFit = computed(() => (props.fit === 'aspect' ? 'contain' : props.fit));
const playable = computed(() => !shown.value.disabled && !isPrivate.value && can('live:read', shown.value._id));
const states = computed<HomeCameraState[]>(() => {
  const camera = shown.value;
  if (camera.disabled) return [{ key: 'disabled', label: t('cameras.state.disabled'), icon: VideoOffIcon, color: toneColor('alarm') }];

  const { privacy, snooze, recording } = HOME_ACTION_LOOKS;
  const states: HomeCameraState[] = [];
  if (isPrivate.value) states.push({ key: 'privacy', label: privacyLabel.value, icon: privacy.onIcon, color: privacy.color });
  if (camera.detectionSettings?.snooze) {
    states.push({ key: 'snooze', label: pausedLabel('snooze', camera.detectionSettings.snoozeUntil), icon: snooze.onIcon, color: snooze.color });
  }
  if (hasNvr.value && camera.recordingSettings?.enabled && camera.recordingSettings.paused) {
    states.push({ key: 'recording', label: pausedLabel('recording', camera.recordingSettings.pausedUntil), icon: recording.onIcon, color: recording.color });
  }
  return states;
});
const tools = computed<HomeCameraTool[]>(() => {
  const camera = shown.value;
  const seesSettings = canOpenSettings(camera._id);
  const seesLog = can('settings:read', camera._id);
  const changes = can('settings:write', camera._id);
  const switchesPrivacy = !camera.disabled && can('privacy:write', camera._id);
  const switchesSnooze = !camera.disabled && changes;
  const switchesRecording = switchesSnooze && hasNvr.value && camera.recordingSettings?.enabled;
  const snoozed = !!camera.detectionSettings?.snooze;
  const paused = !!camera.recordingSettings?.paused;

  const tools: (HomeCameraTool | false | undefined)[] = [
    seesSettings && { key: 'settings', label: t('common.section.settings'), icon: SettingsIcon, run: () => drawer.open({ cameraName: camera.name }) },
    seesLog && !camera.disabled && { key: 'log', label: t('common.section.log'), icon: LogIcon, run: () => openCameraConsole(camera) },
    switchesSnooze && {
      key: 'snooze',
      label: t(snoozed ? 'quick_actions.snooze.resume' : 'quick_actions.snooze.label'),
      icon: snoozed ? HOME_ACTION_LOOKS.snooze.onIcon : HOME_ACTION_LOOKS.snooze.icon,
      on: snoozed,
      busy: busy.value === 'snooze',
      run: () => patch('snooze', { detectionSettings: { snooze: !snoozed } }),
    },
    switchesPrivacy && {
      key: 'privacy',
      label: t(isPrivate.value ? 'quick_actions.privacy.turn_off' : 'quick_actions.privacy.turn_on'),
      icon: isPrivate.value ? HOME_ACTION_LOOKS.privacy.onIcon : HOME_ACTION_LOOKS.privacy.icon,
      on: isPrivate.value,
      busy: switching.value,
      run: () => setPrivacy(camera.name, !isPrivate.value),
    },
    switchesRecording && {
      key: 'recording',
      label: t(paused ? 'quick_actions.recording.resume' : 'quick_actions.recording.label'),
      icon: paused ? HOME_ACTION_LOOKS.recording.onIcon : HOME_ACTION_LOOKS.recording.icon,
      on: paused,
      busy: busy.value === 'recording',
      run: () => patch('recording', { recordingSettings: { paused: !paused } }),
    },
    changes && {
      key: 'power',
      label: t(camera.disabled ? 'home.camera.enable' : 'home.camera.disable'),
      icon: PowerIcon,
      on: camera.disabled,
      busy: busy.value === 'power',
      run: () => patch('power', { disabled: !camera.disabled }),
    },
  ];
  return tools.filter((tool) => !!tool);
});
const toolItems = computed<MenuItem[]>(() =>
  tools.value.map((tool) => ({ key: tool.key, label: tool.label, icon: tool.icon, active: tool.on, loading: tool.busy, onClick: tool.run })),
);

useEntryMenu(rootRef, { longPress: false, enabled: () => !props.editing && tools.value.length > 0, items: () => toolItems.value });

const layout = computed(() => {
  const length = (tools.value.length + 1) * TOOL_STEP + 2 * BAR_INSET;
  if (cardWidth.value >= length) return 'row';
  return cardHeight.value >= length + TOP_ROOM ? 'column' : 'menu';
});

const onScreen = useElementVisibility(rootRef);
const page = useDocumentVisibility();
const { direction, timed, show, step } = useCameraRotation({
  ids: () => props.cameras.map((camera) => camera._id),
  shownId,
  seconds: () => props.rotate,
  follow: () => props.follow,
  activity: () => followable.value,
  paused: () => props.editing || fullscreen.value || talking.value,
  waiting: () => live.value || !onScreen.value || page.value === 'hidden',
});

useCardSwipe(rootRef, {
  enabled: () => props.cameras.length > 1 && !props.editing && !fullscreen.value,
  onSwipe: step,
});

useEventListener(
  rootRef,
  'click',
  () => {
    openedFrom.value = { card: props.camera._id, camera: shown.value._id };
  },
  { capture: true },
);

const nvrController = useNvrPlayback(
  computed(() => shown.value._id),
  { sourceRole: computed(() => shown.value.interfaceSettings.playbackSource) },
);

function pausedLabel(action: 'snooze' | 'recording', until: number | undefined) {
  return until ? t(`quick_actions.${action}.status_until`, { time: formatDayTime(until) }) : t(`quick_actions.${action}.status`);
}

async function patch(key: string, cameraData: BulkPatchCamerasInput['cameraData']) {
  busy.value = key;
  try {
    const { failed } = await bulkPatchCamerasFn({ cameranames: [shown.value.name], cameraData });
    if (failed.length) toast.add({ severity: 'error', detail: failed.map((entry) => entry.error).join(', '), life: 5000 });
  } catch (error) {
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 4000 });
  } finally {
    await queryClient.refetchQueries({ queryKey: ['camerasList'] });
    busy.value = undefined;
  }
}

function onFullscreen(active: boolean) {
  fullscreen.value = active;
  if (!active && nvrController.isActive.value) nvrController.stop();
}

watch(
  () => props.camera._id,
  (id) => (shownId.value = id),
);

watch(shownId, (id) => shownCameras.set(props.camera._id, id));

watch(live, () => (direction.value = undefined));

watch([shownId, () => props.editing, layout], () => (open.value = false));

watch(
  () => isPrivate.value || shown.value.disabled,
  (blocked) => {
    if (blocked) live.value = false;
  },
);
</script>

<style scoped>
.home-camera {
  position: relative;
  height: 100%;
  overflow: hidden;
  border-radius: 1.5rem;
  background: #000;
  box-shadow: inset 0 0 0 1px var(--border-color);
  container: home-camera / inline-size;
}

.home-camera__top {
  position: absolute;
  inset: 0 0 auto;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1rem 1rem 2rem;
  background: linear-gradient(rgb(0 0 0 / 0.45), transparent);
  pointer-events: none;
}

.home-camera__live {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  flex-shrink: 0;
  height: 2rem;
  padding: 0 0.75rem;
  border-radius: 9999px;
  background: rgb(0 0 0 / 0.45);
  color: white;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.home-camera__live-dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: var(--p-red-500);
}

.home-camera__name {
  display: flex;
  flex-direction: column;
  min-width: 0;
  color: white;
  text-shadow: 0 1px 2px rgb(0 0 0 / 0.5);
}

.home-camera__detection {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  flex-shrink: 0;
  margin-left: auto;
  height: 2rem;
  padding: 0 0.75rem;
  border-radius: 9999px;
  background: rgb(0 0 0 / 0.45);
  backdrop-filter: blur(12px);
  color: white;
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
}

.home-camera__detection-icon {
  width: 0.875rem;
  height: 0.875rem;
}

@container home-camera (width < 20rem) {
  .home-camera__detection {
    display: none;
  }
}

.home-camera__heading {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  min-width: 0;
}

.home-camera__state {
  display: flex;
  flex-shrink: 0;
  pointer-events: auto;
  filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.5));
}

.home-camera__state-icon {
  width: 1rem;
  height: 1rem;
}

.home-camera__title,
.home-camera__room {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.home-camera__title {
  font-size: 0.9375rem;
  font-weight: 600;
}

.home-camera__room {
  font-size: 0.8125rem;
  opacity: 0.8;
}

.home-camera__bar {
  position: absolute;
  inset: auto 0 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 1rem;
  pointer-events: none;
}

.home-camera__view[data-enter] {
  animation: home-camera-enter 0.25s ease-out;
}

.home-camera__view[data-enter='previous'] {
  --enter-from: -12%;
}

@keyframes home-camera-enter {
  from {
    opacity: 0.4;
    translate: var(--enter-from, 12%) 0;
  }
}

.home-camera__end {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  flex-shrink: 0;
  margin-left: auto;
}

.home-camera__actions {
  display: flex;
  flex-direction: row-reverse;
  align-items: center;
  gap: 0.25rem;
  pointer-events: auto;
  transition:
    opacity 0.2s ease,
    translate 0.2s ease;
}

.home-camera__bar--open .home-camera__actions,
.home-camera__bar--open .home-camera__switch {
  opacity: 0;
  translate: -0.5rem 0;
  pointer-events: none;
}

.home-camera__switch {
  transition: opacity 0.2s ease;
}

.home-camera__more {
  flex-shrink: 0;
  pointer-events: auto;
}

.home-camera__dots {
  --cui-dots-size: 4px;
  --cui-dots-gap: 2px;
}

.home-camera__tools {
  position: absolute;
  right: 3rem;
  bottom: 1rem;
  display: flex;
  flex-direction: row-reverse;
  gap: 0.25rem;
  pointer-events: auto;
  transition:
    opacity 0.2s ease,
    translate 0.2s ease,
    visibility 0.2s;
}

.home-camera__tools--up {
  right: 1rem;
  bottom: 3rem;
  flex-direction: column-reverse;
}

.home-camera__tools[inert] {
  visibility: hidden;
  opacity: 0;
  translate: 0.75rem 0;
}

.home-camera__tools--up[inert] {
  translate: 0 0.75rem;
}

@container home-camera (width < 14rem) {
  .home-camera__extra {
    display: none;
  }
}
</style>
