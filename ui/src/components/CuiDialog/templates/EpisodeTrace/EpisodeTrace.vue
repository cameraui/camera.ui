<template>
  <CuiTraceView
    ref="viewRef"
    class="episode-trace"
    :status
    :empty-text="$t('event_trace.episode.empty')"
    :picture="selectedImage?.size"
    :stage="stageSize"
    :media="imagesLoading || images.length > 0"
  >
    <template #picture>
      <img v-if="selectedImage" :src="selectedImage.url" class="block w-full h-full" alt="" draggable="false" />
    </template>

    <template #bar>
      <ProgressSpinner v-if="imagesLoading" class="w-[14px] h-[14px] m-0" stroke-width="6" />
      <template v-else-if="selectedImage">
        <span v-tooltip.top="{ value: selectedImage.note }" class="text-xs text-white truncate min-w-0">{{ selectedImage.note }}</span>
        <span v-tooltip.top="{ value: $t('event_trace.episode.picture_count', { count: images.length }) }" class="ml-auto shrink-0 text-xs tabular-nums text-white/70">
          {{ formatNumber(selectedIndex + 1) }} / {{ formatNumber(images.length) }}
        </span>
      </template>
    </template>

    <template #strip>
      <CuiTraceThumb v-for="(image, index) in images" :key="index" :active="index === selectedIndex" :hint="image.note" @click="selectedIndex = index">
        <img :src="image.url" class="block w-full h-full object-cover" alt="" />
      </CuiTraceThumb>
    </template>

    <template v-if="trace">
      <CuiTraceRow v-if="!imagesLoading && !images.length">
        <span class="text-muted">{{ $t('event_trace.episode.no_pictures') }}</span>
      </CuiTraceRow>

      <CuiTraceGroup :label="$t('event_trace.episode.candidates')">
        <CuiTraceRow v-if="!trace.members.length" empty />
        <CuiTraceRow v-for="member in trace.members" :key="member.eventId" :label="cameraName(member.cameraId)">
          <CuiTraceChip :color="member.dropped ? DROPPED_COLOR : KEPT_COLOR">
            {{ formatTimeWithSeconds(member.firstSeen) }}–{{ formatTimeWithSeconds(member.lastSeen) }}
          </CuiTraceChip>
          <CuiTraceChip v-if="member.dropped">{{ droppedText(member.dropped) }}</CuiTraceChip>
          <CuiTraceChip v-for="label in [...member.labels, ...(member.identities ?? [])]" :key="label">{{ label }}</CuiTraceChip>
          <CuiTraceChip v-if="member.prunedSegments?.length" muted>
            {{ $t('event_trace.episode.pruned_count', { count: member.prunedSegments.length }) }}
          </CuiTraceChip>
        </CuiTraceRow>
      </CuiTraceGroup>

      <CuiTraceGroup :label="$t('event_trace.episode.connections')">
        <CuiTraceRow v-if="!trace.links.length" empty />
        <CuiTraceRow v-for="(link, i) in trace.links" :key="i" :label="`${memberName(link.from)} → ${memberName(link.to)}`">
          <CuiTraceChip :color="link.linked ? KEPT_COLOR : DROPPED_COLOR">{{ link.why }}</CuiTraceChip>
        </CuiTraceRow>
      </CuiTraceGroup>

      <CuiTraceGroup :label="$t('event_trace.episode.curation')">
        <template v-if="trace.curation">
          <CuiTraceRow :label="$t('common.field.result')">
            <CuiTraceChip :color="verdictColor">{{ verdictText }}</CuiTraceChip>
            <span v-if="trace.curation.error" class="basis-full text-red-400">{{ trace.curation.error }}</span>
          </CuiTraceRow>
          <CuiTraceRow :label="$t('event_trace.episode.kept')" :empty="!trace.curation.kept?.length">
            <CuiTraceChip v-for="id in trace.curation.kept" :key="id">{{ memberName(id) }}</CuiTraceChip>
          </CuiTraceRow>
          <CuiTraceRow :label="$t('event_trace.episode.evidence')" :empty="!trace.curation.linkEvidence">{{ trace.curation.linkEvidence }}</CuiTraceRow>
          <CuiTraceRow :label="$t('assistant_settings.model.label')" :empty="!callMeta(trace.curation).length">
            <CuiTraceChip v-for="meta in callMeta(trace.curation)" :key="meta">{{ meta }}</CuiTraceChip>
          </CuiTraceRow>
          <CuiTraceText :label="$t('event_trace.episode.observations')" :text="trace.curation.observations" />
          <CuiTraceText :label="$t('event_trace.episode.response')" :text="trace.curation.raw" />
        </template>
        <CuiTraceRow v-else empty />
      </CuiTraceGroup>

      <CuiTraceGroup :label="$t('recordings.page.story')">
        <template v-if="trace.story">
          <CuiTraceRow :empty="!trace.story.description && !trace.story.reused && !trace.story.error">
            <template v-if="trace.story.description">
              <span class="basis-full font-semibold">{{ trace.story.description.title }}</span>
              <span class="basis-full">{{ trace.story.description.description }}</span>
            </template>
            <CuiTraceChip v-if="trace.story.reused">{{ $t('event_trace.episode.story_reused') }}</CuiTraceChip>
            <span v-if="trace.story.error" class="basis-full text-red-400">{{ trace.story.error }}</span>
          </CuiTraceRow>
          <CuiTraceRow :label="$t('event_trace.episode.instructions')" :empty="!trace.story.instructions">{{ trace.story.instructions }}</CuiTraceRow>
          <CuiTraceRow :label="$t('assistant_settings.model.label')" :empty="!callMeta(trace.story).length">
            <CuiTraceChip v-for="meta in callMeta(trace.story)" :key="meta">{{ meta }}</CuiTraceChip>
          </CuiTraceRow>
          <CuiTraceText :label="$t('event_trace.episode.observations')" :text="trace.story.observations" />
          <CuiTraceText :label="$t('event_trace.episode.response')" :text="trace.story.raw" />
        </template>
        <CuiTraceRow v-else empty />
      </CuiTraceGroup>

      <CuiTraceGroup :label="$t('event_trace.episode.cut')">
        <CuiTraceRow v-if="!trace.blocks.length" empty />
        <CuiTraceRow v-for="[cameraId, blocks] in blocksByCamera" :key="cameraId" :label="cameraName(cameraId)">
          <CuiTraceChip
            v-for="(block, i) in blocks"
            :key="i"
            v-tooltip.top="block.secondAngle ? { value: $t('event_trace.episode.second_angle') } : undefined"
            :muted="block.secondAngle"
          >
            {{ clock(block.startMs) }}–{{ clock(block.endMs) }}
          </CuiTraceChip>
        </CuiTraceRow>
      </CuiTraceGroup>

      <CuiTraceGroup :label="$t('event_trace.episode.property')">
        <CuiTraceRow :empty="!place">
          <span class="whitespace-pre-line">{{ place }}</span>
        </CuiTraceRow>
      </CuiTraceGroup>
    </template>
  </CuiTraceView>
