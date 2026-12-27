<template>
  <CuiTilePanel fit :icon :title="name" :state="t(`sensor_types.type.${sensor.type}`)" :color :active="isOpen" :offline="!online">
    <div class="flex flex-col items-center gap-4">
      <CuiValveScene class="tile-art" :ratio :flowing="isOpen" />

      <CuiTileReading :state="stateText" :detail="sinceText ?? ''" />

      <div v-if="!disabled" class="flex flex-wrap justify-center gap-4">
        <CuiTileControl :caption="t('sensor_controls.valve.open')">
          <CuiHoldButton
            :icon="OpenIcon"
            :label="t('sensor_controls.valve.open')"
            :color
            :active="isOpen"
            :guarded="gas && !isOpen"
            :interactive
            @press="open"
            @hint="hint = $event"
          />
        </CuiTileControl>
        <CuiTileControl :caption="t('sensor_controls.valve.close')">
          <CuiTileButton :icon="CloseIcon" :label="t('sensor_controls.valve.close')" :interactive @click="close" />
        </CuiTileControl>
      </div>
      <span v-if="hint" class="text-xs text-muted">{{ t('sensor_controls.valve.hold_to_open') }}</span>

      <div v-if="hasPosition" class="flex flex-col gap-2 w-full">
        <span class="text-xs font-medium text-muted">{{ propertyLabel(ValveProperty.TargetPosition) }}</span>
        <CuiLevelBar
          v-if="!disabled"
          :value="ratio"
          :label="formatPercent(position / 100)"
          :aria-label="propertyLabel(ValveProperty.TargetPosition)"
          :color
          :disabled="!interactive || (gas && !isOpen)"
          @input="inputPosition"
          @commit="commitPosition"
        />
        <span v-else class="text-sm font-semibold tabular-nums">{{ formatPercent(position / 100) }}</span>
      </div>

      <div v-if="hasDuration" class="flex flex-col gap-1 w-full">
        <span class="text-xs font-medium text-muted">{{ propertyLabel(ValveProperty.Duration) }}</span>
        <SelectButton
          v-if="!disabled"
          :model-value="duration.value.value"
          :options="durations"
          option-label="label"
          option-value="value"
          :allow-empty="false"
          :disabled="!interactive"
          size="small"
          fluid
          @update:model-value="setDuration"
        />
        <span v-else class="text-sm font-semibold tabular-nums">{{ durationLabel ?? '--' }}</span>
      </div>

      <CuiTileTimeline :sensor :property="ValveProperty.CurrentState" :entries :now :color-of="timelineColor" />
    </div>
  </CuiTilePanel>
</template>

<script setup lang="ts">
import { ValveProperty } from '@camera.ui/sdk';
import CloseIcon from '~icons/mdi/valve-closed';
import OpenIcon from '~icons/mdi/valve-open';

import { formatPercent } from '@/common/format.js';
import { sensorIcon } from '@/common/sensorDisplay.js';

import CuiHoldButton from '../frame/CuiHoldButton.vue';
import CuiLevelBar from '../frame/CuiLevelBar.vue';
import CuiTileButton from '../frame/CuiTileButton.vue';
import CuiTileControl from '../frame/CuiTileControl.vue';
import CuiTilePanel from '../frame/CuiTilePanel.vue';
import CuiTileReading from '../frame/CuiTileReading.vue';
import CuiTileTimeline from '../frame/CuiTileTimeline.vue';
import { useSensorHistory } from '../useSensorHistory.js';
import { useSensorSettings } from '../useSensorSettings.js';
import { useTileSensor } from '../useTileSensor.js';
import CuiValveScene from './CuiValveScene.vue';
import { useValve } from './useValve.js';

import type { SensorTileProps } from '../types.js';

const props = defineProps<SensorTileProps>();

const { t } = useI18n();

const { name, online, interactive } = useTileSensor(props);
const { propertyLabel } = useSensorSettings(() => props.sensor);
const {
  gas,
  color,
  hasPosition,
  hasDuration,
  isOpen,
  position,
  ratio,
  duration,
  stateText,
  open,
  close,
  inputPosition,
  commitPosition,
  setDuration,
  durations,
  timelineColor,
} = useValve(() => props.sensor);
const { entries, now, sinceText } = useSensorHistory(
  () => props.sensor,
  () => ValveProperty.CurrentState,
);

const hint = ref(false);
const icon = computed(() => sensorIcon(props.sensor.type, props.sensor));
const durationLabel = computed(() => durations.value.find((option) => option.value === duration.value.value)?.label);
</script>
