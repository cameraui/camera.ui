<template>
  <div ref="rootRef" class="w-full h-full flex flex-row">
    <div
      ref="viewRef"
      class="view-container w-full flex flex-col min-w-0 overflow-y-auto items-center"
      :class="{ 'px-2': editMode && lgBreakpoint }"
      :style="{ paddingBottom: isFullscreen ? fullscreenInsetBottom : scrollEnd }"
    >
      <template v-if="isFullscreen">
        <div class="cui-fs-actions">
          <slot name="fullscreen-actions" />
          <Button severity="secondary" rounded class="cui-fs-button" :aria-label="$t('common.action.fullscreen_off')" @click="toggleFs">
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
          v-model:shown="shown[expandedIdx!]"
          :camera="cards[expandedIdx]?.lastDroppedCamera"
          :activity-mode="cards[expandedIdx]?.activityMode"
          :group="cards[expandedIdx]?.group"
          :cameras
          :dropped-cameras
          mode="normal"
          :camera-card-props="{
            ...activeCameraCardProps(shownOf(expandedIdx!)),
            expanded: true,
            detectionIndicatorOverlay: false,
            detectionIconsOverlay: false,
          }"
          :camera-card-models
          @expand="(camera: DBCamera, expanded: boolean) => toggleFullScreenCard(camera, expandedIdx!, expanded)"
          @fullscreen="(camera: DBCamera, active: boolean) => emit('fullscreen', camera, active)"
        />
      </div>

      <div
        v-show="expandedIdx === undefined"
        ref="wrapperRef"
        class="w-full relative my-auto"
        :class="smBreakpoint ? 'h-auto' : 'aspect-video'"
        :style="smBreakpoint ? undefined : { maxWidth: `${maxWidth}px` }"
      >
        <div ref="gridRef" class="grid-stack camview-grid w-full h-full" @pointerdown.capture="resizeByTouch" @touchstart.capture="keepHandleTouch">
          <div
            v-for="{ card, index: idx } in visibleCards"
            :key="idx"
            class="grid-stack-item"
            :gs-id="String(idx)"
            :gs-x="getWidgetPos(idx).x"
            :gs-y="getWidgetPos(idx).y"
            :gs-w="getWidgetPos(idx).w"
            :gs-h="getWidgetPos(idx).h"
          >
            <div class="grid-stack-item-content" :class="{ 'camview-empty': currentMode === 'edit' && !card.lastDroppedCamera }">
              <ViewDnDCard
                ref="cardRefs"
                v-model:shown="shown[idx]"
                :camera="card.lastDroppedCamera"
                :activity-mode="card.activityMode"
                :snapshot-interval="card.snapshotInterval"
                :group="card.group"
                :rotate="card.rotate"
                :follow="card.follow"
                :activity
                :hold-group="holdGroups"
                :selecting
                :selected="Boolean(card.lastDroppedCamera && selectedIds?.has(card.lastDroppedCamera._id))"
                :cameras
                :dropped-cameras
                :mode="currentMode"
                :camera-card-props="{ ...activeCameraCardProps(shownOf(idx)), expanded: expandedIdx === idx }"
                :camera-card-models
                @expand="(camera: DBCamera, expanded: boolean) => toggleFullScreenCard(camera, idx, expanded)"
                @fullscreen="(camera: DBCamera, active: boolean) => emit('fullscreen', camera, active)"
                @drop="(camera: DBCamera) => emit('drop', idx, camera)"
                @remove-place="emit('removePlace', idx)"
                @update="(patch: TilePatch) => emit('update', idx, patch)"
                @select="emit('select', card.lastDroppedCamera!)"
                @remove="(camera: DBCamera) => emit('remove', camera)"
              />

              <div
                v-if="resizingIdx === idx"
                class="absolute top-2 left-2 z-20 px-2 py-1 rounded-lg bg-black/75 text-white text-xs tabular-nums pointer-events-none select-none"
              >
                {{ resizeSize.w }} &times; {{ resizeSize.h }}
              </div>
            </div>
          </div>
        </div>
        <div v-if="spotBox" class="camview-spot" :style="spotBox" />
      </div>
    </div>

    <ViewDnDPanel
      v-if="editMode"
      v-model="panelOpen"
      :cameras
      :dropped-cameras
      :can-fill
      :can-add-place="visibleCards.length < MAX_VIEW_TILES"
      :floating="!phoneBreakpoint"
      :right="panelRight"
      :top="rootTop"
      @change-view-size="emit('changeViewSize')"
      @fit-aspect="fitAspectRatios"
      @drag-start="dragIn"
      @drag-end="dragInEnd"
      @fill="emit('fill')"
      @clear="emit('clear')"
      @add="(camera: DBCamera) => emit('add', camera)"
      @add-place="emit('addPlace')"
    />
  </div>
