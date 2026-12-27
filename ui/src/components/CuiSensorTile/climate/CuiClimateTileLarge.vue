<template>
  <CuiTilePanel fit :icon :title="name" :state="stateText" :color :active="!isOff" :offline="!online">
    <div class="flex flex-col items-center gap-4">
      <CuiClimateDial
        :range="temperatureRange"
        :activity
        :current
        :target="isOff || hasRange ? undefined : targets.target"
        :low="hasRange ? targets.low : undefined"
        :high="hasRange ? targets.high : undefined"
        :value="centerValue"
        :reading
        :disabled="!interactive"
        @input="(knob, value) => setTarget(knob, value, false)"
        @commit="(knob, value) => setTarget(knob, value, true)"
      >
        <template v-if="hasRange">
          <span class="climate-large__range" :style="{ color: coolColor }">{{ degrees(targets.low, temperatureRange.step) }}</span>
          <span class="climate-large__range" :style="{ color: heatColor }">{{ degrees(targets.high, temperatureRange.step) }}</span>
        </template>

        <template v-if="!isOff && !disabled" #bottom>
          <CuiTileButton :icon="MinusIcon" :label="t('sensor_controls.thermostat.colder')" :interactive @click="nudge(targets, -temperatureRange.step, true)" />
          <CuiTileButton :icon="PlusIcon" :label="t('sensor_controls.thermostat.warmer')" :interactive @click="nudge(targets, temperatureRange.step, true)" />
        </template>
      </CuiClimateDial>

      <div v-if="modes.length > 1 && (mode || !disabled)" class="flex flex-col items-center gap-2">
        <div v-if="!disabled" class="flex flex-wrap justify-center gap-3">
          <CuiTileButton
            v-for="value in modes"
            :key="value"
            :icon="modeIcon(value)"
            :label="modeLabel(value)"
            :color="modeColor(value)"
            :active="mode === value"
            :interactive
            @click="setMode(value)"
          />
        </div>
        <span v-if="mode" class="text-xs text-muted">{{ modeLabel(mode) }}</span>
      </div>

      <div v-if="presets.length > 0 || fanModes.length > 0" class="climate-large__choices">
        <div v-if="presets.length > 0" class="flex flex-col gap-1">
          <span class="text-xs font-medium text-muted">{{ propertyLabel(ThermostatProperty.Preset) }}</span>
          <span v-if="disabled" class="text-sm font-semibold">{{ choiceLabel(presets, preset) }}</span>
          <Select
            v-else
            :model-value="preset"
            :options="presets"
            option-label="label"
            option-value="value"
            size="small"
            fluid
            :disabled="!interactive"
            @update:model-value="(value) => send(ThermostatProperty.Preset, value)"
          />
        </div>
        <div v-if="fanModes.length > 0" class="flex flex-col gap-1">
          <span class="text-xs font-medium text-muted">{{ propertyLabel(ThermostatProperty.FanMode) }}</span>
          <span v-if="disabled" class="text-sm font-semibold">{{ choiceLabel(fanModes, fanMode) }}</span>
          <Select
            v-else
            :model-value="fanMode"
            :options="fanModes"
            option-label="label"
            option-value="value"
            size="small"
            fluid
            :disabled="!interactive"
            @update:model-value="(value) => send(ThermostatProperty.FanMode, value)"
          />
        </div>
      </div>

      <div v-if="targetHumidity !== undefined" class="flex flex-col gap-2 w-full">
        <span class="text-xs font-medium text-muted">{{ propertyLabel(ThermostatProperty.TargetHumidity) }}</span>
        <span v-if="disabled" class="text-sm font-semibold tabular-nums">{{ formatPercent(targetHumidity / 100) }}</span>
        <CuiLevelBar
          v-else
          :value="toRatio(targetHumidity, humidityRange)"
          :label="formatPercent(targetHumidity / 100)"
          :aria-label="propertyLabel(ThermostatProperty.TargetHumidity)"
          :color="toneColor('info')"
          :disabled="!interactive"
          @input="(ratio) => setTargetHumidity(fromRatio(ratio, humidityRange), false)"
          @commit="(ratio) => setTargetHumidity(fromRatio(ratio, humidityRange), true)"
        />
      </div>

      <div v-if="toggles.length > 0 && !disabled" class="flex flex-col gap-2 w-full">
        <CuiToggleRow v-for="toggle in toggles" :key="toggle.property" :label="toggle.label">
          <ToggleSwitch :model-value="toggle.value" :disabled="!interactive" @update:model-value="(value) => send(toggle.property, value)" />
        </CuiToggleRow>
      </div>

      <CuiMeasurementTrend :sensor :property="names.current" :format="reportedDegrees" />
    </div>
  </CuiTilePanel>
</template>

<script setup lang="ts">
import { ThermostatProperty } from '@camera.ui/sdk';
import MinusIcon from '~icons/mdi/minus';
import PlusIcon from '~icons/mdi/plus';

import { formatPercent } from '@/common/format.js';
import { sensorIcon, toneColor } from '@/common/sensorDisplay.js';

import CuiLevelBar from '../frame/CuiLevelBar.vue';
import CuiTileButton from '../frame/CuiTileButton.vue';
import CuiTilePanel from '../frame/CuiTilePanel.vue';
import CuiMeasurementTrend from '../measurement/CuiMeasurementTrend.vue';
import { fromRatio, toRatio } from '../range.js';
import { useTileSensor } from '../useTileSensor.js';
import CuiClimateDial from './CuiClimateDial.vue';
import { modeColor, modeIcon } from './modes.js';
import { useClimate } from './useClimate.js';

import type { SensorTileProps, TileOption } from '../types.js';

const props = defineProps<SensorTileProps>();

const { t } = useI18n();

const { name, online, interactive } = useTileSensor(props);
const {
  mode,
  modes,
  isOff,
  hasRange,
  activity,
  color,
  temperatureRange,
  humidityRange,
  current,
  humidity,
  targets,
  targetHumidity,
  presets,
  preset,
  fanModes,
  fanMode,
  toggles,
  stateText,
  nudge,
  setTarget,
  setTargetHumidity,
  setMode,
  send,
  modeLabel,
  propertyLabel,
  degrees,
  reportedDegrees,
  names,
} = useClimate(() => props.sensor);

const heatColor = toneColor('warn');
const coolColor = toneColor('info');

const icon = computed(() => sensorIcon(props.sensor.type, props.sensor));
const centerValue = computed(() => {
  if (!isOff.value) return degrees(targets.value.target, temperatureRange.value.step);
  return current.value === undefined ? '–' : degrees(current.value);
});
const reading = computed(() => {
  const parts = [
    isOff.value ? t('sensor_states.shared.current') : current.value !== undefined && t('sensor_states.shared.current_value', { value: degrees(current.value) }),
  ];
  if (humidity.value !== undefined) parts.push(t('sensor_states.thermostat.humidity', { value: formatPercent(humidity.value / 100) }));
  return parts.filter(Boolean).join(' · ');
});

function choiceLabel(options: TileOption[], value: string | undefined) {
  return options.find((option) => option.value === value)?.label ?? value;
}
</script>

<style scoped>
.climate-large__range {
  font-size: 1.75rem;
  font-weight: 600;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.climate-large__choices {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
  gap: 0.75rem;
  width: 100%;
}
</style>
