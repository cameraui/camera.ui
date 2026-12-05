<template>
  <div class="home-grid" :class="{ 'home-grid--editing': editing }" :style="{ '--home-gap': `${gap}px` }">
    <div ref="gridRef" class="grid-stack" @pointerdown.capture="resizeByTouch" @touchstart.capture="keepHandleTouch">
      <Transition name="home-grid-cells">
        <div v-if="editing" class="home-grid__cells" :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }" aria-hidden="true">
          <span v-for="cell in columns * rows" :key="cell" class="home-grid__cell" />
        </div>
      </Transition>
      <div v-for="item in items" :key="item.id" class="grid-stack-item" :data-home-id="item.id">
        <div class="grid-stack-item-content">
          <slot :item />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { GridStack } from 'gridstack';
import 'gridstack/dist/gridstack.min.css';

import {
  applyLayout,
  cellOf,
  createGroupHold,
  finishOnPointerUp,
  frameOf,
  groupZone,
  insideNode,
  keepHandleTouch,
  moveCenter,
  moveCorner,
  resizeByTouch,
} from '@/common/gridstackDrag.js';

import { dragSpot, nearestSize, settleLayout, updateHomes } from './layout.js';
import { useHoldToEdit } from './useHoldToEdit.js';

import type { GridPoint } from '@/common/gridstackDrag.js';
import type { DBHomeWidgetPosition } from '@shared/types';
import type { GridItemHTMLElement, GridStackMoveOpts, GridStackNode, GridStackWidget } from 'gridstack';
import type { CuiHomeGridEmits, CuiHomeGridProps, HomeCellPosition, HomeCellSize, HomeGridItem } from './types.js';

const props = defineProps<CuiHomeGridProps>();
const emit = defineEmits<CuiHomeGridEmits>();
defineSlots<{ default(props: { item: HomeGridItem }): unknown }>();

const PARK_ROW = 1000;
const PARK_STEP = 20;

const gridRef = useTemplateRef<HTMLDivElement>('gridRef');

let grid: GridStack | null = null;
let builtIds = '';
let homes = new Map<string, HomeCellPosition>();
let start: Map<string, DBHomeWidgetPosition> | undefined;
let dragged: GridStackNode | undefined;
let aimed: HomeCellPosition | undefined;

const folder = createGroupHold();

useHoldToEdit(gridRef, {
  enabled: () => Boolean(props.editable) && !props.editing,
  onHold: () => emit('edit'),
});

const { width } = useElementSize(gridRef);
const { height: viewHeight } = useWindowSize();

const usedRows = computed(() => Math.max(0, ...props.items.map((item) => item.y + item.h)));
const rows = computed(() => {
  if (!props.editing) return usedRows.value;
  const cell = width.value / props.columns;
  return Math.max(usedRows.value + 2, cell ? Math.ceil(viewHeight.value / cell) : 0);
});
const idsKey = computed(
  () =>
    `${props.columns}|${props.items
      .map((item) => item.id)
      .sort()
      .join(',')}`,
);
const layoutKey = computed(() =>
  props.items
    .map((item) => `${item.id}:${item.x},${item.y},${item.w},${item.h}`)
    .sort()
    .join('|'),
);

function build() {
  destroy();
  if (!gridRef.value) return;

  grid = GridStack.init(
    {
      column: props.columns,
      cellHeight: 'auto',
      margin: props.gap / 2,
      animate: false,
      staticGrid: !props.editing,
      resizable: { handles: 'se' },
      alwaysShowResizeHandle: true,
      mode: 'float',
      minRow: rows.value,
      acceptWidgets: '.home-drag-in',
      auto: false,
    },
    gridRef.value,
  );
  builtIds = idsKey.value;
  followDrag();

  grid?.batchUpdate();
  for (const item of props.items) {
    const el = itemElement(item.id);
    if (el) grid?.makeWidget(el, nodeOf(item));
  }
  grid?.batchUpdate(false);

  updateHomes(homes, currentLayout());

  grid?.on('change', emitLayout);
  grid?.on('resizestop', (_event, el) => requestAnimationFrame(() => fit(el as GridItemHTMLElement)));
  grid?.on('dragstart', (_event, el) => {
    finishOnPointerUp();
    aimed = undefined;
    start = currentLayout();
    dragged = (el as GridItemHTMLElement).gridstackNode;
  });
  grid?.on('resizestart', () => {
    finishOnPointerUp();
    start = currentLayout();
  });
  grid?.on('dragstop', (_event, el) => requestAnimationFrame(() => dropped(el as GridItemHTMLElement)));
  grid?.on('dropped', (_event, _previous, node) => dropIn(node));
  requestAnimationFrame(() => grid?.setAnimation(true));
}

function destroy() {
  dragged = aimed = undefined;
  folder.leave();
  grid?.offAll();
  grid?.destroy(false);
  grid = null;
}

function emitLayout() {
  if (!grid || !props.editing) return;
  emit('layout', Object.fromEntries(currentLayout()));
}

