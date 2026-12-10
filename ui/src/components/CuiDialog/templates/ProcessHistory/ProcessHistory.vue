<template>
  <div class="flex flex-col gap-6">
    <ProcessHistoryChart v-model:index="index" :label="$t('components.process_table.title_cpu')" :times="times" :values="series('cpuLoad')" />
    <ProcessHistoryChart v-model:index="index" :label="$t('components.process_table.title_memory')" :times="times" :values="series('memLoad')" />
  </div>
</template>

<script setup lang="ts">
import ProcessHistoryChart from './ProcessHistoryChart.vue';

import type { ProcessInfo } from '@shared/types';
import type { ProcessHistoryProps } from './types.js';

const props = defineProps<ProcessHistoryProps>();

const metrics = useMetricsSocket();

const index = ref<number>();

const history = computed<ProcessInfo[]>(() => {
  if (props.kind === 'system') return metrics.systemProcessInfo.value;
  if (props.kind === 'core') return metrics.coreProcessInfos.value[props.name as keyof typeof metrics.coreProcessInfos.value] ?? [];
  if (props.kind === 'plugins') return metrics.pluginsProcessInfos.value[props.name] ?? [];
  return metrics.frameWorkersProcessInfos.value[props.name] ?? [];
});

const times = computed(() => history.value.map((info) => info.timestamp));

function series(key: 'cpuLoad' | 'memLoad'): number[] {
  return history.value.map((info) => parseFloat(info[key]) || 0);
}
</script>
