<template>
  <div ref="rootRef" class="recording-card relative group cursor-pointer" @click="handleClick" @mouseenter="handleMouseEnter" @mouseleave="handleMouseLeave">
    <div
      class="bg-neutral-900 w-full rounded-xl overflow-hidden relative transition-shadow duration-200"
      :class="{ 'ring-2 ring-inset ring-primary/70': siblingActive }"
      style="aspect-ratio: 1/1"
    >
      <div v-if="thumbnailState === 'loading'" class="card-skeleton absolute inset-0 rounded-xl" />

      <template v-else-if="displayUrl">
        <CuiImage
          :src="displayUrl"
          :alt="displayCameraName"
          class="pointer-events-none w-full h-full transition-transform duration-300 group-hover:scale-105"
          :image-style="{ objectFit: cropShown ? 'contain' : 'cover' }"
          image-container-class="w-full h-full"
        />
      </template>

      <div v-else class="w-full h-full flex items-center justify-center bg-neutral-800/80">
        <component :is="eventIcons[primaryType] ?? eventIcons.motion" class="w-10 h-10 text-white/20" />
      </div>

      <canvas v-if="preview" ref="previewCanvasRef" v-show="isPreviewActive" class="absolute inset-0 w-full h-full object-cover pointer-events-none z-[1]" />

      <div class="absolute inset-0 bg-transparent group-hover:bg-black/30 pointer-events-none transition-colors duration-200 z-[2]" />

      <div class="absolute top-0 left-0 right-0 p-2 bg-gradient-to-b from-black/80 to-transparent z-[3]">
        <div class="flex items-center gap-1.5">
          <p class="text-xs font-semibold text-white truncate min-w-0 flex-1">{{ displayCameraName }}</p>

          <span v-if="segPosition" class="text-[10px] font-semibold text-white/80 bg-black/60 px-1.5 py-0.5 rounded-lg shrink-0">{{ segPosition }}</span>
          <span v-if="semanticDisplay" :class="['text-[10px] font-bold text-white px-1.5 py-0.5 rounded-lg shrink-0', semanticDisplay.color]">
            {{ semanticDisplay.label }}
          </span>
          <button
            v-if="can('events:write', event.cameraId) && !selectionMode"
            :title="isFavorite ? $t('recordings.page.remove_favorite') : $t('recordings.page.add_favorite')"
            type="button"
            class="card-icon-button w-5 h-5 shrink-0"
            @click.stop="toggleFavorite"
            @mouseenter="stopPreview"
          >
            <i-tabler:star-filled v-if="isFavorite" class="w-3 h-3 text-yellow-400" />
            <i-tabler:star v-else class="w-3 h-3 text-white" />
          </button>
          <button
            v-if="!selectionMode && menuItems.length"
            :title="$t('recordings.page.more_actions')"
            type="button"
            class="card-icon-button w-5 h-5 shrink-0"
            :disabled="busy"
            @click.stop="openCardMenu"
            @mouseenter="stopPreview"
          >
            <i-svg-spinners:ring-resize v-if="busy" class="w-3 h-3 text-white" />
            <i-tabler:dots-vertical v-else class="w-3 h-3 text-white" />
          </button>
        </div>
        <p class="text-[10px] text-white/70">{{ cardTime }}</p>
      </div>

      <template v-if="carouselImages.length > 1">
        <button
          type="button"
          class="card-icon-button carousel-nav absolute left-1 top-1/2 -translate-y-1/2 z-[3] w-7 h-7 transition-opacity duration-200"
          :aria-label="$t('recordings.page.previous_picture')"
          @click.stop="stepImage(-1)"
          @mouseenter="stopPreview"
        >
          <i-mdi:chevron-left class="w-5 h-5 text-white" />
        </button>
        <button
          type="button"
          class="card-icon-button carousel-nav absolute right-1 top-1/2 -translate-y-1/2 z-[3] w-7 h-7 transition-opacity duration-200"
          :aria-label="$t('recordings.page.next_picture')"
          @click.stop="stepImage(1)"
          @mouseenter="stopPreview"
        >
          <i-mdi:chevron-right class="w-5 h-5 text-white" />
        </button>
      </template>

      <div
        v-if="footerLabel"
        class="absolute left-1/2 -translate-x-1/2 z-[3] max-w-[85%] pointer-events-none transition-all duration-200"
        :class="previewIndicator ? 'bottom-16' : 'bottom-10'"
      >
        <span class="block text-[11px] text-white font-medium truncate bg-black/50 rounded-lg px-2 py-0.5">{{ footerLabel }}</span>
      </div>

      <div ref="footerRef" class="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 z-[3]">
        <div class="flex items-center gap-1 min-w-0">
          <CuiSelectMark v-if="selectionMode" :selected overlay />
          <div v-for="type in displayTypes" :key="type" class="flex items-center justify-center w-5 h-5 rounded-lg bg-black/60 shrink-0">
            <component :is="eventIcons[type] ?? eventIcons.motion" class="w-3 h-3 text-white/80" />
          </div>
          <span
            v-if="hiddenTypes.length > 0"
            :title="hiddenTypes.map((type) => textOr(eventKindKey(type), type)).join(', ')"
            class="text-[10px] text-white/60 font-medium shrink-0"
          >
            +{{ hiddenTypes.length }}
          </span>
        </div>

        <div
          v-if="visibleThumbnails.length > 0 || hiddenThumbnailCount > 0"
          class="flex items-center gap-0.5 shrink-0 opacity-85 group-hover:opacity-100 transition-opacity duration-200"
        >
          <div
            v-for="(thumb, i) in visibleThumbnails"
            :key="i"
            class="w-7 h-7 rounded overflow-hidden border bg-neutral-800 cursor-pointer"
            :class="i === activeImageIndex ? 'border-primary/80' : 'border-white/20'"
            @click="onTileClick(i, $event)"
          >
            <img :src="thumb.url" :alt="thumb.alt" decoding="async" loading="lazy" class="w-full h-full object-cover" />
          </div>
          <span v-if="hiddenThumbnailCount > 0" class="text-[10px] text-white/60 font-medium">+{{ hiddenThumbnailCount }}</span>
        </div>
      </div>

      <div v-if="preview && isPreviewActive && preview.isLoading.value" class="absolute inset-0 z-[4] flex items-center justify-center pointer-events-none">
        <i-svg-spinners:ring-resize class="w-7 h-7 text-white" />
      </div>

      <div v-if="previewIndicator" class="absolute bottom-10 left-1/2 -translate-x-1/2 z-[4] pointer-events-none">
        <span class="text-[10px] font-semibold text-white bg-black/60 px-1.5 py-0.5 rounded-lg whitespace-nowrap" style="font-variant-numeric: tabular-nums">
          {{ previewIndicator }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { EventHoverPreviewKey, previewFocusTrack, previewPlayableEnd, segmentTypes, useEventStore } from '@camera.ui/nvr';

import { isSelectClick } from '@/common/entryMenu.js';
import { eventKindKey, pictureCaption } from '@/common/eventLabels.js';
import { formatCardTime, formatPercent, formatTimeWithSeconds } from '@/common/format.js';
import { textOr } from '@/common/textOr.js';
import { cameraAspectRatio, extractErrorMessage, spanProgress } from '@/common/utils.js';
import { eventAnchorTime } from '@/utils/eventAnchor.js';
import { resolveEventIcons } from '@/utils/eventIcons.js';

import type { EntryMenuPreview } from '@/components/CuiEntryMenu/types.js';
import type { RecordingCardEmits, RecordingCardProps } from './types.js';

const props = defineProps<RecordingCardProps>();

const emit = defineEmits<RecordingCardEmits>();

const toast = useCuiToast();
const { t } = useI18n();
const eventStore = useEventStore();
const { eventMenuItems, isBusy } = useEventMenu();
const {
  state: pictureState,
  primary,
  primaryType,
  shownSegIndex,
  images: carouselImages,
  activeIndex: activeImageIndex,
  activeImage,
  cropShown,
  displayUrl,
  caption: footerLabel,
  face,
  show: showImage,
  step,
  followFace,
} = useEventCarousel(
  () => props.event,
  () => props.segIndex,
);

const ICON_PX = 24;
const TILE_PX = 30;
const MORE_PX = 22;
const CHECKBOX_PX = 28;
const GROUP_GAP_PX = 8;
const FOOTER_STEP_PX = 8;

const { icons: eventIcons } = resolveEventIcons();

const preview = inject(EventHoverPreviewKey, undefined);
const rootRef = useTemplateRef<HTMLElement>('rootRef');
const previewCanvasRef = useTemplateRef('previewCanvasRef');
const footerRef = useTemplateRef<HTMLElement>('footerRef');
const previewBlocked = ref(false);

const entryMenu = useEntryMenu(rootRef, {
  enabled: () => !props.selectionMode,
  items: () => menuItems.value,
  preview: menuPreview,
});
const isPreviewActive = ref(false);
const favoriteOverride = ref<boolean | null>(null);
const footerWidth = ref(0);

const menuItems = computed(() =>
  eventMenuItems({
    event: props.event,
    camera: props.camera,
    segIndex: shownSegIndex.value,
    face: face.value,
    faceCrop: activeImage.value?.url,
    onFaceCorrected: cropShown.value ? followFace : undefined,
    onSelect: props.selectable ? () => emit('startSelection') : undefined,
  }),
);
const busy = computed(() => isBusy(props.event.id));
const isFavorite = computed(() => favoriteOverride.value ?? props.event.favorite ?? false);

const semanticDisplay = computed(() => {
  if (props.semanticScore == null) return undefined;
  const pct = Math.max(0, Math.min(1, props.semanticScore));
  return {
    pct,
    label: formatPercent(pct),
    color: pct >= 0.5 ? 'bg-green-500/80' : pct >= 0.25 ? 'bg-yellow-500/80' : 'bg-red-400/80',
  };
});

const shownSegment = computed(() => (shownSegIndex.value === undefined ? undefined : props.event.segments?.[shownSegIndex.value]));

const thumbnailState = computed(() => {
  if (primary.value?.url) return 'loaded';
  return pictureState.value === 'loading' || props.event.state === 'active' ? 'loading' : 'empty';
});

const segPosition = computed(() => {
  if (props.hideSegmentBadge) return undefined;
  const count = props.event.segments?.length ?? 0;
  return props.segIndex !== undefined && count > 1 ? `${props.segIndex + 1}/${count}` : undefined;
});

const uniqueTypes = computed(() => {
  const segment = shownSegment.value;
  const types = segment ? segmentTypes(props.event, segment) : [...new Set(props.event.types)];
  return types.filter((t: string) => t !== 'motion' && t !== 'audio');
});

const displayCameraName = computed(() => props.cameraName ?? props.event.cameraId);

const stripThumbnails = computed(() => carouselImages.value.map((img) => ({ url: img.url, alt: pictureCaption(img) ?? '' })));

const displayTypes = computed(() => uniqueTypes.value.slice(0, footerLayout.value.icons));

const footerLayout = computed(() => {
  const width = footerWidth.value;
  if (!width) return { icons: 2, tiles: 2 };

  let free = width - GROUP_GAP_PX;
  if (props.selectionMode) free -= CHECKBOX_PX;

  const tileFloor = stripThumbnails.value.length > 0 ? TILE_PX + MORE_PX : 0;
  const fitted = fitCount(uniqueTypes.value.length, Math.max(0, free - tileFloor), ICON_PX);
  const icons = uniqueTypes.value.length > 0 ? Math.max(1, fitted) : 0;
  const iconsPx = icons * ICON_PX + (icons < uniqueTypes.value.length ? MORE_PX : 0);
  const tiles = fitCount(stripThumbnails.value.length, Math.max(0, free - iconsPx), TILE_PX);

  return { icons, tiles };
});

const hiddenTypes = computed(() => uniqueTypes.value.slice(footerLayout.value.icons));
const visibleThumbnails = computed(() => stripThumbnails.value.slice(0, footerLayout.value.tiles));
const hiddenThumbnailCount = computed(() => stripThumbnails.value.length - footerLayout.value.tiles);

const cardTime = computed(() => formatCardTime(shownSegment.value?.firstSeen ?? props.event.thumbnailAt ?? props.event.startTime));

const previewIndicator = computed(() => {
  if (!preview) return '';
  if (previewBlocked.value) return t('recordings.page.no_preview');
  if (!isPreviewActive.value) return '';
  if (preview.status.value === 'unavailable') return t('recordings.page.no_preview');
  if (preview.status.value === 'playing' && preview.previewTimeMs.value) return formatTimeWithSeconds(preview.previewTimeMs.value);
  return '';
});

const canSelect = computed(() => props.selectable && can('delete:write', props.event.cameraId) && props.event.state === 'ended');

function fitCount(total: number, space: number, itemPx: number): number {
  if (total === 0 || space < itemPx) return 0;
  if (total * itemPx <= space) return total;
  return Math.max(0, Math.floor((space - MORE_PX) / itemPx));
}

function stepImage(delta: number): void {
  stopPreview();
  step(delta);
}

function onTileClick(index: number, event: MouseEvent): void {
  if (!carouselImages.value.length) return;
  event.stopPropagation();
  stopPreview();
  showImage(index);
}

function stopPreview(): void {
  previewBlocked.value = false;
  if (!preview || !isPreviewActive.value) return;
  isPreviewActive.value = false;
  preview.onHoverEnd();
}

function startPreview(): void {
  if (!preview) return;
  if (activeImageIndex.value > 0) return;
  const canvas = previewCanvasRef.value;
  if (!canvas) return;
  const to = previewPlayableEnd(props.event);
  if (props.event.hasRecording === false || !to) {
    previewBlocked.value = true;
    return;
  }
  isPreviewActive.value = true;
  preview.onHoverStart(canvas, props.event.cameraId, props.event.id, props.event.startTime, to, props.camera?.zones?.privacy, previewFocusTrack(props.event));
}

function handleMouseEnter(): void {
  emit('segmentHover', props.segIndex !== undefined ? props.event.id : null);
  if (entryMenu.blocksMouseEnter()) return;
  startPreview();
}

function handleMouseLeave(): void {
  emit('segmentHover', null);
  previewBlocked.value = false;
  if (!preview) return;
  isPreviewActive.value = false;
  preview.onHoverEnd();
}

function handleClick(event: MouseEvent): void {
  if (!props.selectionMode && canSelect.value && isSelectClick(event)) {
    emit('startSelection');
    return;
  }
  if (props.selectionMode) {
    emit('select');
    return;
  }
  emit('scrollToEvent', shownSegment.value?.firstSeen ?? eventAnchorTime(props.event));
}

function openCardMenu(event: MouseEvent): void {
  stopPreview();
  entryMenu.openFrom(event);
}

function menuPreview(): EntryMenuPreview | undefined {
  stopPreview();
  const card = {
    poster: displayUrl.value,
    aspect: cameraAspectRatio(props.camera),
    title: displayCameraName.value,
    subtitle: [footerLabel.value, cardTime.value].filter(Boolean).join(' · '),
  };
  const from = props.event.startTime;
  const to = previewPlayableEnd(props.event);
  if (!preview || activeImageIndex.value > 0 || props.event.hasRecording === false || !to) {
    return card.poster ? { ...card, start: () => {}, stop: () => {} } : undefined;
  }
  return {
    ...card,
    loading: () => preview.isLoading.value,
    progress: () => spanProgress(preview.previewTimeMs.value, from, to),
    start: (canvas) =>
      preview.onHoverStart(canvas, props.event.cameraId, props.event.id, props.event.startTime, to, props.camera?.zones?.privacy, previewFocusTrack(props.event), {
        immediate: true,
      }),
    stop: () => preview.onHoverEnd(),
  };
}

async function toggleFavorite(): Promise<void> {
  const next = !isFavorite.value;
  favoriteOverride.value = next;
  try {
    await eventStore.setEventFavorite(props.event.id, next);
  } catch (error) {
    favoriteOverride.value = null;
    toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 5000 });
  }
}

