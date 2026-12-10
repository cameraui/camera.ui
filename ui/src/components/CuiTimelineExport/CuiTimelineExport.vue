<template>
  <Button
    v-tooltip.left="{ value: timelapseTooltip }"
    rounded
    severity="secondary"
    :disabled="timelapseDisabled"
    :label="timelapse > 0 ? TIMELAPSE_OPTIONS[timelapse] : undefined"
    class="shadow-md pointer-events-auto !text-xs !font-semibold"
    :class="horizontal ? 'cui-button-small' : 'w-[42px] h-[42px]'"
    @click="cycleTimelapse"
  >
    <template v-if="timelapse === 0" #icon>
      <i-tabler:clock-play width="100%" height="100%" class="opacity-40" />
    </template>
  </Button>
  <Button
    v-tooltip.left="{ value: $t('components.player.export_selection') }"
    rounded
    severity="success"
    :loading="exporting"
    class="shadow-md pointer-events-auto"
    :class="horizontal ? 'cui-button-small' : 'w-[42px] h-[42px]'"
    @click="onExportClick"
  >
    <template #icon>
      <i-tabler:download width="100%" height="100%" />
    </template>
  </Button>
  <CuiMenu ref="qualityMenuRef" :items="qualityItems" />
</template>

<script setup lang="ts">
import { useRecordingExport } from '@camera.ui/nvr';

import { extractErrorMessage } from '@/common/utils.js';
import { EXPORT_DAY_MS, exportDaySlices, formatExportSize } from '@/utils/exportSlices.js';
import { EXPORT_QUALITIES, TIMELAPSE_OPTIONS } from './types.js';

import type { MenuItem } from '../CuiMenu/types.js';
import type { CuiTimelineExportProps, ExportQuality } from './types.js';

const props = defineProps<CuiTimelineExportProps>();

const { t } = useI18n();
const log = useLogger();
const toast = useCuiToast();
const { isAvailable, exportRange, exportBatch, estimateBatch } = useRecordingExport();

const qualityMenuRef = useTemplateRef('qualityMenuRef');
const timelapse = ref(0);
const exporting = ref(false);
const estimating = ref(false);
const sizes = ref<Record<ExportQuality, number> | null>(null);
let estimateRun = 0;

const selection = computed(() => {
  const startMs = props.timeline?.trimStartMs;
  const endMs = props.timeline?.trimEndMs;
  return startMs && endMs ? { startMs: Math.floor(startMs), endMs: Math.ceil(endMs) } : null;
});

const durationMs = computed(() => {
  if (!selection.value) return 0;
  return props.timeline?.trimRecordingDurationMs ?? selection.value.endMs - selection.value.startMs;
});

const timelapseDisabled = computed(() => durationMs.value < 60 * 60 * 1000);

const timelapseTooltip = computed(() => {
  if (timelapseDisabled.value) return t('components.player.timelapse_min_duration');
  if (timelapse.value === 0) return t('components.player.timelapse_off');
  return `${t('components.player.timelapse')}: ${TIMELAPSE_OPTIONS[timelapse.value]}`;
});

const qualityItems = computed<MenuItem[]>(() =>
  EXPORT_QUALITIES.map((quality) => ({
    key: quality,
    label: t(`views.recordings.export.quality_${quality}`),
    description: sizeLabel(quality),
    onClick: () => exportSelection(quality),
  })),
);

function sizeLabel(quality: ExportQuality): string | undefined {
  if (timelapse.value > 0) return undefined;
  if (estimating.value) return t('views.recordings.export.estimating');
  return sizes.value?.[quality] ? formatExportSize(sizes.value[quality]) : undefined;
}

function cycleTimelapse(): void {
  if (timelapseDisabled.value) return;
  timelapse.value = (timelapse.value + 1) % TIMELAPSE_OPTIONS.length;
}

function onExportClick(event: MouseEvent): void {
  if (sizes.value?.best && sizes.value.best === sizes.value.smallest) exportSelection('best');
  else qualityMenuRef.value?.toggleMenu(event);
}

async function estimateSizes(): Promise<void> {
  const run = ++estimateRun;
  sizes.value = null;
  if (!selection.value || !isAvailable.value) {
    estimating.value = false;
    return;
  }
  const slices = exportDaySlices(selection.value.startMs, selection.value.endMs);
  estimating.value = true;
  try {
    const [best, smallest] = await Promise.all(EXPORT_QUALITIES.map((quality) => estimateBatch({ cameras: [props.cameraId], slices, quality })));
    if (run === estimateRun) sizes.value = { best: best.totalBytes, smallest: smallest.totalBytes };
  } catch (error) {
    log.warn('Export estimate failed:', error);
  } finally {
    if (run === estimateRun) estimating.value = false;
  }
}

async function exportSelection(quality: ExportQuality): Promise<void> {
  if (!selection.value || !isAvailable.value) return;
  const { startMs, endMs } = selection.value;

  const setting = TIMELAPSE_OPTIONS[timelapse.value];
  const timelapseIntervalSec = setting === 'Off' ? 0 : parseInt(setting) * 60;

  exporting.value = true;
  try {
    const result =
      endMs - startMs > EXPORT_DAY_MS
        ? await exportBatch({
            cameras: [props.cameraId],
            slices: exportDaySlices(startMs, endMs),
            quality,
            timelapseIntervalSec,
          })
        : await exportRange(props.cameraId, startMs, endMs, {
            timelapseIntervalSec: timelapseIntervalSec || undefined,
            sourceRole: quality === 'smallest' ? 'low' : undefined,
          });
    await download({ url: result.url, filename: result.filename });
  } catch (error) {
    log.error('Export failed:', error);
    toast.add({ severity: 'error', summary: t('views.recordings.download_failed'), detail: extractErrorMessage(error), life: 5000 });
  } finally {
    exporting.value = false;
  }
}

watchDebounced([selection, () => props.cameraId, isAvailable], estimateSizes, { debounce: 350, immediate: true, deep: true });

watch(timelapseDisabled, (disabled) => {
  if (disabled) timelapse.value = 0;
});
</script>
