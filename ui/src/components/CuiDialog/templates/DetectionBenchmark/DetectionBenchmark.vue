<template>
  <div class="flex flex-col gap-4">
    <span class="text-sm text-pretty">{{ $t('metrics.benchmark.description') }}</span>

    <div v-if="!result" class="flex flex-col">
      <div class="flex justify-end">
        <Button
          severity="secondary"
          text
          class="cui-button-small"
          :label="allSelected ? $t('common.action.deselect_all') : $t('common.action.select_all')"
          @click="toggleAll"
        />
      </div>

      <div v-for="camera in cameras" :key="camera" class="cui-list-item">
        <CuiListItem :active="selected.includes(camera)" class="h-14" @click="toggle(camera)">
          <span>{{ camera }}</span>

          <template #append>
            <ToggleSwitch :model-value="selected.includes(camera)" @update:model-value="toggle(camera)" />
          </template>
        </CuiListItem>
      </div>
    </div>

    <div v-else class="flex flex-col gap-2">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1 min-w-0">
          <Button v-if="pages.length > 1" severity="secondary" text rounded class="cui-icon-md" @click="page = (page - 1 + pages.length) % pages.length">
            <template #icon>
              <i-mdi:chevron-left />
            </template>
          </Button>
          <span class="text-sm font-semibold text-color truncate">{{ pages[page].title }}</span>
          <Button v-if="pages.length > 1" severity="secondary" text rounded class="cui-icon-md" @click="page = (page + 1) % pages.length">
            <template #icon>
              <i-mdi:chevron-right />
            </template>
          </Button>
        </div>

        <Button v-tooltip.left="$t('common.action.copy')" severity="secondary" text rounded class="cui-icon-md" @click="copyResult">
          <template #icon>
            <i-mdi:content-copy />
          </template>
        </Button>
      </div>

      <CuiDataTable :value="pages[page].rows" :rows="pages[page].rows.length" :pt="tablePtOptions" striped-rows :show-headers="false" class="w-full">
        <Column field="label">
          <template #body="{ data }">
            <span :class="['text-color', { 'font-semibold': data.host }]">{{ data.label }}</span>
          </template>
        </Column>
        <Column field="value" style="text-align: right">
          <template #body="{ data }">
            <span v-if="data.details?.length" v-tooltip.left="{ value: data.details.join(' · ') }" class="font-medium underline decoration-dotted">
              {{ data.value }}
            </span>
            <span v-else class="font-medium">{{ data.value }}</span>
          </template>
        </Column>
      </CuiDataTable>
    </div>
  </div>
</template>

<script setup lang="ts">
import { FrameWorkerQuery } from '@/api/routes/frameWorkers.js';
import { formatNumber, formatUnit } from '@/common/format.js';

import type { CustomDialogComponent, DialogRefProps } from '@/composables/useCuiDialog.js';
import type { BenchmarkHost, ObjectBenchmarkResult, ObjectBenchmarkRun } from '@shared/types';
import type { DataTablePassThroughOptions } from 'openvue';
import type { DetectionBenchmarkProps } from './types.js';

const props = defineProps<DetectionBenchmarkProps>();

const { t } = useI18n();
const toast = useCuiToast();
const { copy } = useClipboard();
const dialogRefProps = inject<DialogRefProps>('dialogRefProps')!;

const tablePtOptions: DataTablePassThroughOptions = {
  bodyRow: {
    class: 'text-sm text-secondary',
  },
};

const { mutateAsync: runBenchmark } = new FrameWorkerQuery().benchmarkObjectDetectionQuery();

const selected = ref<string[]>([]);
const result = ref<ObjectBenchmarkRun>();
const page = ref(0);

const allSelected = computed(() => props.cameras.length > 0 && selected.value.length === props.cameras.length);