useResizeObserver(footerRef, (entries) => {
  const width = entries[0]?.contentRect.width ?? 0;
  const stepped = Math.round(width / FOOTER_STEP_PX) * FOOTER_STEP_PX;
  if (stepped !== footerWidth.value) footerWidth.value = stepped;
});

onUnmounted(() => stopPreview());
</script>

<style scoped>
.card-icon-button {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 9999px;
  background: rgb(0 0 0 / 0.6);
  cursor: pointer;
}

.card-icon-button:hover {
  background: rgb(0 0 0 / 0.8);
}

.card-icon-button:disabled {
  cursor: default;
}

.carousel-nav {
  background: rgb(0 0 0 / 0.4);
}

.carousel-nav:hover {
  background: rgb(0 0 0 / 0.6);
}

.card-skeleton {
  background: var(--p-skeleton-background, rgb(255 255 255 / 0.06));
  animation: card-skeleton-pulse 1.4s ease-in-out infinite;
}

@keyframes card-skeleton-pulse {
  50% {
    opacity: 0.55;
  }
}

.recording-card {
  contain: layout;
  -webkit-touch-callout: none;
  -webkit-user-select: none;
  user-select: none;
}

@media (hover: hover) and (pointer: fine) {
  .carousel-nav {
    opacity: 0;
  }
  .recording-card:hover .carousel-nav,
  .recording-card:focus-within .carousel-nav {
    opacity: 1;
  }
}
</style>