</template>

<script setup lang="ts">
import { useAllSensors } from '@camera.ui/browser';
import { GridStack } from 'gridstack';
import 'gridstack/dist/gridstack.min.css';

import { inPrivacy } from '@/common/cameraPrivacy.js';
import { finishOnPointerUp, keepHandleTouch, resizeByTouch } from '@/common/gridstackDrag.js';
import { cameraActivity } from '@/components/CuiFloorplan/utils.js';

import { frameOf, tileCameras } from './tiles.js';
import { CUI_CAMERA_VIEW_DND_DEFAULTS, GRID_SCALE, MAX_VIEW_TILES, VIEW_GRID_INFO } from './types.js';
import { useTileDrag } from './useTileDrag.js';

import type { VideoStreamingMode } from '@camera.ui/browser';
import type { StreamingRole } from '@camera.ui/sdk';
import type { CamviewTileFrame, DBCamera, DBCamviewLayoutCamera } from '@shared/types';
import type { CuiCameraViewDnDEmits, CuiCameraViewDnDProps, GsLayoutItem, TilePatch } from './types.js';
import type ViewDnDCard from './ViewDnDCard.vue';

const props = withDefaults(defineProps<CuiCameraViewDnDProps>(), CUI_CAMERA_VIEW_DND_DEFAULTS);

const emit = defineEmits<CuiCameraViewDnDEmits>();
const panelOpen = defineModel<boolean>('panel', { default: false });

const { smBreakpoint, lgBreakpoint, phoneBreakpoint } = useSharedCuiBreakpoint();
const { width: windowWidth } = useSharedWindowSize();

const { editMode, rearrangeMode, viewSize, cards, cameraCardProps } = toRefs(props);

const rootRef = useTemplateRef('rootRef');
const viewRef = useTemplateRef('viewRef');
const { y: scrollY } = useScroll(viewRef, { throttle: 100 });
const wrapperRef = useTemplateRef<HTMLDivElement>('wrapperRef');
const gridRef = useTemplateRef<HTMLDivElement>('gridRef');
const cardRefs = useTemplateRef<InstanceType<typeof ViewDnDCard>[]>('cardRefs');
const fsCardRef = useTemplateRef<InstanceType<typeof ViewDnDCard>>('fsCardRef');
const fullScreenCard = ref<number>();
const collapsingCard = ref<number>();
const shown = ref<Record<number, string>>({});

let gsInstance: GridStack | null = null;
let afterInit: (() => void) | undefined;
let rebuildPending = false;
let gridScrollTop = 0;
let returnTop = useReturnPlace(() => (expandedIdx.value === undefined ? viewRef.value?.scrollTop : gridScrollTop));

const resizingIdx = ref<number>();
const resizeSize = ref({ w: 0, h: 0 });

const { isFullscreen, toggle: toggleFs } = useCuiFullscreen(viewRef, { mode: 'scroll' });
const viewBounds = useElementSize(viewRef);
const { right: rootRight, top: rootTop } = useElementBounding(rootRef);
const panelRight = computed(() => windowWidth.value - rootRight.value);
const wrapperSize = useElementSize(wrapperRef);

const currentMode = computed<'normal' | 'edit' | 'rearrange'>(() => {
  if (editMode.value) return 'edit';
  if (rearrangeMode.value) return 'rearrange';
  return 'normal';
});

const visibleCards = computed(() =>
  cards.value.map((card, index) => ({ card, index })).filter(({ card }) => (currentMode.value === 'edit' ? !card.removed : card.lastDroppedCamera !== undefined)),
);

