<template>
  <Teleport :to="topmostFullscreen ?? overlayRoot()">
    <div
      v-if="request"
      class="cui-entry-menu fixed inset-0"
      :style="{ zIndex: layer }"
      :class="{ 'cui-entry-menu--lift': request.touch, 'cui-entry-menu--shown': shown, 'cui-entry-menu--placing': placing, 'cui-entry-menu--closing': closing }"
      @contextmenu.prevent
    >
      <div class="cui-entry-menu__backdrop absolute inset-0" @click="close" @wheel.passive="close" @contextmenu="passOn" />

      <DefinePreview v-slot="{ preview }">
        <div
          v-if="hasMedia(preview)"
          class="cui-entry-menu__media"
          :class="{ 'cui-entry-menu__media--content': preview.content }"
          :style="{ height: `${mediaHeight}px` }"
        >
          <component :is="preview.content.component" v-if="preview.content" v-bind="preview.content.props" class="absolute inset-0" inert />
          <template v-else>
            <img v-if="preview.poster" :src="preview.poster" alt="" class="absolute inset-0 w-full h-full object-cover" />
            <canvas ref="canvasRef" class="absolute inset-0 w-full h-full object-cover" />
          </template>
          <i-svg-spinners:ring-resize v-if="preview.loading?.()" class="absolute inset-0 m-auto w-7 h-7 text-white" />
          <div v-if="progress !== undefined" class="cui-entry-menu__progress">
            <div class="cui-entry-menu__progress-bar" :style="{ transform: `scaleX(${progress})` }" />
          </div>
        </div>
        <div v-if="preview.title" class="cui-entry-menu__caption" :style="{ height: `${CAPTION_PX}px` }">
          <span class="font-semibold truncate">{{ preview.title }}</span>
          <span v-if="preview.subtitle" class="text-xs text-muted-color truncate">{{ preview.subtitle }}</span>
        </div>
        <CuiEntryFacts v-if="preview.facts?.length" :facts="preview.facts" class="cui-entry-menu__facts" :style="{ height: `${factsHeight(preview.facts.length)}px` }" />
        <p v-if="preview.text && !request.touch" class="cui-entry-menu__text">{{ preview.text }}</p>
      </DefinePreview>

      <div v-if="request.touch" class="cui-entry-menu__lift" :style="liftStyle">
        <ReusePreview v-if="cardPreview" :preview="cardPreview" />
        <div v-else ref="cloneRef" class="absolute inset-0" inert />
      </div>

      <div v-if="peekPreview" ref="peekRef" class="cui-entry-menu__peek" :style="peekStyle">
        <ReusePreview :preview="peekPreview" />
      </div>

      <div v-if="items.length" ref="panelRef" role="menu" class="cui-entry-menu__panel" :style="panelStyle" @keydown="onKeydown">
        <template v-for="(item, index) in items" :key="item.key ?? item.label">
          <div v-if="index > 0 && isDanger(item) && !isDanger(items[index - 1])" class="cui-entry-menu__divider" />
          <button
            v-tooltip="item.tooltip"
            type="button"
            role="menuitem"
            class="cui-entry-menu__item"
            :class="{ 'cui-entry-menu__item--danger': isDanger(item) }"
            :disabled="item.disabled || item.loading || item.buttonProps?.disabled"
            @click.stop="pick(item)"
          >
            <component :is="item.icon" v-if="item.icon" class="cui-entry-menu__icon" />
            <span class="truncate">{{ item.label }}</span>
          </button>
        </template>
      </div>
    </div>
  </Teleport>

  <CuiMenu ref="sheetRef" :items="sheetItems" />
</template>

<script setup lang="ts">
import { useTopmostFullscreenElement } from '@camera.ui/browser';

import { overlayRoot } from '@/common/appRoot.js';
import { entryMenu, visibleBox } from '@/common/entryMenu.js';
import { closeOpenMenu, registerOpenMenu, releaseOpenMenu } from '@/common/menuRegistry.js';
import { factsHeight } from '../CuiEntryFacts/preview.js';

import type { Box } from '@/common/entryMenu.js';
import type { CSSProperties } from 'vue';
import type { MenuItem } from '../CuiMenu/types.js';
import type { EntryMenuPreview, EntryMenuRequest } from './types.js';