</template>

<script setup lang="ts">
import { useEpisodeTrace, useEventStore, useRecordingExport } from '@camera.ui/nvr';
import DownloadIcon from '~icons/tabler/download';

import { formatNumber, formatTimeWithSeconds, formatUnit } from '@/common/format.js';
import { textOr } from '@/common/textOr.js';
import { extractErrorMessage } from '@/common/utils.js';
import { buildStoredZip } from '@/utils/zipStore.js';

import type CuiTraceView from '@/components/CuiTrace/CuiTraceView.vue';
import type { TraceSize } from '@/components/CuiTrace/types.js';
import type { DialogRefProps } from '@/composables/useCuiDialog.js';
import type { ZipEntry } from '@/utils/zipStore.js';
import type { EpisodeTrace, EpisodeTraceCall, EpisodeTraceImage } from '@camera.ui/nvr';
import type { EpisodeTraceProps } from './types.js';

interface TraceImage {
  note: string;
  data: Uint8Array<ArrayBuffer>;
  url: string;
  size: TraceSize;
}

const props = defineProps<EpisodeTraceProps>();

const log = useLogger();
const toast = useCuiToast();
const { t } = useI18n();
const dialogRefProps = inject<DialogRefProps>('dialogRefProps')!;
const { isAvailable: nvrAvailable, loadTrace, loadImages } = useEpisodeTrace();
const { exportEpisode } = useRecordingExport();
const eventStore = useEventStore();