const gridInfo = computed(() => VIEW_GRID_INFO[viewSize.value] ?? { cols: GRID_SCALE, rows: GRID_SCALE });
const gridFrames = computed<CamviewTileFrame[]>(() => visibleCards.value.map(({ card, index }) => ({ index, ...frameOf(card) })));
const gridRows = computed(() => Math.max(gridInfo.value.rows, ...gridFrames.value.map((frame) => frame.y + frame.h)));
const frameKey = computed(() => gridFrames.value.map((frame) => `${frame.index}:${frame.x},${frame.y},${frame.w},${frame.h}`).join('|'));

const expandedIdx = computed(() => fullScreenCard.value ?? collapsingCard.value);

const { spot, install, dragIn, dragInEnd } = useTileDrag(() => gsInstance, {
  enabled: () => currentMode.value === 'edit' && !props.selecting,
  freeSpots: () => !smBreakpoint.value,
  rows: () => gridRows.value,
  onArrange: (layout) =>
    emit(
      'layout',
      gridFrames.value.map((entry) => ({ ...entry, ...layout.get(String(entry.index)) })),
    ),
  onDrop: (idx, camera) => emit('drop', idx, camera),
  onAdd: (frame, camera) => {
    if (camera) emit('add', camera, frame);
    else emit('addPlace', frame);
  },
});

useHoldToEdit(gridRef, {
  enabled: () => props.editable && currentMode.value === 'normal' && !isFullscreen.value,
  onHold: () => {
    emit('edit');
    return gridReady();
  },
});

const spotBox = computed(() => {
  const frame = spot.value;
  if (!frame || !gsInstance) return undefined;
  const width = gsInstance.cellWidth();
  const height = gsInstance.getCellHeight(true);
  const margin = gsInstance.getMargin();
  return {
    left: `${frame.x * width + margin}px`,
    top: `${frame.y * height + margin}px`,
    width: `${frame.w * width - 2 * margin}px`,
    height: `${frame.h * height - 2 * margin}px`,
  };
});

const activeCameraCardProps = computed(() => {
  return (camera: DBCamera | undefined) => {
    const p = { ...toRaw(cameraCardProps.value) };
    if (camera) p.routerLink = `/cameras/${encodeURIComponent(camera.name)}`;
    return p;
  };
});

const maxWidth = computed(() => (viewBounds.height.value - 16) * (16 / 9));

const droppedCameras = computed<DBCamera[]>(() => cards.value.flatMap((card) => tileCameras(card.lastDroppedCamera, card.group)));
const shownCameraIds = computed(() => cards.value.flatMap((_, idx) => shownOf(idx)?._id ?? []));

const followable = computed(
  () =>
    new Map(
      cards.value
        .flatMap((card) => (card.follow ? tileCameras(card.lastDroppedCamera, card.group) : []))
        .filter((camera) => !camera.disabled && !inPrivacy(camera))
        .map((camera) => [camera._id, camera]),
    ),
);
const followedIds = computed(() => [...followable.value.keys()]);
const { sensors: followedSensors } = useAllSensors({ cameraIds: followedIds });
const activity = computed(() => new Map([...cameraActivity(followedSensors.value)].filter(([id]) => followable.value.has(id))));

const shownCards = computed(() => {
  if (fullScreenCard.value === undefined) return cardRefs.value ?? [];
  return fsCardRef.value ? [fsCardRef.value] : [];
});

const micActive = computed(() => shownCards.value.some((card) => card.micActive));
const micAvailable = computed(() => shownCards.value.some((card) => card.micAvailable));

function shownOf(idx: number): DBCamera | undefined {
  const card = cards.value[idx];
  const members = tileCameras(card?.lastDroppedCamera, card?.group);
  return members.find((camera) => camera._id === shown.value[idx]) ?? members[0];
}

function getWidgetPos(idx: number): GsLayoutItem {
  const frame = frameOf(cards.value[idx] ?? { accept: 'camera', index: idx });
  return smBreakpoint.value ? { x: 0, y: frame.y, w: 1, h: 1 } : frame;
}

function gridMatches(): boolean {
  const nodes = gsInstance?.engine.nodes ?? [];
  if (nodes.length !== visibleCards.value.length) return false;
  return visibleCards.value.every(({ index }) => {
    const node = nodes.find((entry) => entry.id === String(index));
    const pos = getWidgetPos(index);
    return node?.x === pos.x && node.y === pos.y && node.w === pos.w && node.h === pos.h;
  });
}