type Side = 'left' | 'right';
type Area = Record<'top' | 'bottom' | 'left' | 'right', number>;
type PeekSize = Record<'width' | 'height' | 'media', number>;

const BASE_LAYER = 1000;
const EDGE = 12;
const GAP = 10;
const PANEL_WIDTH = 248;
const PREVIEW_EDGE = 24;
const PREVIEW_MAX_WIDTH = 440;
const CAPTION_PX = 56;
const CARD_RADIUS_PX = 16;
const SHADOW_ROOM_PX = 80;
const PRESSED_SCALE = 0.97;
const LIFTED_SCALE = 1.03;
const CONTEXT_DEPTH = 5;
const CLOSE_MS = 280;
const FULL_HEIGHT_SHARE = 0.6;
const PEEK_WIDTH = 320;
const PEEK_HEIGHT_SHARE = 0.4;

const router = useRouter();
const { phoneBreakpoint } = useSharedCuiBreakpoint();
const topmostFullscreen = useTopmostFullscreenElement();

const request = shallowRef<EntryMenuRequest>();
const shown = ref(false);
const placing = ref(false);
const closing = ref(false);
const layer = ref(BASE_LAYER);
const mediaHeight = ref(0);
const liftStyle = ref<CSSProperties>({});
const panelStyle = ref<CSSProperties>({});
const peekStyle = ref<CSSProperties>({});
const panelRef = useTemplateRef<HTMLElement>('panelRef');
const cloneRef = useTemplateRef<HTMLElement>('cloneRef');
const peekRef = useTemplateRef<HTMLElement>('peekRef');
const canvasRef = useTemplateRef<HTMLCanvasElement>('canvasRef');
const sheetRef = useTemplateRef('sheetRef');
const sheetItems = shallowRef<MenuItem[]>([]);

const [DefinePreview, ReusePreview] = createReusableTemplate<{ preview: EntryMenuPreview }>();

const items = computed(() => request.value?.items.filter((item) => !item.hide) ?? []);
const cardPreview = computed(() => (request.value?.previewAbove ? undefined : request.value?.preview));
const peekPreview = computed(() => {
  const { previewAbove, preview, touch } = request.value ?? {};
  return previewAbove && preview && (hasMedia(preview) || !touch) ? preview : undefined;
});
const progress = computed(() => request.value?.preview?.progress?.());

let liftBox: Box = { left: 0, top: 0, width: 0, height: 0 };
let liftTo: CSSProperties = {};
let sourceRadius = 0;
let closeTimer: ReturnType<typeof setTimeout> | undefined;

watch(entryMenu, (next) => {
  if (!next || next === request.value) return;
  if (next.touch && next.previewAbove && next.preview && !phoneBreakpoint.value) {
    entryMenu.value = { ...next, touch: false };
    return;
  }
  if (!next.touch && phoneBreakpoint.value && !topmostFullscreen.value && next.items.some((item) => !item.hide)) openSheet(next);
  else open(next);
});

useEventListener(window, 'resize', close);

onKeyStroke('Escape', () => {
  if (request.value) close();
});

async function open(next: EntryMenuRequest): Promise<void> {
  finish();
  closeOpenMenu(close, next.source);
  registerOpenMenu(close);
  layer.value = layerAbove(next.source);
  placing.value = true;
  shown.value = false;
  request.value = next;
  await nextTick();
  next.source.classList.remove('cui-entry-squeeze');
  if (next.touch) {
    const box = visibleBox(next.source);
    const height = next.preview && !next.previewAbove ? box.height : mountClone(next.source, box);
    placeLift(next, box, height);
    next.source.classList.add('cui-entry-lifted');
  } else {
    placePopup(next);
  }
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (request.value !== next) return;
      placing.value = false;
      shown.value = true;
      if (next.touch) liftStyle.value = { ...liftStyle.value, ...liftTo };
      if (canvasRef.value) next.preview?.start?.(canvasRef.value);
      if (!next.touch) panelRef.value?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    }),
  );
}

async function openSheet(next: EntryMenuRequest): Promise<void> {
  finish();
  entryMenu.value = undefined;
  sheetItems.value = next.items;
  await nextTick();
  sheetRef.value?.show(new MouseEvent('click'), next.anchor ?? next.source);
}