const KEPT_COLOR = '#22c55e';
const DROPPED_COLOR = '#ef4444';
const FALLBACK_COLOR = '#eab308';

const viewRef = useTemplateRef<InstanceType<typeof CuiTraceView>>('viewRef');
const trace = shallowRef<EpisodeTrace>();
const images = shallowRef<TraceImage[]>([]);
const status = ref<'loading' | 'ready' | 'empty' | 'unavailable'>('loading');
const imagesLoading = ref(false);
const selectedIndex = ref(0);
const bundleBusy = ref(false);

let loadStarted = false;
let unmounted = false;
const imageUrls: string[] = [];

const selectedImage = computed(() => images.value[selectedIndex.value]);

const stageSize = computed<TraceSize>(() => {
  const share = Math.max(...images.value.map(({ size }) => size.h / size.w));
  return images.value.length > 0 && share < 9 / 16 ? { w: 1, h: share } : { w: 16, h: 9 };
});

const blocksByCamera = computed(() => {
  const groups = new Map<string, EpisodeTrace['blocks']>();
  for (const block of trace.value?.blocks ?? []) {
    const blocks = groups.get(block.cameraId);
    if (blocks) blocks.push(block);
    else groups.set(block.cameraId, [block]);
  }
  return groups;
});

const place = computed(() => {
  const spatial = trace.value?.spatial;
  if (!spatial) return '';
  try {
    const parsed = JSON.parse(spatial) as { place?: string };
    return parsed.place ?? '';
  } catch {
    return '';
  }
});

const verdictText = computed(() => {
  const call = trace.value?.curation;
  if (!call) return '';
  if (call.error) return t('event_trace.episode.call_failed');
  return call.coherent ? t('event_trace.episode.coherent') : t('event_trace.episode.not_coherent');
});

const verdictColor = computed(() => {
  const call = trace.value?.curation;
  if (!call || call.error) return FALLBACK_COLOR;
  return call.coherent ? KEPT_COLOR : DROPPED_COLOR;
});

function cameraName(cameraId: string): string {
  return props.cameraById.get(cameraId)?.name ?? trace.value?.cameras[cameraId] ?? cameraId;
}

function memberName(eventId: string): string {
  const member = trace.value?.members.find((m) => m.eventId === eventId);
  return member ? cameraName(member.cameraId) : eventId;
}

function droppedText(reason: string): string {
  return textOr(`event_trace.dropped.${reason}`, reason);
}

function callMeta(call: EpisodeTraceCall): string[] {
  const out: string[] = [];
  if (call.model) out.push(call.model);
  if (call.attempts) out.push(t('event_trace.episode.attempt_count', { count: call.attempts }));
  if (call.durationMs) out.push(formatUnit(call.durationMs / 1000, 'second', 'narrow'));
  return out;
}

