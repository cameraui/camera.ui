import { sensorMeta, ThermostatAction, ThermostatMode, ThermostatProperty } from '@camera.ui/sdk';

import { formatNumber } from '@/common/format.js';
import { decimalsOf, decimalText, sensorOffers, sensorPropertySpec, toneColor } from '@/common/sensorDisplay.js';
import { shownRange, shownValue, storedValue } from '@/common/units.js';

import { sensorRange, snapToRange, toRatio } from '../range.js';
import { useLiveProperty } from '../useLiveProperty.js';
import { useSensorSettings } from '../useSensorSettings.js';
import { modeColor, OFF_MODE } from './modes.js';

import type { ReactiveSensor } from '@camera.ui/browser';
import type { ClimateActivity, ClimateTargets } from './types.js';

const HEATING = new Set<string>([ThermostatAction.Heating, ThermostatAction.Preheating]);
const COOLING = new Set<string>([ThermostatAction.Cooling, ThermostatAction.Drying]);

export function useClimate(sensor: () => ReactiveSensor<object>) {
  const { t } = useI18n();

  const type = sensor().type;
  const names = sensorMeta(type)!.semantics!.climate!;
  const { toggles, flags, propertyLabel, choices, reading, send } = useSensorSettings(sensor);

  const target = useLiveProperty(sensor, names.target, 20);
  const low = names.targetLow ? useLiveProperty(sensor, names.targetLow, 18) : undefined;
  const high = names.targetHigh ? useLiveProperty(sensor, names.targetHigh, 24) : undefined;
  const humidityTarget = names.targetHumidity ? useLiveProperty(sensor, names.targetHumidity, 50) : undefined;

  const mode = computed(() => sensor().getProperty<string>(names.mode));
  const modes = computed(() => Object.values(sensorPropertySpec(sensor(), names.mode)?.values ?? {}).map(String));
  const isOff = computed(() => mode.value === OFF_MODE);
  const hasRange = computed(() => !!low && !!high && offers(names.targetLow) && mode.value === ThermostatMode.HeatCool);

  const activity = computed<ClimateActivity>(() => {
    if (isOff.value) return 'off';
    const action = offers(names.action) ? sensor().getProperty<string>(names.action!) : undefined;
    if (action && HEATING.has(action)) return 'heat';
    if (action && COOLING.has(action)) return 'cool';
    return 'idle';
  });
  const color = computed(() => {
    if (activity.value === 'heat') return toneColor('warn');
    if (activity.value === 'cool') return toneColor('info');
    return modeColor(mode.value);
  });

  // the tile works in the instance's units, writes go back in the unit the plugin reports
  const unit = computed(() => sensorPropertySpec(sensor(), names.target)?.unit);
  const temperatureRange = computed(() => shownRange(sensorRange(sensor(), names.target, 7, 35), unit.value));
  const humidityRange = computed(() => sensorRange(sensor(), names.targetHumidity ?? names.target, 0, 100));

  const current = computed(() => {
    const value = reading(names.current);
    return value === undefined ? undefined : shown(value);
  });
  const humidity = computed(() => reading(names.humidity));
  const targets = computed<ClimateTargets>(() => ({
    target: shown(target.value.value),
    low: shown(low?.value.value ?? target.value.value),
    high: shown(high?.value.value ?? target.value.value),
  }));
  const ratios = computed<ClimateTargets>(() => ({
    target: toRatio(targets.value.target, temperatureRange.value),
    low: toRatio(targets.value.low, temperatureRange.value),
    high: toRatio(targets.value.high, temperatureRange.value),
  }));
  const targetHumidity = computed(() => (humidityTarget && offers(names.targetHumidity) ? humidityTarget.value.value : undefined));

  const presets = computed(() => choices(ThermostatProperty.Preset));
  const preset = computed(() => sensor().getProperty<string>(ThermostatProperty.Preset));
  const fanModes = computed(() => choices(ThermostatProperty.FanMode));
  const fanMode = computed(() => sensor().getProperty<string>(ThermostatProperty.FanMode));

  const targetText = computed(() => {
    const step = temperatureRange.value.step;
    // a range stays short, it has to fit next to the icon of a small card
    if (hasRange.value) return `${rounded(targets.value.low, step)}–${rounded(targets.value.high, step)}°`;
    return degrees(targets.value.target, step);
  });
  const doing = computed(() => {
    if (isOff.value || !mode.value) return modeLabel(OFF_MODE);
    const step = temperatureRange.value.step;
    if (activity.value === 'heat') return t('sensor_states.thermostat.heating_to', { value: degrees(hasRange.value ? targets.value.low : targets.value.target, step) });
    if (activity.value === 'cool') return t('sensor_states.thermostat.cooling_to', { value: degrees(hasRange.value ? targets.value.high : targets.value.target, step) });
    if (hasRange.value) return t('sensor_states.thermostat.keeping', { value: targetText.value });
    return `${modeLabel(mode.value)} · ${targetText.value}`;
  });
  const stateText = computed(() => (sensor().online.value ? [...flags.value, doing.value].join(' · ') : t('common.state.offline')));

  let lastMode: string | undefined;

  watch(
    mode,
    (now) => {
      if (now && now !== OFF_MODE) lastMode = now;
    },
    { immediate: true },
  );

  function toggle() {
    const next = isOff.value ? (lastMode ?? defaultMode()) : OFF_MODE;
    if (next) setMode(next);
  }

  function nudge(from: ClimateTargets, delta: number, final: boolean) {
    const { min, max } = temperatureRange.value;
    if (hasRange.value && low && high) {
      const shift = Math.min(Math.max(delta, min - from.low), max - from.high);
      write(low, stored(snap(from.low + shift)), final);
      write(high, stored(snap(from.high + shift)), final);
      return;
    }
    write(target, stored(snap(from.target + delta)), final);
  }

  function setTarget(knob: keyof ClimateTargets, value: number, final: boolean) {
    const property = { target, low, high }[knob];
    const bounded = knob === 'low' ? Math.min(value, targets.value.high) : knob === 'high' ? Math.max(value, targets.value.low) : value;
    if (property) write(property, stored(snap(bounded)), final);
  }

  function setTargetHumidity(value: number, final: boolean) {
    if (humidityTarget) write(humidityTarget, value, final);
  }

  function setMode(value: string) {
    send(names.mode, value);
  }

  function modeLabel(value: string): string {
    return t(`sensor_states.${type}.${value}`);
  }

  function degrees(value: number, step?: number): string {
    return `${decimalText(value, decimalsOf(step ?? 0.1))}°`;
  }

  function reportedDegrees(value: number): string {
    return degrees(shown(value));
  }

  function shown(value: number): number {
    return shownValue(value, unit.value).value;
  }

  function stored(value: number): number {
    return storedValue(value, unit.value);
  }

  function defaultMode(): string | undefined {
    return modes.value.includes(ThermostatMode.Heat) ? ThermostatMode.Heat : modes.value.find((value) => value !== OFF_MODE);
  }

  function snap(value: number): number {
    return Number(snapToRange(value, temperatureRange.value).toFixed(decimalsOf(temperatureRange.value.step)));
  }

  function offers(property: string | undefined): property is string {
    return !!property && sensorOffers(sensor(), property);
  }

  return {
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
    ratios,
    targetHumidity,
    presets,
    preset,
    fanModes,
    fanMode,
    toggles,
    targetText,
    stateText,
    toggle,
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
  };
}

function write(property: ReturnType<typeof useLiveProperty<number>>, value: number, final: boolean) {
  if (final) property.commit(value);
  else property.input(value);
}

function rounded(value: number, step: number): string {
  return formatNumber(value, { maximumFractionDigits: decimalsOf(step) });
}
