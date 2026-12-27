<template>
  <CuiTilePanel fit :icon :title="name" :state="summary" :color="lightColor" :active="lit" :offline="!online">
    <template v-if="hasBrightness" #actions>
      <CuiTileButton :icon="PowerIcon" :label="t('sensor_controls.tile.toggle')" :color="lightColor" :active="lit" :interactive @click="toggle" />
    </template>

    <CuiLevelBar
      v-if="hasBrightness && !disabled"
      :value="lit ? level : 0"
      :label="lit ? formatPercent(percent / 100) : stateText"
      :aria-label="t('sensor_types.property.brightness')"
      :color="lightColor"
      :disabled="!interactive"
      @input="inputLevel"
      @commit="commitLevel"
    />

    <div v-else-if="!hasBrightness" class="flex justify-center py-3">
      <CuiTileButton hero :icon="PowerIcon" :label="t('sensor_controls.tile.toggle')" :color="lightColor" :active="lit" :interactive @click="toggle" />
    </div>

    <SelectButton
      v-if="hasTemperature && hasColor && !disabled"
      :model-value="mode"
      :options="modes"
      option-label="label"
      option-value="value"
      :allow-empty="false"
      :disabled="!interactive"
      size="small"
      fluid
      @update:model-value="setMode"
    />

    <CuiLightTemperature
      v-if="hasTemperature && (!hasColor || mode === 'white') && !disabled"
      :kelvin
      :range="temperatureRange"
      :disabled="!interactive"
      @input="inputTemperature"
      @commit="commitTemperature"
    />

    <CuiLightColorWheel
      v-if="hasColor && (!hasTemperature || mode === 'color') && !disabled"
      :color="hueSaturation"
      :disabled="!interactive"
      @input="inputColor"
      @commit="commitColor"
    />

    <CuiTileHistoryTimeline :sensor :property="LightProperty.On" />
  </CuiTilePanel>
</template>

<script setup lang="ts">
import { LightProperty } from '@camera.ui/sdk';
import PowerIcon from '~icons/lucide/power';

import { formatPercent } from '@/common/format.js';
import { sensorIcon } from '@/common/sensorDisplay.js';

import CuiLevelBar from '../frame/CuiLevelBar.vue';
import CuiTileButton from '../frame/CuiTileButton.vue';
import CuiTileHistoryTimeline from '../frame/CuiTileHistoryTimeline.vue';
import CuiTilePanel from '../frame/CuiTilePanel.vue';
import { useTileSensor } from '../useTileSensor.js';
import CuiLightColorWheel from './CuiLightColorWheel.vue';
import CuiLightTemperature from './CuiLightTemperature.vue';
import { useLight } from './useLight.js';

import type { SensorTileProps } from '../types.js';

const props = defineProps<SensorTileProps>();

const { t } = useI18n();

const { name, online, interactive } = useTileSensor(props);
const {
  lit,
  hasBrightness,
  hasTemperature,
  hasColor,
  mode,
  temperatureRange,
  level,
  percent,
  temperature,
  color,
  lightColor,
  stateText,
  summary,
  toggle,
  inputLevel,
  commitLevel,
  inputTemperature,
  commitTemperature,
  inputColor,
  commitColor,
  setMode,
} = useLight(() => props.sensor);

const icon = computed(() => sensorIcon(props.sensor.type, props.sensor));
const kelvin = temperature.value;
const hueSaturation = color.value;
const modes = computed(() => [
  { label: t('sensor_states.light.temperature'), value: 'white' },
  { label: t('sensor_states.light.color'), value: 'color' },
]);
</script>