function clock(ms: number): string {
  const total = Math.max(ms - props.episode.startTime, 0) / 1000;
  const minutes = Math.floor(total / 60);
  const seconds = Math.floor(total - minutes * 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

async function load(): Promise<void> {
  imagesLoading.value = true;
  const loading = loadImages(props.episode.id).catch((): EpisodeTraceImage[] => []);
  try {
    const result = await loadTrace(props.episode.id);
    if (!result) {
      status.value = 'empty';
      return;
    }
    trace.value = result;
    status.value = 'ready';
    const list = await loading;
    if (unmounted) return;
    const pictures = await Promise.all(list.filter((image) => image.data?.length).map(openImage));
    images.value = pictures.filter((image) => image !== undefined);
  } catch (error) {
    log.error('Episode trace failed:', error);
    if (status.value === 'loading') status.value = 'unavailable';
  } finally {
    imagesLoading.value = false;
  }
}

async function openImage(image: EpisodeTraceImage): Promise<TraceImage | undefined> {
  const data = new Uint8Array(image.data!);
  const url = URL.createObjectURL(new Blob([data], { type: 'image/jpeg' }));
  imageUrls.push(url);
  const picture = new Image();
  picture.src = url;
  try {
    await picture.decode();
  } catch (error) {
    log.warn('Episode picture could not be read:', error);
    return undefined;
  }
  return { note: image.note, data, url, size: { w: picture.naturalWidth, h: picture.naturalHeight } };
}

async function exportBundle(): Promise<void> {
  const current = trace.value;
  if (bundleBusy.value || !current || !nvrAvailable.value) return;
  bundleBusy.value = true;
  try {
    await download({ filename: `episode-trace-${props.episode.id.slice(0, 8)}.zip`, build: (transfer) => buildBundle(current, transfer) });
  } catch (error) {
    log.error('Episode trace bundle failed:', error);
    toast.add({ severity: 'error', summary: t('event_trace.view.bundle_failed'), detail: extractErrorMessage(error), life: 5000 });
  } finally {
    bundleBusy.value = false;
  }
}

async function buildBundle(current: EpisodeTrace, transfer: DownloadTransfer): Promise<Blob> {
  const encoder = new TextEncoder();
  const entries: ZipEntry[] = [];
  const cameras = Object.fromEntries([...props.cameraById.values()].map((camera) => [camera._id, camera.name]));

  entries.push({ name: 'episode.json', data: encoder.encode(JSON.stringify({ episode: props.episode, cameras }, null, 2)) });
  const { fixture, spatial, images: imageNotes, ...rest } = current;
  entries.push({ name: 'trace.json', data: encoder.encode(JSON.stringify({ ...rest, images: imageNotes.map((image) => image.note) }, null, 2)) });
  entries.push({ name: 'input.json', data: encoder.encode(fixture) });
  if (spatial) entries.push({ name: 'spatial.json', data: encoder.encode(spatial) });

  for (const [index, image] of images.value.entries()) {
    entries.push({ name: `images/${String(index + 1).padStart(2, '0')}.jpg`, data: image.data });
  }
  if (images.value.length > 0) {
    entries.push({ name: 'images/notes.txt', data: encoder.encode(`${images.value.map((image, index) => `${index + 1}. ${image.note}`).join('\n')}\n`) });
  }

  const mosaic = await eventStore.loadEpisodeMosaic(props.episode.id);
  if (mosaic) entries.push({ name: 'mosaic.jpg', data: new Uint8Array(mosaic) });

  const clip = await exportClip(transfer);
  if (clip) entries.push({ name: 'clip.mp4', data: clip });

  return buildStoredZip(entries);
}

async function exportClip(transfer: DownloadTransfer): Promise<Uint8Array<ArrayBuffer> | undefined> {
  try {
    const result = await exportEpisode(props.episode.id);
    const clip = await fetchDownloadBlob(result.url, transfer);
    return new Uint8Array(await clip.arrayBuffer());
  } catch (error) {
    if (transfer.signal.aborted) throw error;
    log.warn('Clip export for the episode bundle failed:', error);
    return undefined;
  }
}

function closesBySwipe(target: Node): boolean {
  return Boolean(viewRef.value?.closesBySwipe(target));
}

function updateHeaderActions(): void {
  if (!dialogRefProps.headerActions) return;
  dialogRefProps.headerActions.value = [
    {
      icon: DownloadIcon,
      tooltip: t('event_trace.view.download_bundle'),
      onClick: () => exportBundle(),
      loading: bundleBusy.value,
      disabled: status.value !== 'ready',
    },
  ];
}

watch(selectedIndex, (index) => {
  viewRef.value?.resetZoom();
  viewRef.value?.showThumb(index);
});

watch(
  nvrAvailable,
  (available) => {
    if (!available || (loadStarted && status.value !== 'unavailable')) return;
    loadStarted = true;
    status.value = 'loading';
    load();
  },
  { immediate: true },
);

watch([status, bundleBusy], updateHeaderActions, { immediate: true });

onBeforeUnmount(() => {
  unmounted = true;
  for (const url of imageUrls) URL.revokeObjectURL(url);
});

defineExpose({
  closesBySwipe,
});
</script>
