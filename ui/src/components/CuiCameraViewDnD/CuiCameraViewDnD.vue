<template>
  <DndProvider :backend="isTouch ? TouchBackend : HTML5Backend" :options="isTouch ? { enableMouseEvents: true } : undefined">
    <div class="w-full h-full flex flex-row">
      <div
        ref="viewRef"
        class="view-container w-full flex flex-col min-w-0 overflow-y-auto items-center"
        :class="{ 'px-2': editMode && lgBreakpoint, 'fixed-grid-editor': editMode && fixedGrid }"
        :style="isFullscreen ? { paddingBottom: fullscreenInsetBottom } : undefined"
      >
        <template v-if="isFullscreen">
          <div class="cui-fs-actions">
            <slot name="fullscreen-actions" />
            <Button severity="secondary" rounded class="cui-fs-button" :aria-label="$t('components.form.tooltip.fullscreen_off')" @click="toggleFs">
              <template #icon>
                <i-mingcute:fullscreen-exit-fill class="w-5 h-5" />
              </template>
            </Button>
          </div>
          <slot name="fullscreen" />
        </template>

        <div v-if="expandedIdx !== undefined" class="w-full aspect-video relative my-auto" :style="{ maxWidth: `${maxWidth}px` }">
          <ViewDnDCard
            ref="fsCardRef"
            :class="[
              'w-full h-full',
              {
                'card-expanded': fullScreenCard !== undefined,
                'card-collapsing': collapsingCard !== undefined,
              },
            ]"
            :camera="cards[expandedIdx]?.lastDroppedCamera"
            :cameras
            :dropped-cameras
            mode="normal"
            :index="expandedIdx"
            :camera-card-props="{
              ...activeCameraCardProps(cards[expandedIdx]?.lastDroppedCamera),
              expanded: true,
              detectionIndicatorOverlay: false,
              detectionIconsOverlay: false,
            }"
            :camera-card-models
            @expand="(camera: DBCamera, expanded: boolean) => toggleFullScreenCard(camera, expandedIdx!, expanded)"
            @fullscreen="(camera: DBCamera, active: boolean) => emit('fullscreen', camera, active)"
          />
        </div>

        <div v-if="editMode && !lgBreakpoint" class="w-full p-2">
          <Button :label="$t('views.camview.change_grid_size')" @click="emit('changeViewSize')" />
        </div>

        <div
          v-show="expandedIdx === undefined"
          ref="wrapperRef"
          class="w-full relative my-auto"
          :class="{ 'aspect-video': !fixedGrid && !smBreakpoint }"
          :style="wrapperStyle"
        >
          <p v-if="fixedRearrange" class="fixed-rearrange-help">{{ $t('views.camview.grid_rearrange_help') }}</p>
          <div
            ref="gridRef"
            class="w-full"
            :class="fixedGrid ? 'fixed-camera-grid' : 'grid-stack camview-grid h-full'"
            :style="fixedGrid ? { gridTemplateColumns: `repeat(${displayColumns}, minmax(0, 1fr))` } : undefined"
          >
            <div
              v-for="{ card, index: idx } in visibleCards"
              :key="idx"
              :class="fixedGrid ? 'fixed-camera-slot' : 'grid-stack-item'"
              :gs-id="fixedGrid ? undefined : String(idx)"
              :gs-x="fixedGrid ? undefined : getWidgetPos(idx).x"
              :gs-y="fixedGrid ? undefined : getWidgetPos(idx).y"
              :gs-w="fixedGrid ? undefined : getWidgetPos(idx).w"
              :gs-h="fixedGrid ? undefined : getWidgetPos(idx).h"
            >
              <div :class="fixedGrid ? 'size-full' : 'grid-stack-item-content'">
                <ViewDnDCard
                  v-if="!fixedGrid || editMode || card.lastDroppedCamera"
                  ref="cardRefs"
                  :camera="card.lastDroppedCamera"
                  :cameras
                  :dropped-cameras
                  :mode="currentMode"
                  :index="idx"
                  :camera-card-props="{ ...activeCameraCardProps(card.lastDroppedCamera), expanded: expandedIdx === idx }"
                  :camera-card-models="gridCameraCardModels"
                  :on-drop="(camera: DBCamera) => emit('drop', idx, camera)"
                  @expand="(camera: DBCamera, expanded: boolean) => toggleFullScreenCard(camera, idx, expanded)"
                  @fullscreen="(camera: DBCamera, active: boolean) => emit('fullscreen', camera, active)"
                  @drop="(camera: DBCamera) => emit('drop', idx, camera)"
                  @remove="(camera: DBCamera) => emit('remove', camera)"
                />

                <button
                  v-if="fixedRearrange"
                  type="button"
                  class="fixed-slot-target"
                  :aria-pressed="selectedSlot === idx"
                  :aria-label="`${$t('views.camview.grid_slot', { slot: idx + 1 })} · ${card.lastDroppedCamera?.name ?? $t('views.camview.empty_slot')}`"
                  :draggable="Boolean(card.lastDroppedCamera)"
                  @click="selectSlot(idx, Boolean(card.lastDroppedCamera))"
                  @dragstart="startSlotDrag($event, idx)"
                  @dragend="draggedSlot = undefined"
                  @dragover="allowSlotDrop"
                  @drop.prevent="dropSlot(idx)"
                  @keydown.esc.stop="selectedSlot = undefined"
                >
                  <span>{{ idx + 1 }}</span>
                </button>

                <div
                  v-if="resizingIdx === idx"
                  class="absolute top-2 left-2 z-20 px-2 py-1 rounded-lg bg-black/75 text-white text-xs tabular-nums pointer-events-none select-none"
                >
                  {{ resizeSize.w }} &times; {{ resizeSize.h }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ViewDnDSidebar
        v-if="editMode && lgBreakpoint"
        :cameras
        :dropped-cameras
        :title
        class="view-box shadow-xl shrink-0"
        :class="{ 'fixed-grid-editor': fixedGrid }"
        :style="{ 'margin-right': editMode ? '0px' : `-${SIDEBAR_WIDTH}px` }"
        @change-view-size="emit('changeViewSize')"
      />
    </div>
  </DndProvider>
</template>

<script setup lang="ts">
import { CAMVIEW_GRID_MAX_DIMENSION, CAMVIEW_MAX_SLOTS } from '@shared/types';
import { GridStack } from 'gridstack';
import 'gridstack/dist/gridstack.min.css';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { TouchBackend } from 'react-dnd-touch-backend';
import { DndProvider } from 'vue3-dnd';

import { CUI_CAMERA_VIEW_DND_DEFAULTS, DEFAULT_LAYOUTS, SIDEBAR_WIDTH, VIEW_GRID_INFO } from './types.js';

import type { VideoStreamingMode } from '@camera.ui/browser';
import type { StreamingRole } from '@camera.ui/sdk';
import type { DBCamera, DBCamviewLayoutCamera } from '@shared/types';
import type { CuiCameraViewDnDEmits, CuiCameraViewDnDProps, GsLayoutItem } from './types.js';
import type ViewDnDCard from './ViewDnDCard.vue';

const props = withDefaults(defineProps<CuiCameraViewDnDProps>(), CUI_CAMERA_VIEW_DND_DEFAULTS);

const emit = defineEmits<CuiCameraViewDnDEmits>();

const { isTouch } = useSharedCuiUserAgent();
const { smBreakpoint, lgBreakpoint } = useSharedCuiBreakpoint();

const { editMode, rearrangeMode, viewSize, cards, cameraCardProps } = toRefs(props);

const viewRef = useTemplateRef('viewRef');
const wrapperRef = useTemplateRef<HTMLDivElement>('wrapperRef');
const gridRef = useTemplateRef<HTMLDivElement>('gridRef');
const cardRefs = useTemplateRef<InstanceType<typeof ViewDnDCard>[]>('cardRefs');
const fsCardRef = useTemplateRef<InstanceType<typeof ViewDnDCard>>('fsCardRef');
const fullScreenCard = ref<number>();
const collapsingCard = ref<number>();

let gsInstance: GridStack | null = null;

const resizingIdx = ref<number>();
const resizeSize = ref({ w: 0, h: 0 });

const { isFullscreen, toggle: toggleFs } = useCuiFullscreen(viewRef, { mode: 'scroll' });
const viewBounds = useElementSize(viewRef);
const wrapperSize = useElementSize(wrapperRef);

const currentMode = computed<'normal' | 'edit' | 'rearrange'>(() => {
  if (editMode.value) return 'edit';
  if (rearrangeMode.value) return 'rearrange';
  return 'normal';
});

const fixedGrid = computed(() =>
  viewSize.value === CAMVIEW_MAX_SLOTS
    ? (props.grid ?? { rows: CAMVIEW_GRID_MAX_DIMENSION, columns: CAMVIEW_GRID_MAX_DIMENSION })
    : undefined,
);
const fixedRearrange = computed(() => Boolean(fixedGrid.value && currentMode.value === 'rearrange'));
const selectedSlot = ref<number>();
const draggedSlot = ref<number>();

watch(fixedRearrange, () => {
  selectedSlot.value = undefined;
  draggedSlot.value = undefined;
});

function selectSlot(index: number, occupied: boolean): void {
  if (selectedSlot.value !== undefined) {
    if (selectedSlot.value !== index) emit('swapSlots', selectedSlot.value, index);
    selectedSlot.value = undefined;
  } else if (occupied) {
    selectedSlot.value = index;
  }
}

function startSlotDrag(event: DragEvent, index: number): void {
  if (!event.dataTransfer) return;
  draggedSlot.value = index;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', String(index));
}

function allowSlotDrop(event: DragEvent): void {
  if (draggedSlot.value === undefined || !event.dataTransfer) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
}

function dropSlot(index: number): void {
  if (draggedSlot.value === undefined) return;
  emit('swapSlots', draggedSlot.value, index);
  draggedSlot.value = undefined;
  selectedSlot.value = undefined;
}

const displayColumns = computed(() => {
  const columns = fixedGrid.value?.columns ?? 1;
  return smBreakpoint.value || (viewBounds.width.value > 0 && viewBounds.width.value < 520) ? Math.min(columns, 2) : columns;
});
const wrapperStyle = computed(() => {
  if (!fixedGrid.value) return smBreakpoint.value ? undefined : { maxWidth: `${maxWidth.value}px` };
  if (displayColumns.value !== fixedGrid.value.columns || smBreakpoint.value) return;
  const aspect = (displayColumns.value * 16) / (fixedGrid.value.rows * 9);
  return { maxWidth: `${Math.max(0, viewBounds.height.value - 16) * aspect}px` };
});
const gridCameraCardModels = computed(() => ({
  ...props.cameraCardModels,
  activityMode: props.cameraCardModels?.activityMode ?? (fixedGrid.value ? 'activity' : undefined),
}));

const visibleCards = computed(() =>
  cards.value.map((card, index) => ({ card, index })).filter(({ card }) => fixedGrid.value || currentMode.value === 'edit' || card.lastDroppedCamera !== undefined),
);

const expandedIdx = computed(() => fullScreenCard.value ?? collapsingCard.value);

const activeCameraCardProps = computed(() => {
  return (camera: DBCamera | undefined) => {
    const p = { ...toRaw(cameraCardProps.value) };
    if (camera) p.routerLink = `/cameras/${encodeURIComponent(camera.name)}`;
    return p;
  };
});

const maxWidth = computed(() => (viewBounds.height.value - 16) * (16 / 9));

const droppedCameras = computed<DBCamera[]>(() => {
  return cards.value.filter((c) => c.lastDroppedCamera).map((c) => c.lastDroppedCamera!);
});

const shownCards = computed(() => {
  if (fullScreenCard.value === undefined) return cardRefs.value ?? [];
  return fsCardRef.value ? [fsCardRef.value] : [];
});

const micActive = computed(() => shownCards.value.some((card) => card.micActive));
const micAvailable = computed(() => shownCards.value.some((card) => card.micAvailable));

function getWidgetPos(idx: number): GsLayoutItem {
  const card = cards.value[idx];
  if (smBreakpoint.value) {
    return { x: 0, y: card?.y ?? idx, w: 1, h: 1 };
  }
  const defaults = DEFAULT_LAYOUTS[viewSize.value]?.[idx];
  return {
    x: card?.x ?? defaults?.x ?? 0,
    y: card?.y ?? defaults?.y ?? 0,
    w: card?.colSpan ?? defaults?.w ?? 1,
    h: card?.rowSpan ?? defaults?.h ?? 1,
  };
}

function emitRearrange(): void {
  if (!gsInstance) return;

  const layoutCameras: DBCamviewLayoutCamera[] = [];
  for (const el of gsInstance.getGridItems()) {
    const node = (el as any).gridstackNode;
    if (!node) continue;
    const idx = parseInt(node.id as string);
    const card = cards.value[idx];
    if (!card?.lastDroppedCamera) continue;

    layoutCameras.push({
      index: idx,
      cameraId: card.lastDroppedCamera._id,
      colSpan: node.w,
      rowSpan: node.h,
      x: node.x,
      y: node.y,
    });
  }

  emit('rearrange', layoutCameras);
}

function onGridChange(): void {
  if (currentMode.value !== 'rearrange') return;
  emitRearrange();
}

function trackResize(el: Element): void {
  const idx = parseInt((el as any).gridstackNode?.id ?? '');
  if (Number.isNaN(idx)) return;
  const rect = el.getBoundingClientRect();
  resizingIdx.value = idx;
  resizeSize.value = { w: Math.round(rect.width), h: Math.round(rect.height) };
}

function initGrid(): void {
  if (!gridRef.value || fixedGrid.value) return;
  const info = VIEW_GRID_INFO[viewSize.value];
  if (!info) return;

  const isMobile = smBreakpoint.value;
  const cols = isMobile ? 1 : info.cols;
  const rows = isMobile ? visibleCards.value.length : info.rows;
  const wrapper = wrapperRef.value;
  const wrapperW = wrapper?.clientWidth ?? 0;
  const cellH = isMobile ? (wrapperW * 9) / 16 : wrapperW > 0 ? (wrapperW * 9) / 16 / info.rows : 60;
  const isRearrange = currentMode.value === 'rearrange';

  gsInstance = GridStack.init(
    {
      column: cols,
      minRow: rows,
      cellHeight: cellH,
      margin: isRearrange ? 3 : 1,
      mode: isMobile ? 'top' : 'float',
      animate: false,
      staticGrid: !isRearrange,
      resizable: isMobile ? { handles: '' } : { handles: 'se' },
      disableResize: isMobile,
      alwaysShowResizeHandle: !isMobile,
    },
    gridRef.value,
  );

  if (!gsInstance) return;

  gsInstance.on('change', onGridChange);
  gsInstance.on('resizestart', (_event, el) => trackResize(el));
  gsInstance.on('resize', (_event, el) => trackResize(el));
  gsInstance.on('resizestop', () => {
    resizingIdx.value = undefined;
  });

  // after the first paint, or the items slide in on load
  requestAnimationFrame(() => gsInstance?.setAnimation(true));
}

function destroyGrid(): void {
  if (!gsInstance) return;
  resizingIdx.value = undefined;
  gsInstance.offAll();
  gsInstance.destroy(false);
  gsInstance = null;
}

function expandCameraById(cameraId: string): void {
  const idx = cards.value.findIndex((c) => c.lastDroppedCamera?._id === cameraId);
  if (idx === -1 || fullScreenCard.value === idx) return;
  const camera = cards.value[idx].lastDroppedCamera!;
  collapsingCard.value = undefined;
  fullScreenCard.value = idx;
  emit('expand', camera, true);
}

function toggleFullScreenCard(camera: DBCamera, index: number, expanded: boolean): void {
  if (!expanded) {
    collapsingCard.value = index;
    fullScreenCard.value = undefined;
    setTimeout(() => {
      collapsingCard.value = undefined;
    }, 250);
  } else {
    fullScreenCard.value = index;
  }
  emit('expand', camera, expanded);
}

async function toggleFullscreen(): Promise<void> {
  await toggleFs();
}

function toggleShownPlayerMute(state?: boolean): void {
  for (const child of shownCards.value) child.togglePlayerMute(state);
}

async function toggleShownPlayerMicrophone(state?: boolean, enableSpeaker?: boolean): Promise<void> {
  await Promise.allSettled(shownCards.value.map((c) => c.toggleMicrophone(state, enableSpeaker)));
}

async function toggleShownPlayerSourceRole(state?: StreamingRole): Promise<void> {
  await Promise.allSettled(shownCards.value.map((c) => c.togglePlayerSourceRole(state)));
}

async function toggleShownPlayerStreamingMode(state?: VideoStreamingMode): Promise<void> {
  await Promise.allSettled(shownCards.value.map((c) => c.togglePlayerStreamingMode(state)));
}

function toggleAllPlayerBbox(state?: boolean): void {
  for (const child of cardRefs.value || []) child.togglePlayerBbox(state);
}

function toggleAllPip(state?: boolean): void {
  for (const child of cardRefs.value || []) child.togglePip(state);
}

function compactGrid(): void {
  if (!gsInstance) return;
  gsInstance.compact();
  emitRearrange();
}

function fitAspectRatios(): void {
  if (!gsInstance) return;

  const info = VIEW_GRID_INFO[viewSize.value];
  if (!info) return;
  const totalCols = info.cols;

  type CardEntry = { idx: number; el: HTMLElement; cellRatio: number };
  const entries: CardEntry[] = [];

  for (const el of gsInstance.getGridItems()) {
    const node = (el as any).gridstackNode;
    if (!node) continue;
    const idx = parseInt(node.id as string);
    const camera = cards.value[idx]?.lastDroppedCamera;
    const aspectStr = camera?.interfaceSettings?.aspectRatio || '16:9';
    const [rw, rh] = aspectStr.split(':').map(Number);
    entries.push({ idx, el, cellRatio: (rw / rh) * (9 / 16) });
  }

  if (!entries.length) return;

  const totalRows = info.rows;

  type PackedRow = { row: CardEntry[]; ratioSum: number; rowH: number; filled: boolean };
  function pack(targetH: number): { rows: PackedRow[]; totalH: number } {
    const rows: PackedRow[] = [];
    let totalH = 0;
    let k = 0;
    while (k < entries.length) {
      const row: CardEntry[] = [];
      let ratioSum = 0;
      let filled = false;
      while (k < entries.length) {
        const next = entries[k].cellRatio;
        if (targetH * (ratioSum + next) > totalCols && row.length > 0) {
          filled = true;
          break;
        }
        row.push(entries[k]);
        ratioSum += next;
        k++;
      }
      const rowH = filled ? totalCols / ratioSum : targetH;
      rows.push({ row, ratioSum, rowH, filled });
      totalH += rowH;
    }
    return { rows, totalH };
  }

  let lo = 0.25;
  let hi = totalRows;
  let best = lo;
  for (let iter = 0; iter < 40; iter++) {
    const mid = (lo + hi) / 2;
    if (pack(mid).totalH <= totalRows) {
      best = mid;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const { rows } = pack(best);

  const naturalSum = rows.reduce((a, r) => a + r.rowH, 0) || 1;
  const vScale = naturalSum > totalRows ? totalRows / naturalSum : 1;
  const rowHeights = rows.map((r) => r.rowH * vScale);
  const scaledSum = rowHeights.reduce((a, b) => a + b, 0);

  const positions = new Map<number, { x: number; y: number; w: number; h: number }>();
  let prevY = Math.max(0, Math.round((totalRows - scaledSum) / 2));
  let yFloat = prevY;
  for (let r = 0; r < rows.length; r++) {
    yFloat += rowHeights[r];
    const yEnd = Math.min(totalRows, Math.round(yFloat));
    const rowH = Math.max(1, yEnd - prevY);
    const { row, ratioSum, filled } = rows[r];

    if (filled) {
      let x = 0;
      for (let j = 0; j < row.length; j++) {
        const w = j === row.length - 1 ? Math.max(1, totalCols - x) : Math.max(1, Math.round((row[j].cellRatio / ratioSum) * totalCols));
        positions.set(row[j].idx, { x, y: prevY, w, h: rowH });
        x += w;
      }
    } else {
      const widths = row.map((c) => Math.max(1, Math.round(c.cellRatio * rowH)));
      const rowWidth = widths.reduce((a, b) => a + b, 0);
      let x = Math.max(0, Math.round((totalCols - rowWidth) / 2));
      for (let j = 0; j < row.length; j++) {
        positions.set(row[j].idx, { x, y: prevY, w: widths[j], h: rowH });
        x += widths[j];
      }
    }
    prevY = yEnd;
  }

  gsInstance.batchUpdate();
  for (const [idx, pos] of positions) {
    const entry = entries.find((e) => e.idx === idx);
    if (entry) gsInstance!.update(entry.el, pos);
  }
  gsInstance.batchUpdate(false);
  emitRearrange();
}

watch(
  [viewSize, () => visibleCards.value.map(({ index }) => index).join(','), smBreakpoint],
  () => {
    destroyGrid();
    nextTick(() => initGrid());
  },
  { immediate: false },
);

watch(currentMode, (mode) => {
  if (!gsInstance) return;
  const isRearrange = mode === 'rearrange';
  gsInstance.setStatic(!isRearrange);
  gsInstance.margin(isRearrange ? 3 : 1);
});

watch(
  () => wrapperSize.width.value,
  (w) => {
    if (!gsInstance || w <= 0) return;
    gsInstance.setAnimation(false);
    if (smBreakpoint.value) {
      gsInstance.cellHeight((w * 9) / 16);
    } else {
      const rows = VIEW_GRID_INFO[viewSize.value]?.rows ?? 1;
      gsInstance.cellHeight((w * 9) / 16 / rows);
    }
    requestAnimationFrame(() => gsInstance?.setAnimation(true));
  },
);

onMounted(() => {
  nextTick(() => initGrid());
});

onBeforeUnmount(() => {
  destroyGrid();
});

defineExpose({
  micActive,
  micAvailable,
  expandCameraById,
  toggleFullscreen,
  toggleShownPlayerMute,
  toggleShownPlayerMicrophone,
  toggleShownPlayerSourceRole,
  toggleShownPlayerStreamingMode,
  toggleAllPlayerBbox,
  toggleAllPip,
  compactGrid,
  fitAspectRatios,
  isFullscreen,
});
</script>

<style scoped>
.view-container {
  width: 100%;
  height: 100%;
  transition: padding 0.2s ease-in-out;
}

.fixed-camera-grid {
  display: grid;
  gap: 1px;
}

.fixed-camera-slot {
  position: relative;
  min-width: 0;
  aspect-ratio: 16 / 9;
  background: #111;
}

.fixed-rearrange-help {
  padding: 0.375rem 0.5rem;
  background: #111;
  color: #fff;
  font-size: 0.875rem;
}

.fixed-slot-target {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: flex-start;
  justify-content: flex-start;
  padding: 0.25rem;
  border: 1px solid #ffffff60;
  cursor: pointer;
  color: #fff;
}

.fixed-slot-target[draggable='true'] {
  cursor: grab;
}

.fixed-slot-target span {
  padding-inline: 0.3rem;
  border-radius: 4px;
  background: #111;
  font-size: 0.75rem;
}

.fixed-slot-target:hover,
.fixed-slot-target:focus-visible,
.fixed-slot-target[aria-pressed='true'] {
  outline: 2px solid #fff;
  outline-offset: -2px;
}

.fixed-grid-editor {
  --camview-edit-slot-background: var(--p-select-background);
  --camview-edit-slot-hover: var(--p-content-hover-background);
  background: var(--ground-background);
  color: var(--text-color);
}

.fixed-grid-editor .fixed-camera-grid {
  gap: 4px;
}

.fixed-grid-editor .fixed-camera-slot {
  background: var(--ground-background);
  outline: 1px solid var(--p-select-border-color);
  outline-offset: -1px;
}

.cui-fs-actions {
  position: fixed;
  top: calc(var(--safe-area-inset-top) + 12px);
  right: calc(var(--safe-area-inset-right) + 12px);
  z-index: 2147483647;
  display: flex;
  gap: 8px;
}

.cui-fs-button,
:slotted(.cui-fs-button) {
  width: 40px;
  height: 40px;
  background: rgba(0, 0, 0, 0.55) !important;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: white !important;
  border: 1px solid rgba(255, 255, 255, 0.15) !important;
  opacity: 0.85;
  transition: opacity 0.15s ease;
}

.cui-fs-button:hover,
.cui-fs-button:focus,
:slotted(.cui-fs-button:hover),
:slotted(.cui-fs-button:focus) {
  opacity: 1;
}

.view-box {
  margin-right: -400px;
  transition: 0.2s all ease-in-out;
}

.card-expanded {
  animation: card-expand 0.25s ease-out;
}

@keyframes card-expand {
  from {
    transform: scale(0.9);
    opacity: 0.8;
  }

  to {
    transform: scale(1);
    opacity: 1;
  }
}

.card-collapsing {
  animation: card-collapse 0.25s ease-out forwards;
}

@keyframes card-collapse {
  from {
    transform: scale(1);
    opacity: 1;
  }

  to {
    transform: scale(0.9);
    opacity: 0;
  }
}
</style>

<style>
.camview-grid > .grid-stack-item > .grid-stack-item-content {
  overflow: hidden;
  background: #000;
  border: 2px solid transparent;
  transition:
    top 0.25s ease,
    right 0.25s ease,
    bottom 0.25s ease,
    left 0.25s ease,
    border-radius 0.25s ease;
}

.camview-grid > .grid-stack-placeholder > .placeholder-content {
  border: 2px dashed rgba(223, 42, 76, 0.6) !important;
  background: rgba(223, 42, 76, 0.08) !important;
  border-radius: 8px;
}

.camview-grid:not(.grid-stack-static) > .grid-stack-item:not(.ui-resizable-disabled) > .ui-resizable-se {
  display: block !important;
  width: 24px !important;
  height: 24px !important;
  background: linear-gradient(135deg, transparent 50%, rgba(223, 42, 76, 0.6) 50%) !important;
  transform: none !important;
  border-radius: 0 0 8px 0;
  opacity: 0;
  transition: opacity 0.15s;
  z-index: 10;
}

.camview-grid:not(.grid-stack-static) > .grid-stack-item:hover > .ui-resizable-se {
  opacity: 1;
}

:root:not(.cui-hover) .camview-grid:not(.grid-stack-static) > .grid-stack-item > .ui-resizable-se {
  opacity: 1;
}

.camview-grid:not(.grid-stack-static) > .grid-stack-item > .grid-stack-item-content {
  border-radius: 12px;
  border: 2px solid rgba(255, 255, 255, 0.2);
  animation: rearrange-border-pulse 0.5s ease-out;
  transition:
    top 0.25s ease,
    right 0.25s ease,
    bottom 0.25s ease,
    left 0.25s ease,
    border-radius 0.25s ease,
    border-color 0.15s;
}

@keyframes rearrange-border-pulse {
  0% {
    border-color: transparent;
  }

  35% {
    border-color: rgba(223, 42, 76, 0.7);
  }

  100% {
    border-color: rgba(255, 255, 255, 0.2);
  }
}

.camview-grid:not(.grid-stack-static) > .grid-stack-item:hover > .grid-stack-item-content {
  border-color: rgba(223, 42, 76, 0.5);
}

.camview-grid > .grid-stack-item.ui-draggable-dragging > .grid-stack-item-content {
  border-color: rgba(223, 42, 76, 0.8);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
}
</style>
