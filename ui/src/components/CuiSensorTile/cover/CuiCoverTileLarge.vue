<template>
  <CuiTilePanel fit :icon :title="name" :state="summary" :color :active="isOpen || obstructed" :offline="!online">
    <div class="flex justify-center">
      <CuiCoverScene
        :kind
        :open-ratio="openRatio"
        :tilt="hasTilt ? tilt : undefined"
        :obstructed
        :draggable="hasPosition && interactive"
        @input="(ratio) => inputPosition(Math.round(ratio * 100))"
        @commit="(ratio) => commitPosition(Math.round(ratio * 100))"
      />
    </div>

    <div v-if="!disabled" class="flex justify-center gap-4">
      <CuiTileButton :icon="OpenIcon" :label="t('sensor_controls.cover.open')" :color :active="current === CoverState.Opening" :interactive v-on="listeners('up')" />
      <CuiTileButton v-if="canStop" :icon="StopIcon" :label="t('sensor_controls.cover.stop')" :color :interactive @click="stop" />
      <CuiTileButton :icon="CloseIcon" :label="t('sensor_controls.cover.close')" :color :active="current === CoverState.Closing" :interactive v-on="listeners('down')" />
    </div>

    <div v-if="hasTilt" class="flex flex-col gap-2">
      <span class="text-xs font-medium text-muted">{{ t('sensor_controls.cover.slats') }}</span>
      <span v-if="disabled" class="text-sm font-semibold tabular-nums">{{ formatPercent(tilt / 100) }}</span>
      <CuiLevelBar
        v-else
        :value="tilt / 100"
        :label="formatPercent(tilt / 100)"
        :aria-label="t('sensor_controls.cover.slats')"
        :color
        :disabled="!interactive"
        @input="(ratio) => inputTilt(Math.round(ratio * 100))"
        @commit="(ratio) => commitTilt(Math.round(ratio * 100))"
      />
    </div>

    <CuiMeasurementTrend v-if="hasPosition" :sensor :property="CoverProperty.CurrentPosition" :format="(value) => formatPercent(value / 100)" />
    <CuiTileHistoryTimeline v-else :sensor :property="CoverProperty.CurrentState" :color-of="timelineColor" />
  </CuiTilePanel>
</template>

<script setup lang="ts">
import { CoverProperty, CoverState } from '@camera.ui/sdk';
import CloseIcon from '~icons/lucide/chevrons-down';
import OpenIcon from '~icons/lucide/chevrons-up';
import StopIcon from '~icons/lucide/square';

import { formatPercent } from '@/common/format.js';
import { sensorIcon } from '@/common/sensorDisplay.js';

import CuiLevelBar from '../frame/CuiLevelBar.vue';
import CuiTileButton from '../frame/CuiTileButton.vue';
import CuiTileHistoryTimeline from '../frame/CuiTileHistoryTimeline.vue';
import CuiTilePanel from '../frame/CuiTilePanel.vue';
import CuiMeasurementTrend from '../measurement/CuiMeasurementTrend.vue';
import { useTileSensor } from '../useTileSensor.js';
import CuiCoverScene from './CuiCoverScene.vue';
import { useCover, useCoverPress } from './useCover.js';

import type { SensorTileProps } from '../types.js';

const props = defineProps<SensorTileProps>();

const { t } = useI18n();

const { name, online, interactive } = useTileSensor(props);
const cover = useCover(() => props.sensor);
const {
  kind,
  hasPosition,
  hasTilt,
  canStop,
  current,
  obstructed,
  tilt,
  isOpen,
  openRatio,
  color,
  summary,
  stop,
  inputPosition,
  commitPosition,
  inputTilt,
  commitTilt,
  timelineColor,
} = cover;

const { listeners } = useCoverPress(cover, () => interactive.value);

const icon = computed(() => sensorIcon(props.sensor.type, props.sensor));
</script>