function close(): void {
  const current = request.value;
  if (!current || closeTimer) return;
  releaseOpenMenu(close);
  shown.value = false;
  closing.value = true;
  if (current.touch) {
    const back = current.source.isConnected ? poseAt(visibleBox(current.source), false, !!cardPreview.value) : { opacity: 0 };
    liftStyle.value = { ...liftStyle.value, ...back };
    current.source.classList.remove('cui-entry-lifted');
  }
  closeTimer = setTimeout(finish, CLOSE_MS);
}

function passOn(event: MouseEvent): void {
  if ((event as PointerEvent).pointerType === 'touch') return;
  const below = document.elementsFromPoint(event.clientX, event.clientY).find((el) => !el.closest('.cui-entry-menu'));
  close();
  below?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: event.clientX, clientY: event.clientY, button: 2 }));
}

function finish(): void {
  clearTimeout(closeTimer);
  closeTimer = undefined;
  closing.value = false;
  const current = request.value;
  if (!current) return;
  current.preview?.stop?.();
  current.source.classList.remove('cui-entry-lifted');
  request.value = undefined;
  if (entryMenu.value === current) entryMenu.value = undefined;
}

function pick(item: MenuItem): void {
  if (!item.keepOpen) close();
  if (item.to) router.push(item.to);
  item.onClick?.();
}

function isDanger(item: MenuItem): boolean {
  return item.buttonProps?.severity === 'danger';
}

function mountClone(source: HTMLElement, box: Box): number {
  const rect = source.getBoundingClientRect();
  const clone = source.cloneNode(true) as HTMLElement;
  dropHidden(source, clone);
  clone.classList.remove('cui-entry-press', 'cui-entry-squeeze', 'cui-entry-lifted');
  clone.style.transform = 'none';
  const frame = source instanceof HTMLTableRowElement ? rowTable(source, clone as HTMLTableRowElement) : clone;
  frame.style.margin = '0';
  frame.style.marginLeft = `${rect.left - box.left}px`;
  frame.style.width = `${rect.width}px`;
  frame.style.height = `${rect.height}px`;
  const context = withAncestors(frame === clone ? source : source.closest('table'), frame);
  context.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  context.removeAttribute('id');
  cloneRef.value?.replaceChildren(context);

  const full = clone.querySelectorAll<HTMLElement>('[data-lift-full]');
  const revealed = clone.querySelectorAll<HTMLElement>('[data-lift-reveal]');
  if (!full.length && !revealed.length) return rect.height;
  full.forEach((el) => el.style.setProperty('-webkit-line-clamp', 'unset'));
  revealed.forEach((el) => el.removeAttribute('hidden'));
  frame.style.height = '';
  return Math.max(rect.height, frame.offsetHeight);
}

function dropHidden(source: Element, clone: Element): void {
  const clones = Array.from(clone.children);
  Array.from(source.children).forEach((child, index) => {
    if (getComputedStyle(child).display === 'none' && !child.hasAttribute('data-lift-reveal')) clones[index]?.remove();
    else if (clones[index]) dropHidden(child, clones[index]);
  });
}

function rowTable(row: HTMLTableRowElement, clone: HTMLTableRowElement): HTMLElement {
  const table = row.closest('table')!.cloneNode(false) as HTMLTableElement;
  const section = row.parentElement!.cloneNode(false) as HTMLElement;
  const columns = document.createElement('colgroup');
  Array.from(row.cells)
    .filter((cell) => getComputedStyle(cell).display !== 'none')
    .forEach((cell) => {
      const column = document.createElement('col');
      column.span = cell.colSpan;
      column.style.width = `${cell.getBoundingClientRect().width / cell.colSpan}px`;
      columns.append(column);
    });
  table.style.tableLayout = 'fixed';
  table.style.minWidth = '0';
  section.append(clone);
  table.append(columns, section);
  return table;
}

function withAncestors(from: Element | null, node: HTMLElement): HTMLElement {
  let wrapped = node;
  let parent = from?.parentElement;
  for (let depth = 0; parent && parent !== document.body && depth < CONTEXT_DEPTH; depth++, parent = parent.parentElement) {
    const shell = parent.cloneNode(false) as HTMLElement;
    shell.style.display = 'contents';
    shell.append(wrapped);
    wrapped = shell;
  }
  return wrapped;
}