function currentLayout(): Map<string, DBHomeWidgetPosition> {
  return new Map((grid?.engine.nodes ?? []).map((node) => [String(node.id), { x: node.x ?? 0, y: node.y ?? 0, w: node.w ?? 1, h: node.h ?? 1 }]));
}

function dropIn(node: GridStackNode) {
  if (!grid || !node.el) return;
  const id = String(node.id);
  const settled = settleLayout(shownLayout(), id, frameOf(node), props.columns, homes);
  const position = settled.get(id)!;
  settled.delete(id);
  aimed = undefined;
  grid.removeWidget(node.el, true, false);
  applyLayout(grid, settled);
  updateHomes(homes, settled);
  emitLayout();
  emit('drop', id, position);
}

function fit(el: GridItemHTMLElement) {
  const node = el.gridstackNode;
  const item = props.items.find((entry) => entry.id === String(node?.id));
  if (!node || !item) return;
  const size = { w: node.w ?? 1, h: node.h ?? 1 };
  settle(item.id, item.range ? size : nearestSize(item.sizes, size).size);
}

function followDrag() {
  if (!grid) return;
  const moveNodeCheck = grid.engine.moveNodeCheck.bind(grid.engine);
  grid.engine.moveNodeCheck = (node, options) => {
    if (options.resizing) return moveNodeCheck(node, options);
    if (node === dragged) return follow(node, options, start);
    // one coming in from the widget list starts from the page as it is shown, gridstack may already have pushed others
    return incoming(node) ? follow(node, options, shownLayout()) : moveNodeCheck(node, options);
  };
}

function follow(node: GridStackNode, options: GridStackMoveOpts, before: Map<string, DBHomeWidgetPosition> | undefined): boolean {
  // one from the widget list is held by its row, which sits on the first cell
  const at = node === dragged ? moveCenter(options) : moveCorner(options);
  if (!grid || !before || !at) return false;
  const id = String(node.id);
  if (node === dragged && overFolder(node, id, at)) return false;
  const size = { w: node.w ?? 1, h: node.h ?? 1 };
  const spot = dragSpot(before, id, cellOf(at), { x: options.x ?? 0, y: options.y ?? 0, ...size });
  if (!spot) return false;
  aimed = spot;
  // worked out from the layout the drag started with, so the preview is what the drop gives
  return applyLayout(grid, settleLayout(before, id, { ...spot, ...size }, props.columns, homes));
}

function incoming(node: GridStackNode): boolean {
  return !props.items.some((item) => item.id === String(node.id));
}

function shownLayout(): Map<string, DBHomeWidgetPosition> {
  return new Map(props.items.map(({ id, x, y, w, h }) => [id, { x, y, w, h }]));
}

function overFolder(node: GridStackNode, id: string, at: GridPoint): boolean {
  const target = grid?.engine.nodes.find((entry) => entry !== node && insideNode(entry, at));
  const label = target && props.groupAction?.(id, String(target.id));
  return folder.over(target, label, target && label ? groupZone(frameOf(node), frameOf(target), at) : undefined);
}

function dropped(el: GridItemHTMLElement) {
  dragged = undefined;
  const target = folder.armed();
  const cell = aimed;
  aimed = undefined;
  folder.leave();
  if (!target) return moved(el, cell);
  emit('group', String(el.gridstackNode?.id), String(target.id), { x: target.x ?? 0, y: target.y ?? 0 });
  start = undefined;
}

function moved(el: GridItemHTMLElement, cell?: HomeCellPosition) {
  const node = el.gridstackNode;
  if (!node) return;
  settle(String(node.id), { w: node.w ?? 1, h: node.h ?? 1 }, cell);
}

function settle(id: string, size: HomeCellSize, cell?: HomeCellPosition) {
  const before = start ?? currentLayout();
  start = undefined;
  const nodes = grid?.engine.nodes ?? [];
  const active = nodes.find((node) => String(node.id) === id);
  if (!grid || !active?.el) return;

  const settled = settleLayout(before, id, { ...(cell ?? { x: active.x ?? 0, y: active.y ?? 0 }), ...size }, props.columns, homes);
  updateHomes(homes, settled, id);
  const changed = nodes.flatMap((node) => {
    const spot = settled.get(String(node.id));
    return spot && (node.x !== spot.x || node.y !== spot.y || node.w !== spot.w || node.h !== spot.h) ? [{ node, spot }] : [];
  });
  grid.batchUpdate();
  changed.forEach(({ node }, index) => grid?.update(node.el!, { y: PARK_ROW + index * PARK_STEP }));
  for (const { node, spot } of changed.sort((a, b) => a.spot.y - b.spot.y)) grid.update(node.el!, spot);
  grid.batchUpdate(false);
  emitLayout();
}

function resetHomes() {
  homes = new Map();
  updateHomes(homes, currentLayout());
}

