<script setup lang="ts">
import { formatPercent, formatNumber } from '@/common/format.js';
import { getCameraExtensionConfigFn, submitCameraExtensionConfigFn } from '@/api/routes/cameras.js';
import { getSensorsFn } from '@/api/routes/sensors.js';
import { axiosInstance as api } from '@/api/index.js';
import { makeVisionClient, s4MediaGeometry } from './s4VisionClient.js';
import { aim as visualAim } from './s4VisualAim.js';
import type { VisionClient } from './s4VisionClient.js';

import type { DBCamera, TransformedSensor } from '@shared/types';

type Point = { x: number; y: number };
type Status = { rotate?: boolean; zoom?: boolean; pointAim?: boolean; variableStep?: boolean; hybridZoom?: boolean };
type Hardware = { canTrack?: boolean; canSpeed?: boolean; canSiren?: boolean; canStopSiren?: boolean; canMaster?: boolean };
const props = defineProps<{ camera?: DBCamera; active: boolean; videoBox?: HTMLElement | null; width: number; height: number; compact: boolean }>();
const emit = defineEmits<{ hold: [value: boolean] }>();
const { t } = useI18n();
const pluginname = '@camera.ui/camera-ui-eufy';
const directions = ['left', 'right', 'up', 'down'] as const;
const speeds = ['slow', 'medium', 'fast'] as const;
const valid = computed(
  () =>
    props.active &&
    !!props.camera &&
    !props.camera.disabled &&
    !props.camera.privacy.enabled &&
    /^T8172[A-Za-z0-9]+$/.test(props.camera.nativeId ?? '') &&
    props.width > 0 &&
    props.height > 0 &&
    Math.abs(props.width / props.height - 8 / 9) < 0.045 &&
    !!props.videoBox,
);
const id = computed(() => props.camera?._id ?? '');
const status = ref<Status>({});
const hardware = ref<Hardware>({});
const sensors = ref<TransformedSensor[]>([]);
const ready = ref(false);
const busy = ref(false);
const menu = ref(false);
const aiming = ref(false);
let priorTarget: Point | undefined;
const target = ref<Point>({ x: 0.5, y: 0.5 });
const message = ref('');
const area = ref<HTMLElement>();
const bounds = ref({ left: 0, top: 0, width: 0, height: 0 });
let generation = 0;
let controller: AbortController | undefined;
let observer: ResizeObserver | undefined;
let pointer: number | undefined;
let vision: VisionClient | undefined;
let aimEpoch = 0;
const currentPosition = ref<Point>();
let metadataAt = 0;
let sensorsAt = 0;
let loading: Promise<void> | undefined;
let loadingSensors: Promise<void> | undefined;
const ttl = 30_000;
const current = (g: number) => generation === g && valid.value;
const held = computed(() => aiming.value || menu.value || busy.value);
watch(held, (value) => emit('hold', value));
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const overlayStyle = computed(() => ({
  left: bounds.value.left + 'px',
  top: bounds.value.top + 'px',
  width: bounds.value.width + 'px',
  height: bounds.value.height + 'px',
}));
const squareSide = computed(() => Math.min(128, bounds.value.width * 0.13, bounds.value.height * 0.115));
const squareX = computed(() => clamp(target.value.x * bounds.value.width - squareSide.value / 2, 0, Math.max(0, bounds.value.width - squareSide.value)));
const squareY = computed(() => clamp((target.value.y * bounds.value.height) / 2 - squareSide.value / 2, 0, Math.max(0, bounds.value.height / 2 - squareSide.value)));
const squareStyle = computed(() => ({
  width: squareSide.value + 'px',
  height: squareSide.value + 'px',
  transform: 'translate3d(' + squareX.value + 'px,' + squareY.value + 'px,0)',
}));
const crossStyle = computed(() => ({
  left: clamp(target.value.x * bounds.value.width - squareX.value, 1, squareSide.value - 1) + 'px',
  top: clamp((target.value.y * bounds.value.height) / 2 - squareY.value, 1, squareSide.value - 1) + 'px',
}));
function positionOverlay() {
  const box = props.videoBox;
  if (!box) return;
  const player = box.querySelector('[data-player-id]') ?? box;
  const a = box.getBoundingClientRect(),
    b = s4MediaGeometry(box) ?? player.getBoundingClientRect();
  if (!a.width || !a.height) return;
  bounds.value = {
    left: clamp(((b.left - a.left) * box.clientWidth) / a.width, 0, box.clientWidth),
    top: clamp(((b.top - a.top) * box.clientHeight) / a.height, 0, box.clientHeight),
    width: Math.min(box.clientWidth, (b.width * box.clientWidth) / a.width),
    height: Math.min(box.clientHeight, (b.height * box.clientHeight) / a.height),
  };
}
function refresh(g: number, signal: AbortSignal) {
  if (Date.now() - metadataAt < ttl) return Promise.resolve();
  if (loading) return loading;
  loading = getCameraExtensionConfigFn({ cameraname: id.value, pluginname, signal })
    .then((result) => {
      if (!current(g)) return;
      status.value = JSON.parse(result.config.s4FocusStatus ?? '{}');
      hardware.value = JSON.parse(result.config.s4HardwareStatus ?? '{}');
      ready.value = result.config.s4AllLenses === true && status.value.rotate === true;
      metadataAt = Date.now();
    })
    .catch(() => {
      if (current(g)) ready.value = false;
    })
    .finally(() => {
      if (current(g)) loading = undefined;
    });
  return loading;
}
function refreshSensors(g: number, signal: AbortSignal) {
  if (Date.now() - sensorsAt < ttl) return Promise.resolve();
  if (loadingSensors) return loadingSensors;
  loadingSensors = getSensorsFn({ cameraId: id.value, signal })
    .then((found) => {
      if (!current(g)) return;
      sensors.value = found.filter(
        (s) => s.connected && /eufy/i.test(s.pluginName) && (s.boundCameraId === id.value || (s.type === 'securitySystem' && s.assignedCameraIds.includes(id.value))),
      );
      sensorsAt = Date.now();
    })
    .catch(() => {
      if (current(g) && menu.value) message.value = t('cameras.s4.command_failed');
    })
    .finally(() => {
      if (current(g)) loadingSensors = undefined;
    });
  return loadingSensors;
}
function warm(g: number, signal: AbortSignal) {
  void refresh(g, signal);
  void refreshSensors(g, signal);
}
function reset() {
  generation++;
  aimEpoch++;
  vision?.dispose();
  vision = undefined;
  currentPosition.value = undefined;
  controller?.abort();
  observer?.disconnect();
  observer = undefined;
  ready.value = busy.value = menu.value = aiming.value = false;
  metadataAt = sensorsAt = 0;
  loading = loadingSensors = undefined;
  sensors.value = [];
  status.value = {};
  hardware.value = {};
  priorTarget = undefined;
  pointer = undefined;
  message.value = '';
  emit('hold', false);
}
watch(
  [valid, id, () => props.videoBox],
  async () => {
    reset();
    if (!valid.value || !props.videoBox) return;
    const g = generation;
    controller = new AbortController();
    observer = new ResizeObserver(positionOverlay);
    observer.observe(props.videoBox);
    positionOverlay();
    warm(g, controller.signal);
  },
  { immediate: true },
);
onBeforeUnmount(reset);
function openAim() {
  if (busy.value || !ready.value) return;
  if (aiming.value) {
    cancelAim();
    return;
  }
  menu.value = false;
  aiming.value = true;
  vision = makeVisionClient();
  void vision.warm().catch(() => {});
  positionOverlay();
  target.value = { x: 0.5, y: 0.5 };
  message.value = t('cameras.s4.visual_hint');
}
function point(event: PointerEvent): Point {
  const rect = area.value!.getBoundingClientRect();
  return { x: clamp((event.clientX - rect.left) / rect.width, 0, 1), y: clamp((event.clientY - rect.top) / rect.height, 0, 1) };
}
function down(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0 || busy.value || !area.value || pointer !== undefined) return;
  const rect = area.value.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  try {
    area.value.setPointerCapture(event.pointerId);
  } catch {
    return;
  }
  priorTarget = target.value;
  pointer = event.pointerId;
  target.value = point(event);
}
function move(event: PointerEvent) {
  if (event.pointerId === pointer) target.value = point(event);
}
function cancelPointer(event: PointerEvent) {
  if (event.pointerId !== pointer) return;
  pointer = undefined;
  if (priorTarget) target.value = priorTarget;
}
function up(event: PointerEvent) {
  if (event.pointerId !== pointer) return;
  target.value = point(event);
  pointer = undefined;
  void runVisualAim(target.value);
}
function cancelAim() {
  aimEpoch++;
  vision?.dispose();
  vision = undefined;
  currentPosition.value = undefined;
  pointer = undefined;
  aiming.value = false;
}
async function runVisualAim(selected: Point) {
  const box = props.videoBox,
    client = vision,
    g = generation,
    epoch = ++aimEpoch;
  if (!box || !client || busy.value || !ready.value) return;
  const r = area.value?.getBoundingClientRect(),
    geometry = s4MediaGeometry(box);
  if (
    !r ||
    !geometry ||
    Math.abs(r.left - geometry.left) > geometry.width * 0.035 ||
    Math.abs(r.top - geometry.top) > geometry.height * 0.035 ||
    Math.abs(r.width - geometry.width) > geometry.width * 0.035 ||
    Math.abs(r.height - geometry.height / 2) > geometry.height * 0.035
  ) {
    message.value = t('cameras.s4.visual_geometry');
    return;
  }
  const x = (r.left + selected.x * r.width - geometry.left) / geometry.width;
  const y = (r.top + selected.y * r.height - geometry.top) / (geometry.height / 2);
  if (x < 0 || x > 1 || y < 0 || y > 1) return;
  const live = () => current(g) && aiming.value && aimEpoch === epoch && props.videoBox === box;
  busy.value = true;
  try {
    const widen = async () => {
      if (!live()) throw Error('Focus cancelled');
      const response = await submitCameraExtensionConfigFn({ cameraname: id.value, pluginname, configData: { key: 's4Focus', payload: { action: 'aimWide' } } });
      if (response?.toast?.type !== 'success') throw Error('Wide-view command not confirmed');
    };
    const out = await visualAim({
      target: { x, y },
      active: live,
      locate: () => (live() ? client.locate(box) : Promise.resolve(null)),
      reacquire: status.value.zoom ? widen : undefined,
      move: async (action, step) => {
        if (!live()) throw Error('Focus cancelled');
        const response = await submitCameraExtensionConfigFn({
          cameraname: id.value,
          pluginname,
          configData: { key: 's4Focus', payload: { action, step: status.value.variableStep ? step : undefined } },
        });
        if (response?.toast?.type !== 'success') throw Error('not acknowledged');
      },
      report: (value) => {
        if (live()) message.value = t('cameras.s4.' + value);
      },
      marker: (value) => {
        if (live()) currentPosition.value = value;
      },
    });
    if (live()) {
      const result = {
        focused: t('cameras.s4.visual_focused'),
        'no-match': t('cameras.s4.visual_no_match'),
        unverified: t('cameras.s4.visual_unverified'),
        unexpected: t('cameras.s4.visual_unexpected'),
        overshoot: t('cameras.s4.visual_overshoot'),
        limit: t('cameras.s4.visual_limit'),
        cancelled: t('cameras.s4.visual_cancelled'),
      };
      message.value = result[out.outcome];
    }
  } catch {
    if (live()) message.value = t('cameras.s4.command_failed');
  } finally {
    if (current(g)) busy.value = false;
  }
}
async function command(key: 's4Focus' | 's4Hardware', action: string) {
  if (busy.value || !ready.value) return;
  const g = generation;
  busy.value = true;
  message.value = t('cameras.s4.command_pending');
  try {
    const response = await submitCameraExtensionConfigFn({ cameraname: id.value, pluginname, configData: { key, payload: { action } } });
    if (response?.toast?.type !== 'success') throw Error('not acknowledged');
    if (!current(g)) return;
    cancelAim();
    message.value = t('cameras.s4.command_sent');
  } catch {
    if (current(g)) message.value = t('cameras.s4.command_failed');
  } finally {
    if (current(g)) busy.value = false;
  }
}
function openMenu() {
  menu.value = !menu.value;
  if (menu.value && controller) warm(generation, controller.signal);
}
function writable(s: TransformedSensor, property: string) {
  return s.propertySpecs[property]?.writable === true;
}
async function sensorCommand(s: TransformedSensor, property: string, value: unknown) {
  if (busy.value || !writable(s, property)) return;
  const g = generation;
  busy.value = true;
  message.value = t('cameras.s4.command_pending');
  try {
    await api.post('/sensors/' + encodeURIComponent(s.id) + '/command', { property, value });
    if (current(g)) message.value = t('cameras.s4.command_sent');
  } catch {
    if (current(g)) message.value = t('cameras.s4.command_failed');
  } finally {
    if (current(g)) busy.value = false;
  }
}
function confirmSiren(s: TransformedSensor) {
  if (window.confirm(t('cameras.s4.siren_confirm'))) void sensorCommand(s, 'active', true);
}
function confirmGuard(s: TransformedSensor, mode: number) {
  if (window.confirm(t('cameras.s4.guard_confirm'))) void sensorCommand(s, 'targetState', mode);
}
</script>