function placeLift(next: EntryMenuRequest, source: Box, entryHeight: number): void {
  const { innerWidth: vw, innerHeight: vh } = window;
  const insetTop = cssPx('--safe-area-inset-top');
  const insetBottom = cssPx('--safe-area-inset-bottom');
  const screen = screenArea();
  const card = cardPreview.value;
  const landscape = vw > vh;
  const panelHeight = panelRef.value?.offsetHeight ?? 0;
  const peek = peekPreview.value ? liftPeek(peekPreview.value, source, screen, landscape) : undefined;
  const band = peek && landscape ? Math.max(peek.height, panelHeight) : 0;
  const area = band ? { ...screen, bottom: screen.bottom - band } : peek ? { ...screen, top: screen.top + peek.height + GAP } : screen;
  const room = area.bottom - area.top;
  const menuHeight = band ? 0 : panelHeight;
  const style = getComputedStyle(next.source);
  sourceRadius = parseFloat(style.borderRadius) || 12;

  let side: Side | undefined;
  let scale = LIFTED_SCALE;
  let width = source.width;
  let height: number;
  if (card) {
    const aspect = card.aspect ?? 16 / 9;
    const caption = chromeHeight(card);
    const besideWidth = area.right - area.left - GAP - PANEL_WIDTH;
    const widest = Math.min(vw - 2 * PREVIEW_EDGE, card.width ?? PREVIEW_MAX_WIDTH);
    let media = previewMedia(widest, (vh - insetTop - insetBottom) * 0.5, aspect);
    if (media + caption + GAP + menuHeight > room && besideWidth >= PANEL_WIDTH) {
      side = 'right';
      media = previewMedia(Math.min(besideWidth, widest), room - caption, aspect);
    }
    mediaHeight.value = media;
    width = media * aspect;
    height = media + caption;
  } else {
    scale = Math.min(LIFTED_SCALE, (area.right - area.left) / source.width);
    const below = (room - GAP - menuHeight) / scale;
    if (source.height > below) side = sideFor(scaleBox(source, scale), area);
    if (source.height > below && !side) {
      const besideScale = Math.min((area.right - area.left - GAP - PANEL_WIDTH) / source.width, room / source.height);
      const aboveScale = Math.min((room - GAP - menuHeight) / source.height, (area.right - area.left) / source.width);
      scale = Math.min(scale, Math.max(besideScale, aboveScale));
      if (besideScale >= aboveScale) side = 'right';
    }
    const most = side ? room * FULL_HEIGHT_SHARE : Math.min(room * FULL_HEIGHT_SHARE, below);
    height = Math.min(entryHeight, Math.max(source.height, most));
  }

  const grown = card ? height : height * scale;
  const shift = card ? 0 : (height * (scale - 1)) / 2;
  const wantedTop = card ? source.top + source.height / 2 - height / 2 : source.top;
  const top = side
    ? clamp(wantedTop, area.top + shift, area.bottom - grown + shift)
    : Math.max(area.top + shift, Math.min(wantedTop, area.bottom - menuHeight - GAP - grown + shift));
  let left = source.left;
  if (card) left = side ? (area.left + area.right - width - GAP - PANEL_WIDTH) / 2 : (vw - width) / 2;
  else if (scale < 1) left = (area.left + area.right - width * scale - (side ? GAP + PANEL_WIDTH : 0)) / 2 + (width * (scale - 1)) / 2;
  else left = clamp(left, area.left + (width * (scale - 1)) / 2, area.right - width * scale + (width * (scale - 1)) / 2);
  liftBox = { left, top, width, height };
  liftTo = card
    ? { transform: 'translate(0px, 0px) scale(1)', clipPath: `inset(-${SHADOW_ROOM_PX}px round 0px)` }
    : {
        transform: `translate(${(-width * (scale - 1)) / 2}px, ${(-height * (scale - 1)) / 2}px) scale(${scale})`,
        clipPath: `inset(-${SHADOW_ROOM_PX}px round 0px)`,
      };

  const transparent = style.backgroundColor === 'rgba(0, 0, 0, 0)' || style.backgroundColor === 'transparent';
  liftStyle.value = {
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
    borderRadius: card ? `${CARD_RADIUS_PX}px` : style.borderRadius === '0px' ? '0.75rem' : style.borderRadius,
    background: card || transparent ? 'var(--p-card-background)' : style.backgroundColor,
    color: style.color,
    fontSize: style.fontSize,
    lineHeight: inheritedLineHeight(style),
    ...poseAt(source, true, !!card),
  };

  const lifted = card ? liftBox : scaleBox(liftBox, scale);
  if (peek && band) {
    placeBand(peek, lifted, next.point.x, screen);
    return;
  }
  if (peek) placePeek(peek, lifted, next.point.x, screen);
  if (side) {
    const panelLeft = side === 'right' ? lifted.left + lifted.width + GAP : lifted.left - GAP - PANEL_WIDTH;
    const panelTop = clamp(lifted.top, screen.top, screen.bottom - panelHeight);
    panelStyle.value = { left: `${panelLeft}px`, top: `${panelTop}px`, width: `${PANEL_WIDTH}px`, transformOrigin: side === 'right' ? 'top left' : 'top right' };
    return;
  }

  const alignRight = !card && source.left + source.width / 2 > vw / 2;
  const panelLeft = clamp(alignRight ? lifted.left + lifted.width - PANEL_WIDTH : lifted.left, EDGE, vw - EDGE - PANEL_WIDTH);
  let panelTop = lifted.top + lifted.height + GAP;
  if (panelTop + panelHeight > area.bottom) panelTop = Math.max(area.top, area.bottom - panelHeight);
  panelStyle.value = { left: `${panelLeft}px`, top: `${panelTop}px`, width: `${PANEL_WIDTH}px`, transformOrigin: alignRight ? 'top right' : 'top left' };
}