const pages = computed(() => {
  const run = result.value;
  if (!run) return [];

  const overview = [
    ...run.hosts.map(hostRow),
    { label: t('common.noun.cameras'), value: String(run.total.cameras) },
    { label: t('metrics.benchmark.calls'), value: `${run.total.iterations}${run.total.failed > 0 ? ` (+${run.total.failed} ✗)` : ''}` },
    { label: t('metrics.benchmark.calls_at_once'), value: String(run.total.concurrency) },
    ...effectiveRow(run.cameras.every((camera) => camera.effectiveConcurrency !== undefined) ? run.total.effectiveConcurrency : undefined),
    { label: t('common.field.duration'), value: formatUnit(run.total.totalMs / 1000, 'second') },
    { label: t('metrics.benchmark.detections'), value: perSecond(run.total.perSecond) },
    ...(run.hosts.length > 1 ? [] : [{ label: t('metrics.benchmark.per_camera'), value: perSecond(run.total.perSecond / Math.max(1, run.total.cameras)) }]),
    { label: t('metrics.benchmark.time_in_plugin'), value: formatUnit(run.total.handlerMs, 'millisecond') },
  ];

  return [{ title: t('cameras.page.all'), rows: overview }, ...run.cameras.map((camera) => ({ title: camera.camera, rows: cameraRows(camera) }))];
});

function hostRow(host: BenchmarkHost) {
  const system = host.system;
  const details = system
    ? [
        `${t('common.field.cpu')}: ${system.cpu} (${system.cores})`,
        `${t('metrics.benchmark.gpu')}: ${system.gpu ?? '-'}`,
        `${t('common.field.memory')}: ${formatUnit(system.memoryGb, 'gigabyte')}`,
        `${t('common.field.operating_system')}: ${system.os}`,
        `camera.ui: ${system.version}`,
      ]
    : [];

  return { label: t('metrics.benchmark.host'), value: host.worker ?? t('common.noun.server'), host: true, details };
}

function cameraRows(camera: ObjectBenchmarkResult) {
  return [
    { label: t('metrics.benchmark.host'), value: camera.worker ?? t('common.noun.server'), host: true },
    { label: t('metrics.column.object'), value: camera.plugin },
    { label: t('metrics.benchmark.runtime'), value: camera.runtime ?? '-' },
    ...(camera.models ?? []).map((model) => ({
      label: model.role ? `${t('metrics.benchmark.model')} (${model.role})` : t('metrics.benchmark.model'),
      value: [model.name, model.device, model.precision].filter(Boolean).join(' · '),
    })),
    { label: t('metrics.benchmark.model_input'), value: camera.input },
    { label: t('metrics.benchmark.calls'), value: `${camera.iterations}${camera.failed > 0 ? ` (+${camera.failed} ✗)` : ''}` },
    { label: t('metrics.benchmark.calls_at_once'), value: String(camera.concurrency) },
    ...effectiveRow(camera.effectiveConcurrency),
    { label: t('common.field.duration'), value: formatUnit(camera.totalMs / 1000, 'second') },
    { label: t('metrics.benchmark.detections'), value: perSecond(camera.perSecond) },
    { label: t('metrics.benchmark.time_in_plugin'), value: formatUnit(camera.handlerMs, 'millisecond') },
  ];
}

function effectiveRow(effectiveConcurrency?: number) {
  return effectiveConcurrency === undefined ? [] : [{ label: t('metrics.benchmark.in_plugin_at_once'), value: String(effectiveConcurrency) }];
}

function perSecond(value: number): string {
  return `${formatNumber(value, { maximumFractionDigits: 1 })}/s`;
}

function toggle(camera: string) {
  selected.value = selected.value.includes(camera) ? selected.value.filter((name) => name !== camera) : [...selected.value, camera];
}

function toggleAll() {
  selected.value = allSelected.value ? [] : [...props.cameras];
}

async function copyResult() {
  const asText = (entry: (typeof pages.value)[number]) =>
    [entry.title, ...entry.rows.flatMap((row) => [`${row.label}: ${row.value}`, ...(('details' in row && row.details) || [])])].join('\n');
  const text = page.value === 0 ? pages.value.map(asText).join('\n\n---\n\n') : asText(pages.value[page.value]);

  await copy(text);
  toast.add({ severity: 'success', detail: t('common.message.copied'), life: 3000 });
}

async function onConfirm(): Promise<void | null> {
  try {
    result.value = await runBenchmark({ cameras: selected.value });
    if (dialogRefProps.hideConfirmButton) dialogRefProps.hideConfirmButton.value = true;
    return null;
  } catch (error: any) {
    toast.add({ severity: 'error', detail: error?.response?.data?.message ?? error?.message, life: 5000 });
  }
}

watchEffect(() => {
  if (dialogRefProps.disabled) dialogRefProps.disabled.value = selected.value.length === 0;
});

defineExpose<CustomDialogComponent>({ onConfirm });
</script>