function emitLayout(): void {
  if (!gsInstance) return;
  const frames = gsInstance.engine.nodes.map((node) => ({ index: Number(node.id), x: node.x ?? 0, y: node.y ?? 0, w: node.w ?? 1, h: node.h ?? 1 }));
  emit('layout', frames);
}

function syncLayout(): void {
  if (currentMode.value === 'edit') emitLayout();
  else if (currentMode.value === 'rearrange') emitRearrange();
}

function withoutEmptyPlaces(run: () => void): boolean {
  if (currentMode.value !== 'edit' || !visibleCards.value.some(({ card }) => !card.lastDroppedCamera)) return false;
  afterInit = run;
  emit('removeEmpty');
  return true;
}

function boundRows(bound = currentMode.value === 'edit' && !smBreakpoint.value): void {
  if (!gsInstance) return;
  const maxRow = bound ? Math.max(gridRows.value, gsInstance.getRow()) : 0;
  gsInstance.opts.maxRow = maxRow;
  gsInstance.engine.maxRow = maxRow;
}

function syncDrag(): void {
  gsInstance?.enableMove(currentMode.value !== 'normal' && !props.selecting);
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
  syncLayout();
}

function trackResize(el: Element): void {
  const idx = parseInt((el as any).gridstackNode?.id ?? '');
  if (Number.isNaN(idx)) return;
  const rect = el.getBoundingClientRect();
  resizingIdx.value = idx;
  resizeSize.value = { w: Math.round(rect.width), h: Math.round(rect.height) };
}

function initGrid(): void {
  if (!gridRef.value) return;
  const info = VIEW_GRID_INFO[viewSize.value];
  if (!info) return;

  const isMobile = smBreakpoint.value;
  const cols = isMobile ? 1 : info.cols;
  const rows = isMobile ? visibleCards.value.length : info.rows;
  const wrapper = wrapperRef.value;
  const wrapperW = wrapper?.clientWidth ?? 0;
  const cellH = isMobile ? (wrapperW * 9) / 16 : wrapperW > 0 ? (wrapperW * 9) / 16 / info.rows : 60;
  const mode = currentMode.value;

  gsInstance = GridStack.init(
    {
      column: cols,
      minRow: rows,
      cellHeight: cellH,
      margin: mode === 'normal' ? 1 : 3,
      mode: isMobile ? 'top' : 'float',
      animate: false,
      staticGrid: mode === 'normal',
      disableDrag: props.selecting,
      resizable: isMobile ? { handles: '' } : { handles: 'se' },
      disableResize: isMobile,
      alwaysShowResizeHandle: !isMobile,
    },
    gridRef.value,
  );

  if (!gsInstance) return;

  install(gsInstance);
  boundRows();
  gsInstance.on('change', onGridChange);
  gsInstance.on('resizestart', (_event, el) => {
    finishOnPointerUp();
    boundRows(false);
    trackResize(el);
  });
  gsInstance.on('resize', (_event, el) => trackResize(el));
  gsInstance.on('resizestop', () => {
    resizingIdx.value = undefined;
    boundRows();
  });

  requestAnimationFrame(() => gsInstance?.setAnimation(true));

  if (mode === 'edit') emitLayout();
  if (returnTop && viewRef.value && visibleCards.value.length) {
    viewRef.value.scrollTop = returnTop;
    returnTop = undefined;
  }
  const run = afterInit;
  afterInit = undefined;
  run?.();
}

async function gridReady(): Promise<void> {
  await nextTick();
  if (gsInstance) return;
  await new Promise<void>((resolve) => (afterInit = resolve));
}

function rebuildGrid(): void {
  destroyGrid();
  if (rebuildPending) return;
  rebuildPending = true;
  nextTick(() => {
    rebuildPending = false;
    initGrid();
  });
}

function destroyGrid(): void {
  if (!gsInstance) return;
  resizingIdx.value = undefined;
  gsInstance.offAll();
  gsInstance.destroy(false);
  gsInstance = null;
}

function showCamera(cameraId: string): number {
  const idx = cards.value.findIndex((card) => tileCameras(card.lastDroppedCamera, card.group).some((camera) => camera._id === cameraId));
  if (idx !== -1) shown.value[idx] = cameraId;
  return idx;
}