function liftPeek(preview: EntryMenuPreview, source: Box, screen: Area, landscape: boolean): PeekSize {
  const height = screen.bottom - screen.top;
  if (!landscape) return peekSize(preview, screen, height * PEEK_HEIGHT_SHARE, Math.min(PREVIEW_MAX_WIDTH, source.width * LIFTED_SCALE));
  return peekSize(preview, screen, height - source.height * LIFTED_SCALE - GAP, Math.min(PREVIEW_MAX_WIDTH, screen.right - screen.left - GAP - PANEL_WIDTH));
}

function previewMedia(maxWidth: number, maxHeight: number, aspect: number): number {
  return Math.min(Math.min(maxWidth, PREVIEW_MAX_WIDTH) / aspect, maxHeight);
}

function sideFor(box: Box, area: Area): Side | undefined {
  const right = area.right - box.left - box.width - GAP;
  const left = box.left - area.left - GAP;
  if (Math.max(right, left) < PANEL_WIDTH) return undefined;
  return right >= left ? 'right' : 'left';
}

function poseAt(source: Box, pressed: boolean, preview: boolean): CSSProperties {
  const box = pressed ? scaleBox(source, PRESSED_SCALE) : source;
  const { left, top, width, height } = liftBox;
  if (!preview) {
    const scale = box.width / width;
    const cut = height - box.height / scale;
    return {
      transform: `translate(${box.left - left}px, ${box.top - top}px) scale(${scale})`,
      clipPath: `inset(0px 0px ${cut}px round ${sourceRadius / scale}px)`,
    };
  }

  const scale = Math.max(box.width / width, box.height / mediaHeight.value);
  const x = box.left + box.width / 2 - left - (width * scale) / 2;
  const y = box.top + box.height / 2 - top - (mediaHeight.value * scale) / 2;
  const clipLeft = (box.left - left - x) / scale;
  const clipTop = (box.top - top - y) / scale;
  const clipRight = width - clipLeft - box.width / scale;
  const clipBottom = height - clipTop - box.height / scale;
  return {
    transform: `translate(${x}px, ${y}px) scale(${scale})`,
    clipPath: `inset(${clipTop}px ${clipRight}px ${clipBottom}px ${clipLeft}px round ${sourceRadius / scale}px)`,
  };
}

function inheritedLineHeight(style: CSSStyleDeclaration): string {
  const px = parseFloat(style.lineHeight);
  return Number.isNaN(px) ? style.lineHeight : String(px / parseFloat(style.fontSize));
}

function scaleBox(box: Box, factor: number): Box {
  const width = box.width * factor;
  const height = box.height * factor;
  return { left: box.left + (box.width - width) / 2, top: box.top + (box.height - height) / 2, width, height };
}