<template>
  <div v-if="valid && ready" class="relative flex items-center gap-0.5 pointer-events-auto dark-mode" :aria-busy="busy" @pointerdown.stop @click.stop>
    <Button text severity="contrast" v-if="!compact" class="s4-button" :disabled="busy" :aria-label="t('cameras.s4.aim')" @click="openAim">⌖</Button>
    <Button
      text
      severity="contrast"
      v-if="!compact && status.zoom"
      class="s4-button"
      :disabled="busy"
      :aria-label="t('cameras.s4.wide')"
      @click="command('s4Focus', 'wide')"
      >{{ formatNumber(1) }}×</Button
    >
    <Button
      text
      severity="contrast"
      v-if="!compact && status.zoom"
      class="s4-button"
      :disabled="busy"
      :aria-label="t('cameras.s4.tele')"
      @click="command('s4Focus', 'tele')"
      >{{ formatNumber(3) }}×</Button
    >
    <Button text severity="contrast" class="s4-button" :aria-label="t('cameras.s4.title')" :aria-expanded="menu" @click="openMenu">⋯</Button>
    <span v-if="!menu && !aiming && busy" role="status" class="s4-pending">{{ message }}</span>
    <div v-if="menu" class="s4-menu">
      <Button text severity="contrast" class="s4-button" :disabled="busy" @click="openAim">{{ t('cameras.s4.aim') }}</Button>
      <Button text severity="contrast" v-if="status.zoom" class="s4-button" :disabled="busy" @click="command('s4Focus', 'wide')">{{ formatNumber(1) }}×</Button>
      <Button text severity="contrast" v-if="status.zoom" class="s4-button" :disabled="busy" @click="command('s4Focus', 'tele')">{{ formatNumber(3) }}×</Button>
      <Button text severity="contrast" v-if="status.hybridZoom" class="s4-button" :disabled="busy" @click="command('s4Focus', 'hybrid5')">{{ formatNumber(5) }}×</Button>
      <Button text severity="contrast" v-if="status.hybridZoom" class="s4-button" :disabled="busy" @click="command('s4Focus', 'hybrid8')">{{ formatNumber(8) }}×</Button>
      <Button
        text
        severity="contrast"
        v-for="direction in directions"
        :key="direction"
        class="s4-button"
        :disabled="busy"
        :aria-label="t('cameras.s4.' + direction)"
        @click="command('s4Focus', direction)"
      >
        {{ { left: '←', right: '→', up: '↑', down: '↓' }[direction] }}
      </Button>
      <template v-if="hardware.canTrack && !camera?.ptzAutotrack?.enabled">
        <Button text severity="contrast" class="s4-button" :disabled="busy" @click="command('s4Hardware', 'nativeOn')">{{ t('cameras.s4.tracking_on') }}</Button>
        <Button text severity="contrast" class="s4-button" :disabled="busy" @click="command('s4Hardware', 'nativeOff')">{{ t('cameras.s4.tracking_off') }}</Button>
      </template>
      <template v-if="hardware.canSpeed">
        <Button text severity="contrast" v-for="speed in speeds" :key="speed" class="s4-button" :disabled="busy" @click="command('s4Hardware', speed)">
          {{ t('cameras.s4.' + speed) }}
        </Button>
      </template>
      <template v-for="s in sensors" :key="s.id">
        <template v-if="s.type === 'light' && writable(s, 'on')">
          <Button text severity="contrast" class="s4-button" :disabled="busy" @click="sensorCommand(s, 'on', true)">{{ t('cameras.s4.light_on') }}</Button>
          <Button text severity="contrast" class="s4-button" :disabled="busy" @click="sensorCommand(s, 'on', false)">{{ t('cameras.s4.light_off') }}</Button>
          <Button
            text
            severity="contrast"
            v-for="level in [25, 60, 100]"
            v-show="writable(s, 'brightness')"
            :key="level"
            class="s4-button"
            :disabled="busy"
            @click="sensorCommand(s, 'brightness', level)"
          >
            {{ formatPercent(level / 100) }}
          </Button>
        </template>
        <template v-if="s.type === 'siren' && hardware.canSiren && hardware.canStopSiren && writable(s, 'active')">
          <Button text severity="contrast" class="s4-button" :disabled="busy" @click="sensorCommand(s, 'active', false)">{{ t('cameras.s4.siren_stop') }}</Button>
          <Button text severity="contrast" class="s4-button" :disabled="busy" @click="confirmSiren(s)">
            {{ t('cameras.s4.siren') }}
          </Button>
        </template>
        <template v-if="s.type === 'securitySystem' && writable(s, 'targetState')">
          <span>{{ t('cameras.s4.guard') }}</span>
          <Button
            text
            severity="contrast"
            v-for="(mode, index) in ['stay', 'away', 'night', 'disarm']"
            :key="mode"
            class="s4-button"
            :disabled="busy"
            @click="confirmGuard(s, index)"
          >
            {{ t('cameras.s4.' + mode) }}
          </Button>
        </template>
      </template>
      <Button text severity="contrast" v-if="hardware.canMaster" class="s4-button" :disabled="busy" @click="command('s4Hardware', 'lampEnable')">{{
        t('cameras.s4.enable_light')
      }}</Button>
      <span role="status" class="w-full">{{ message }}</span>
    </div>
    <Teleport v-if="aiming && videoBox" :to="videoBox">
      <div class="s4-overlay" :style="overlayStyle">
        <span class="s4-label">{{ t('cameras.s4.fixed') }}</span>
        <span class="s4-label s4-lower">{{ t('cameras.s4.movable') }}</span>
        <div
          ref="area"
          class="s4-target"
          @pointerdown.stop.prevent="down"
          @pointermove.stop.prevent="move"
          @pointerup.stop.prevent="up"
          @pointercancel.stop="cancelPointer"
          @lostpointercapture="cancelPointer"
          @click.stop.prevent
          @touchstart.stop
          @touchmove.stop
          @touchend.stop
        >
          <div class="s4-square" :style="squareStyle"><span class="s4-cross" :style="crossStyle">+</span></div>
          <span v-if="currentPosition" class="s4-current" :style="{ left: currentPosition.x * 100 + '%', top: currentPosition.y * 100 + '%' }" />
        </div>
        <div class="s4-instructions">
          <span role="status">{{ message }}</span><Button text severity="contrast" class="s4-button" @click="cancelAim">{{ t('cameras.s4.cancel') }}</Button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.s4-button {
  border: 0;
  border-radius: 8px;
  color: inherit;
  background: transparent;
  padding: 6px 8px;
  font-size: 12px;
  min-height: 28px;
  white-space: nowrap;
}
.s4-pending {
  position: absolute;
  bottom: 42px;
  right: 0;
  width: max-content;
  max-width: 75vw;
  border-radius: 8px;
  padding: 6px;
  color: var(--surface-0);
  background: var(--surface-900);
  font-size: 12px;
}
.s4-button:disabled {
  opacity: 0.45;
}
.s4-menu {
  position: absolute;
  bottom: 38px;
  right: 0;
  z-index: 30;
  width: min(285px, 75vw);
  max-height: 50vh;
  overflow: auto;
  background: var(--surface-900);
  border: 1px solid var(--surface-700);
  padding: 8px;
  border-radius: 8px;
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
  color: var(--surface-0);
  font-size: 12px;
}
.s4-overlay {
  position: absolute;
  z-index: 20;
  pointer-events: none;
  overflow: hidden;
  color: white;
  font-size: 12px;
}
.s4-label {
  position: absolute;
  top: 8px;
  left: 8px;
  background: #111b;
  padding: 4px 6px;
  border-radius: 5px;
  z-index: 1;
}
.s4-lower {
  top: calc(50% + 8px);
}
.s4-target {
  position: absolute;
  inset: 0 0 50% 0;
  pointer-events: auto;
  touch-action: none;
  cursor: crosshair;
}
.s4-square {
  position: absolute;
  top: 0;
  left: 0;
  border: 2px solid var(--p-yellow-300, #fddd67);
  box-sizing: border-box;
  pointer-events: none;
  will-change: transform;
}
.s4-current {
  position: absolute;
  width: 10px;
  height: 10px;
  border: 2px solid white;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.s4-cross {
  position: absolute;
  color: var(--p-yellow-300, #fddd67);
  transform: translate(-50%, -50%);
}
.s4-instructions {
  position: absolute;
  top: calc(50% + 32px);
  left: 8px;
  right: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  background: #111c;
  border-radius: 8px;
  padding: 6px;
  pointer-events: auto;
}
</style>