function expandCameraById(cameraId: string): void {
  const idx = showCamera(cameraId);
  if (idx === -1 || fullScreenCard.value === idx) return;
  const camera = shownOf(idx)!;
  collapsingCard.value = undefined;
  fullScreenCard.value = idx;
  emit('expand', camera, true);
}

function collapseCard(): void {
  if (fullScreenCard.value === undefined) return;
  const camera = shownOf(fullScreenCard.value);
  fullScreenCard.value = undefined;
  if (camera) emit('expand', camera, false);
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
  if (!gsInstance || withoutEmptyPlaces(compactGrid)) return;
  gsInstance.compact();
  syncLayout();
}

function fitAspectRatios(): void {
  if (!gsInstance || withoutEmptyPlaces(fitAspectRatios)) return;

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
  syncLayout();
}

watch([viewSize, smBreakpoint], rebuildGrid);

watch(() => props.selecting, syncDrag);

watch(gridRows, () => boundRows());

watch(frameKey, () => {
  if (gsInstance && !gridMatches()) rebuildGrid();
});

watch(
  () => [fullScreenCard.value, fullScreenCard.value === undefined ? undefined : shownOf(fullScreenCard.value)] as const,
  ([idx, camera], [beforeIdx, before]) => {
    if (idx !== undefined && idx === beforeIdx && camera && before && camera._id !== before._id) emit('expand', camera, true);
  },
);

watch(expandedIdx, async (idx, before) => {
  const view = viewRef.value;
  if (!view) return;
  if (before === undefined && idx !== undefined) {
    gridScrollTop = view.scrollTop;
  } else if (before !== undefined && idx === undefined) {
    await nextTick();
    view.scrollTop = gridScrollTop;
  }
});

watch(
  () => cameraCardProps.value?.expandableCard,
  (expandable) => {
    if (!expandable) collapseCard();
  },
);

watch(currentMode, (mode) => {
  if (mode !== 'normal') collapseCard();
  if (!gsInstance) return;
  gsInstance.setStatic(mode === 'normal');
  syncDrag();
  boundRows();
  gsInstance.enableResize(mode !== 'normal' && !smBreakpoint.value);
  gsInstance.margin(mode === 'normal' ? 1 : 3);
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
  scrollY,
  micActive,
  micAvailable,
  showCamera,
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
  shownCameraIds,
});
</script>

<style scoped>
.view-container {
  width: 100%;
  height: 100%;
  overflow-anchor: none;
  transition: padding 0.2s ease-in-out;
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
    border-radius 0.25s ease,
    transform 0.2s ease;
}

.camview-grid:not(.grid-stack-static) > .grid-stack-item > .grid-stack-item-content {
  border-radius: 12px;
  border-color: rgba(255, 255, 255, 0.2);
}

.camview-grid > .grid-stack-item > .grid-stack-item-content.camview-empty {
  background: rgba(255, 255, 255, 0.03);
  border-style: dashed;
}

.camview-grid > .grid-stack-placeholder > .placeholder-content,
.camview-spot {
  border: 2px dashed color-mix(in srgb, var(--p-primary-color) 60%, transparent) !important;
  border-radius: 12px;
  background: color-mix(in srgb, var(--p-primary-color) 8%, transparent) !important;
}

.camview-spot {
  position: absolute;
  z-index: 6;
  pointer-events: none;
}

.camview-grid:not(.grid-stack-static) > .grid-stack-item:not(.ui-resizable-disabled) > .ui-resizable-se {
  display: block !important;
  z-index: 10;
  touch-action: none;
  right: var(--gs-item-margin-right);
  bottom: var(--gs-item-margin-bottom);
  width: 2.5rem;
  height: 2.5rem;
  background: none;
  transform: none;
}

.camview-grid:not(.grid-stack-static) > .grid-stack-item:not(.ui-resizable-disabled) > .ui-resizable-se::after {
  content: '';
  position: absolute;
  right: 0.625rem;
  bottom: 0.625rem;
  width: 1.125rem;
  height: 1.125rem;
  border-right: 3px solid white;
  border-bottom: 3px solid white;
  border-bottom-right-radius: 0.625rem;
  filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.6));
}

.camview-grid > .grid-stack-item.ui-draggable-dragging > .grid-stack-item-content {
  transform: scale(1.02);
  filter: drop-shadow(0 12px 24px rgb(0 0 0 / 0.35));
}
</style>