function placePopup(next: EntryMenuRequest): void {
  const { innerWidth: vw, innerHeight: vh } = window;
  const insetTop = cssPx('--safe-area-inset-top');
  const insetBottom = cssPx('--safe-area-inset-bottom');
  const panelHeight = panelRef.value?.offsetHeight ?? 0;
  const anchor = next.anchor?.getBoundingClientRect();
  const screen = screenArea();
  const preview = anchor ? undefined : peekPreview.value;
  const peek = preview ? withText(peekSize(preview, screen, (screen.bottom - screen.top) * PEEK_HEIGHT_SHARE, preview.width ?? PEEK_WIDTH)) : undefined;
  const panelWidth = Math.max(PANEL_WIDTH, peek?.width ?? 0);
  const above = peek ? peek.height + (panelHeight ? GAP : 0) : 0;
  const stack = above + panelHeight;

  const flipX = !anchor && next.point.x + panelWidth > vw - EDGE;
  const flipY = (anchor ? anchor.bottom + 4 : next.point.y) + stack > vh - insetBottom - EDGE;
  const x = anchor ? anchor.right - panelWidth : flipX ? next.point.x - panelWidth : next.point.x;
  const y = flipY ? (anchor ? anchor.top - 4 : next.point.y) - stack : anchor ? anchor.bottom + 4 : next.point.y;
  const originX = anchor || flipX ? 'right' : 'left';
  const top = clamp(y, EDGE + insetTop, vh - EDGE - stack);
  const left = clamp(x, EDGE, vw - EDGE - panelWidth);
  panelStyle.value = { left: `${left}px`, top: `${top + above}px`, width: `${panelWidth}px`, transformOrigin: `${flipY ? 'bottom' : 'top'} ${originX}` };

  if (!peek) return;
  mediaHeight.value = peek.media;
  const peekLeft = clamp(originX === 'right' ? left + panelWidth - peek.width : left, screen.left, screen.right - peek.width);
  peekStyle.value = { left: `${peekLeft}px`, top: `${top}px`, width: `${peek.width}px`, height: `${peek.height}px`, transformOrigin: `bottom ${originX}` };
}

function screenArea(): Area {
  return {
    top: EDGE + cssPx('--safe-area-inset-top'),
    bottom: window.innerHeight - cssPx('--safe-area-inset-bottom') - EDGE,
    left: EDGE + cssPx('--safe-area-inset-left'),
    right: window.innerWidth - EDGE - cssPx('--safe-area-inset-right'),
  };
}

function peekSize(preview: EntryMenuPreview, area: Area, maxHeight: number, maxWidth: number): PeekSize {
  const aspect = preview.aspect ?? 16 / 9;
  const caption = chromeHeight(preview);
  if (!hasMedia(preview)) return { width: Math.min(preview.width ?? maxWidth, area.right - area.left), height: caption, media: 0 };
  if (preview.height) {
    const media = Math.min(preview.height, maxHeight - caption);
    return { width: Math.min(maxWidth, area.right - area.left), height: media + caption, media };
  }
  const media = Math.min(Math.min(preview.width ?? maxWidth, area.right - area.left) / aspect, maxHeight - caption);
  return { width: media * aspect, height: media + caption, media };
}

function withText(size: PeekSize): PeekSize {
  const text = peekRef.value?.querySelector<HTMLElement>('.cui-entry-menu__text');
  if (!text) return size;
  text.style.width = `${size.width}px`;
  const height = text.offsetHeight;
  text.style.width = '';
  return { ...size, height: size.height + height };
}

function hasMedia(preview: EntryMenuPreview): boolean {
  return !!(preview.poster || preview.content || preview.start);
}

function chromeHeight(preview: EntryMenuPreview): number {
  return (preview.title ? CAPTION_PX : 0) + (preview.facts?.length ? factsHeight(preview.facts.length) : 0);
}