function itemElement(id: string) {
  return gridRef.value?.querySelector<GridItemHTMLElement>(`[data-home-id="${CSS.escape(id)}"]`) ?? undefined;
}

function nodeOf({ id, x, y, w, h, sizes, range }: HomeGridItem): GridStackWidget {
  if (range) return { id, x, y, w, h, minW: range.w[0], maxW: Math.min(range.w[1], props.columns), minH: range.h[0], maxH: range.h[1] };
  const ws = sizes.map(({ size }) => size.w);
  const hs = sizes.map(({ size }) => size.h);
  return { id, x, y, w, h, minW: Math.min(...ws), maxW: Math.max(...ws), minH: Math.min(...hs), maxH: Math.max(...hs) };
}

function rebuild() {
  build();
  resetHomes();
}

function reveal(id: string) {
  itemElement(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

watch(
  [idsKey, layoutKey],
  () => {
    if (props.editing && idsKey.value === builtIds) return;
    build();
  },
  { flush: 'post' },
);

watch(
  () => props.editing,
  (editing) => {
    grid?.setStatic(!editing);
    resetHomes();
  },
);

watch(rows, (minRow) => grid?.updateOptions({ minRow }));

onMounted(build);

onBeforeUnmount(destroy);

defineExpose({ reveal, settle, rebuild });
</script>

<style scoped>
.home-grid {
  isolation: isolate;
  margin: calc(var(--home-gap) / -2);
  -webkit-touch-callout: none;
}

.home-grid__cells {
  position: absolute;
  inset: 0 0 auto;
  display: grid;
  grid-auto-rows: var(--gs-cell-height);
  pointer-events: none;
}

.home-grid-cells-enter-active,
.home-grid-cells-leave-active {
  transition: opacity 0.25s ease;
}

.home-grid-cells-enter-from,
.home-grid-cells-leave-to {
  opacity: 0;
}

.home-grid__cell {
  margin: calc(var(--home-gap) / 2);
  border-radius: 1rem;
  background: color-mix(in srgb, var(--text-color) 4%, transparent);
}

.home-grid :deep(.grid-stack > .grid-stack-item > .grid-stack-item-content) {
  overflow: visible;
}

.home-grid--editing :deep(.grid-stack-item.ui-draggable-dragging > .grid-stack-item-content) {
  transform: scale(1.02);
  filter: drop-shadow(0 12px 24px rgb(0 0 0 / 0.35));
}

.home-grid :deep(.grid-stack-item > .grid-stack-item-content) {
  transition:
    transform 0.2s ease,
    opacity 0.2s ease;
}

.home-grid :deep(.grid-group-under:not(.grid-group-target) > .grid-stack-item-content) {
  opacity: 0.45;
}

.home-grid :deep(.grid-stack > .grid-stack-item:not([gs-x])) {
  visibility: hidden;
}

.home-grid :deep(.grid-group-target > .grid-stack-item-content) {
  outline: 3px solid var(--p-primary-color);
  outline-offset: 3px;
  border-radius: 1.5rem;
  transform: scale(1.04);
}

.home-grid :deep(.grid-group-target > .grid-stack-item-content::after) {
  content: attr(data-group-label);
  position: absolute;
  inset: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.75rem;
  border-radius: 1.5rem;
  background: color-mix(in srgb, var(--p-primary-color) 30%, rgb(0 0 0 / 0.55));
  color: #fff;
  font-size: 0.9375rem;
  font-weight: 600;
  text-align: center;
  pointer-events: none;
  animation: home-grid-folder 0.2s ease;
}

@keyframes home-grid-folder {
  from {
    opacity: 0;
  }
}

.grid-grouping :deep(.grid-stack-item.ui-draggable-dragging > .grid-stack-item-content) {
  transform: scale(0.8);
  opacity: 0.8;
}

.grid-grouping :deep(.grid-stack-placeholder) {
  opacity: 0;
}

.home-grid :deep(.grid-stack-placeholder > .placeholder-content) {
  border: 2px dashed color-mix(in srgb, var(--p-primary-color) 60%, transparent);
  border-radius: 1rem;
  background: color-mix(in srgb, var(--p-primary-color) 8%, transparent);
}

.home-grid :deep(.grid-stack-item > .ui-resizable-se) {
  touch-action: none;
  right: var(--gs-item-margin-right);
  bottom: var(--gs-item-margin-bottom);
  width: 2.5rem;
  height: 2.5rem;
  background: none;
  transform: none;
}

.home-grid :deep(.grid-stack-item > .ui-resizable-se::after) {
  content: '';
  position: absolute;
  right: 0.625rem;
  bottom: 0.625rem;
  width: 1.125rem;
  height: 1.125rem;
  border-right: 3px solid var(--text-secondary-color);
  border-bottom: 3px solid var(--text-secondary-color);
  border-bottom-right-radius: 0.625rem;
}

.home-grid :deep(.grid-stack-item:has(.home-camera) > .ui-resizable-se::after) {
  border-color: white;
  filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.6));
}
</style>
