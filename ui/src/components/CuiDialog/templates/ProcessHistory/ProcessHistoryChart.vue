<template>
  <div class="flex flex-col gap-2 min-w-0">
    <div class="flex flex-col">
      <span class="text-sm text-muted">{{ label }}</span>
      <span class="text-xl font-bold tabular-nums">{{ headline === undefined ? '—' : format(headline) }}</span>
    </div>

    <div
      class="relative h-40 touch-pan-y"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerleave="onPointerLeave"
      @pointerup="onPointerEnd"
      @pointercancel="onPointerEnd"
    >
      <Line v-if="values.length" ref="lineRef" :data="chartData" :options="chartOptions" :plugins="[crosshair]" />
      <div v-else class="flex h-full items-center justify-center text-sm text-muted">{{ $t('components.charts.no_data') }}</div>
    </div>

    <CuiChartTooltip :anchor="tip && anchor" :title="tip?.title" :rows="tip?.rows" />
  </div>
</template>

<script setup lang="ts">
import { CategoryScale, Chart as ChartJS, Filler, LinearScale, LineElement, PointElement } from 'chart.js';
import { Line } from 'vue-chartjs';

import { hoverActive } from '@/plugins/hover.js';
import { PROCESS_HISTORY_AXIS, PROCESS_HISTORY_COLOR } from './types.js';

import type { ChartTooltipAnchor } from '@/components/CuiChartTooltip/types.js';
import type { ChartData, ChartOptions, Plugin } from 'chart.js';
import type { ProcessHistoryChartEmits, ProcessHistoryChartProps } from './types.js';

ChartJS.register(CategoryScale, LinearScale, LineElement, PointElement, Filler);

const props = defineProps<ProcessHistoryChartProps>();

const emit = defineEmits<ProcessHistoryChartEmits>();

const { locale } = useI18n();
const { theme } = storeToRefs(useThemeStore());

const lineRef = useTemplateRef<{ chart: ChartJS<'line'> | null }>('lineRef');
const anchor = shallowRef<ChartTooltipAnchor>();
const pointed = ref(false);

let touching = false;

const crosshair: Plugin<'line'> = {
  id: 'crosshair',
  afterDatasetsDraw(chart) {
    const element = chart.getActiveElements()[0]?.element;
    if (!element) return;
    const { ctx, chartArea } = chart;
    ctx.save();
    ctx.strokeStyle = `${PROCESS_HISTORY_COLOR}99`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(element.x, chartArea.top);
    ctx.lineTo(element.x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  },
};

const headline = computed(() => (props.index !== undefined && !pointed.value ? props.values[props.index] : props.values.at(-1)));
const clock = computed(() => new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));

const chartData = computed<ChartData<'line'>>(() => ({
  labels: props.times.map((time) => clock.value.format(time)),
  datasets: [
    {
      data: [...props.values],
      borderColor: PROCESS_HISTORY_COLOR,
      backgroundColor: `${PROCESS_HISTORY_COLOR}1f`,
      borderWidth: 2,
      pointRadius: 0,
      pointHoverRadius: 4,
      pointBackgroundColor: PROCESS_HISTORY_COLOR,
      fill: true,
      tension: 0.3,
    },
  ],
}));

const chartOptions = computed<ChartOptions<'line'>>(() => {
  const { grid, ticks } = PROCESS_HISTORY_AXIS[theme.value];
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    events: [],
    plugins: { legend: { display: false }, tooltip: { enabled: false } },
    scales: {
      x: { grid: { display: false }, border: { color: grid }, ticks: { color: ticks, maxTicksLimit: 6, maxRotation: 0, autoSkipPadding: 16 } },
      y: {
        beginAtZero: true,
        grid: { color: grid },
        border: { display: false },
        ticks: { color: ticks, maxTicksLimit: 4, callback: (value) => format(Number(value)) },
      },
    },
  };
});

const tip = computed(() => {
  const { index } = props;
  if (!pointed.value || index === undefined || props.times[index] === undefined) return undefined;
  return {
    title: new Date(props.times[index]).toLocaleTimeString(locale.value, { hour: '2-digit', minute: '2-digit' }),
    rows: [{ text: format(props.values[index]) }],
  };
});

watch(
  () => props.index,
  (index) => {
    const chart = lineRef.value?.chart;
    if (!chart) return;
    const element = index === undefined ? undefined : chart.getDatasetMeta(0).data[index];
    chart.setActiveElements(element ? [{ datasetIndex: 0, index: index! }] : []);
    chart.render();
    const box = chart.canvas.getBoundingClientRect();
    anchor.value = element ? { x: box.left + element.x, top: box.top, bottom: box.bottom } : undefined;
  },
);

function indexAt(event: PointerEvent): number | undefined {
  const chart = lineRef.value?.chart;
  const elements = chart?.getDatasetMeta(0).data;
  if (!chart || !elements?.length) return undefined;
  const x = event.clientX - chart.canvas.getBoundingClientRect().left;
  return elements.reduce((best, element, index) => (Math.abs(element.x - x) < Math.abs(elements[best].x - x) ? index : best), 0);
}

function point(event: PointerEvent): void {
  pointed.value = true;
  emit('update:index', indexAt(event));
}

function unpoint(): void {
  pointed.value = false;
  emit('update:index', undefined);
}

function onPointerDown(event: PointerEvent): void {
  if (event.pointerType !== 'touch') return;
  touching = true;
  point(event);
}

function onPointerMove(event: PointerEvent): void {
  if (event.pointerType === 'touch' ? touching : hoverActive()) point(event);
}

function onPointerLeave(event: PointerEvent): void {
  if (event.pointerType !== 'touch') unpoint();
}

function onPointerEnd(event: PointerEvent): void {
  if (event.pointerType !== 'touch') return;
  touching = false;
  unpoint();
}

function format(value: number): string {
  return `${value.toLocaleString(locale.value, { maximumFractionDigits: 1 })} %`;
}
</script>