function placeBand(size: PeekSize, entry: Box, x: number, area: Area): void {
  mediaHeight.value = size.media;
  const width = size.width + GAP + PANEL_WIDTH;
  const left = clamp(clamp(x - width / 2, entry.left, entry.left + entry.width - width), area.left, area.right - width);
  const top = entry.top + entry.height + GAP;
  peekStyle.value = { left: `${left}px`, top: `${top}px`, width: `${size.width}px`, height: `${size.height}px`, transformOrigin: 'top center' };
  panelStyle.value = { left: `${left + size.width + GAP}px`, top: `${top}px`, width: `${PANEL_WIDTH}px`, transformOrigin: 'top left' };
}

function placePeek(size: PeekSize, entry: Box, x: number, area: Area): void {
  mediaHeight.value = size.media;
  const left = clamp(clamp(x - size.width / 2, entry.left, entry.left + entry.width - size.width), area.left, area.right - size.width);
  peekStyle.value = {
    left: `${left}px`,
    top: `${entry.top - GAP - size.height}px`,
    width: `${size.width}px`,
    height: `${size.height}px`,
    transformOrigin: 'bottom center',
  };
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  const buttons = Array.from(panelRef.value?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? []);
  const index = buttons.indexOf(document.activeElement as HTMLElement);
  const step = event.key === 'ArrowDown' ? 1 : -1;
  buttons[(index + step + buttons.length) % buttons.length]?.focus();
}

function cssPx(name: string): number {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
}

function layerAbove(source: HTMLElement): number {
  let top = BASE_LAYER;
  for (let node = source.parentElement; node && node !== topmostFullscreen.value; node = node.parentElement) {
    const z = Number.parseInt(getComputedStyle(node).zIndex);
    if (z >= top) top = z + 1;
  }
  return top;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}
</script>

<style scoped>
.cui-entry-menu {
  touch-action: none;
}

.cui-entry-menu__backdrop {
  opacity: 0;
  transition: opacity 200ms ease;
}

.cui-entry-menu--lift .cui-entry-menu__backdrop {
  background: rgb(0 0 0 / 0.28);
  backdrop-filter: blur(10px) saturate(1.2);
  -webkit-backdrop-filter: blur(10px) saturate(1.2);
}

.cui-entry-menu--shown .cui-entry-menu__backdrop {
  opacity: 1;
  transition-duration: 280ms;
}

.cui-entry-menu__lift {
  position: fixed;
  overflow: hidden;
  transform-origin: top left;
  box-shadow: 0 18px 50px rgb(0 0 0 / 0.35);
  pointer-events: none;
  will-change: transform;
  transition:
    transform 200ms cubic-bezier(0.4, 0, 0.2, 1),
    clip-path 200ms cubic-bezier(0.4, 0, 0.2, 1),
    opacity 200ms ease;
}

.cui-entry-menu--shown .cui-entry-menu__lift {
  transition:
    transform 460ms cubic-bezier(0.3, 1.35, 0.5, 1),
    clip-path 460ms cubic-bezier(0.3, 1.35, 0.5, 1);
}

.cui-entry-menu--closing .cui-entry-menu__lift {
  opacity: 0;
  transition:
    transform 200ms cubic-bezier(0.4, 0, 0.2, 1),
    clip-path 200ms cubic-bezier(0.4, 0, 0.2, 1),
    opacity 120ms ease 90ms;
}

.cui-entry-menu--placing .cui-entry-menu__lift,
.cui-entry-menu--placing .cui-entry-menu__panel,
.cui-entry-menu--placing .cui-entry-menu__peek {
  transition: none;
}

.cui-entry-menu__peek {
  position: fixed;
  overflow: hidden;
  border-radius: 1rem;
  background: var(--p-card-background);
  box-shadow: 0 18px 50px rgb(0 0 0 / 0.35);
  pointer-events: none;
  opacity: 0;
  transform: scale(0.9);
  transition:
    opacity 160ms ease,
    transform 200ms cubic-bezier(0.4, 0, 0.2, 1);
}

.cui-entry-menu__peek::after {
  content: '';
  position: absolute;
  inset: 0;
  border: 1px solid var(--border-color);
  border-radius: inherit;
  pointer-events: none;
}

.cui-entry-menu--shown .cui-entry-menu__peek {
  opacity: 1;
  transform: none;
  transition:
    opacity 180ms ease 40ms,
    transform 420ms cubic-bezier(0.3, 1.35, 0.5, 1) 40ms;
}

.cui-entry-menu__media {
  position: relative;
  overflow: hidden;
  background: #000;
}

