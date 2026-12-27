<template>
  <div class="history-head">
    <span class="text-xs font-medium text-muted">{{ label }}</span>
    <Button text size="small" severity="secondary" :label="t('common.section.history')" @click="openHistory">
      <template #icon>
        <HistoryIcon class="history-head__icon" />
      </template>
    </Button>
  </div>
</template>

<script setup lang="ts">
import HistoryIcon from '~icons/mdi/history';

import { liveHistoryTarget, useSensorHistoryDialog } from '@/components/CuiDialog/templates/SensorHistory/useSensorHistoryDialog.js';

import type { CuiTileHistoryHeadProps } from './types.js';

const props = defineProps<CuiTileHistoryHeadProps>();

const { t } = useI18n();
const openSensorHistory = useSensorHistoryDialog();

function openHistory() {
  openSensorHistory(liveHistoryTarget(props.sensor));
}
</script>

<style scoped>
.history-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.history-head__icon {
  width: 1rem;
  height: 1rem;
}
</style>