.cui-entry-menu__media--content {
  background: transparent;
}

.cui-entry-menu__facts {
  border-top: 1px solid var(--border-color);
}

.cui-entry-menu__progress {
  position: absolute;
  inset: auto 0 0;
  height: 3px;
  background: rgb(255 255 255 / 0.3);
}

.cui-entry-menu__progress-bar {
  height: 100%;
  background: #fff;
  transform-origin: left;
}

.cui-entry-menu__text {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 14;
  overflow: hidden;
  padding: 0.75rem;
  font-size: 0.8125rem;
  line-height: 1.45;
  white-space: pre-line;
  color: var(--p-text-color);
}

.cui-entry-menu__media + .cui-entry-menu__text,
.cui-entry-menu__caption + .cui-entry-menu__text {
  border-top: 1px solid var(--border-color);
}

.cui-entry-menu__caption {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.125rem;
  padding: 0 0.75rem;
  color: var(--p-text-color);
}

.cui-entry-menu__panel {
  position: fixed;
  display: flex;
  flex-direction: column;
  max-height: calc(100dvh - 2 * 12px);
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  padding: 0.375rem;
  border-radius: var(--p-overlay-popover-border-radius);
  border: 1px solid var(--border-color);
  background: var(--p-card-background);
  color: var(--p-text-color);
  box-shadow: 0 12px 36px rgb(0 0 0 / 0.25);
  opacity: 0;
  transform: scale(0.6);
  will-change: transform, opacity;
  transition:
    opacity 160ms ease,
    transform 200ms cubic-bezier(0.4, 0, 0.2, 1);
}

.cui-entry-menu--shown .cui-entry-menu__panel {
  opacity: 1;
  transform: none;
  transition:
    opacity 180ms ease 40ms,
    transform 420ms cubic-bezier(0.3, 1.35, 0.5, 1) 40ms;
}

.cui-entry-menu:not(.cui-entry-menu--lift) .cui-entry-menu__panel,
.cui-entry-menu:not(.cui-entry-menu--lift) .cui-entry-menu__peek {
  transform: scale(0.92);
}

.cui-entry-menu--shown:not(.cui-entry-menu--lift) .cui-entry-menu__panel,
.cui-entry-menu--shown:not(.cui-entry-menu--lift) .cui-entry-menu__peek {
  transform: none;
  transition:
    opacity 120ms ease,
    transform 160ms cubic-bezier(0.2, 0.9, 0.3, 1);
}

.cui-entry-menu__item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 2.75rem;
  padding: 0 0.75rem;
  border: 0;
  border-radius: 0.75rem;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.9375rem;
  text-align: left;
  cursor: pointer;
}

.cui-entry-menu__item:first-child {
  border-top-left-radius: var(--menu-row-corner);
  border-top-right-radius: var(--menu-row-corner);
}

.cui-entry-menu__item:last-child {
  border-bottom-left-radius: var(--menu-row-corner);
  border-bottom-right-radius: var(--menu-row-corner);
}

.cui-entry-menu__item:hover:not(:disabled),
.cui-entry-menu__item:focus-visible {
  background: var(--p-button-text-contrast-hover-background);
  outline: none;
}

.cui-entry-menu__item:active:not(:disabled) {
  background: var(--p-button-text-contrast-active-background);
}

.cui-entry-menu__item:disabled {
  opacity: 0.5;
  cursor: default;
}

.cui-entry-menu__item--danger {
  color: var(--p-button-text-danger-color);
}

.cui-entry-menu__item--danger .cui-entry-menu__icon {
  opacity: 1;
}

.cui-entry-menu__icon {
  width: 1.25rem;
  height: 1.25rem;
  flex-shrink: 0;
  opacity: 0.8;
}

.cui-entry-menu__divider {
  height: 1px;
  margin: 0.25rem 0.375rem;
  background: var(--divider-color);
}
</style>

<style>
.cui-entry-press {
  -webkit-touch-callout: none;
  user-select: none;
  transition: transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.cui-entry-squeeze {
  transform: scale(0.97);
}

.cui-entry-lifted {
  visibility: hidden;
}

.cui-entry-tools {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

td.cui-entry-cell {
  position: sticky;
  right: 0;
  z-index: 1;
  width: 1%;
  text-align: end;
  background: inherit;
}
</style>
