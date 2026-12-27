import { AirPurifierProperty, AirPurifierState, FanDirection, FanProperty, sensorMeta, SensorType } from '@camera.ui/sdk';

import { formatPercent } from '@/common/format.js';
import { sensorOffers, sensorToneColor, toneColor } from '@/common/sensorDisplay.js';

import { useLevelSwitch } from '../useLevelSwitch.js';
import { useSensorSettings } from '../useSensorSettings.js';

import type { ReactiveSensor } from '@camera.ui/browser';

const MAX_STEPS = 10;
const LOW_FILTER = 20;

export function useFan(sensor: () => ReactiveSensor<object>) {
  const { t } = useI18n();

  const semantics = sensorMeta(sensor().type)!.semantics!;
  const names = semantics.fan!;
  const {
    on,
    lit,
    hasLevel: hasSpeed,
    levelRange: speedRange,
    ratio,
    percent,
    toggle,
    inputLevel,
    commitLevel,
  } = useLevelSwitch(sensor, semantics.commandProperty!, names.speed!);
  const { toggles, flags, propertyLabel, choices, reading, send } = useSensorSettings(sensor);

  const isPurifier = computed(() => sensor().type === SensorType.AirPurifier);
  const color = computed(() => sensorToneColor(sensor().type, true));

  const steps = computed(() => {
    const { min, max, step } = speedRange.value;
    const count = Math.round((max - min) / step);
    return count <= MAX_STEPS ? count : 0;
  });
  const step = computed(() => Math.round(ratio.value * steps.value));
  const speedText = computed(() => {
    if (!hasSpeed.value) return undefined;
    return steps.value > 0 ? t('sensor_states.fan.speed_step', { step: step.value, total: steps.value }) : formatPercent(percent.value / 100);
  });

  const hasDirection = computed(() => offers(names.direction));
  const reverse = computed(() => hasDirection.value && sensor().getProperty(names.direction!) === FanDirection.Reverse);
  const hasOscillation = computed(() => offers(names.oscillating));
  const oscillating = computed(() => hasOscillation.value && sensor().getProperty(names.oscillating!) === true);

  const presets = computed(() => choices(FanProperty.Preset));
  const preset = computed(() => sensor().getProperty<string>(FanProperty.Preset));
  const presetName = computed(() => presets.value.find((option) => option.value === preset.value)?.label ?? preset.value);

  const purifierState = computed(() => (offers(AirPurifierProperty.State) ? sensor().getProperty<string>(AirPurifierProperty.State) : undefined));
  const working = computed(() => lit.value && purifierState.value !== AirPurifierState.Idle);
  const filterLife = computed(() => reading(AirPurifierProperty.FilterLife));
  const childLock = computed(() => offers(AirPurifierProperty.ChildLock) && sensor().getProperty(AirPurifierProperty.ChildLock) === true);
  const changeFilter = computed(() => offers(AirPurifierProperty.FilterChange) && sensor().getProperty(AirPurifierProperty.FilterChange) === true);
  const filterColor = computed(() => {
    if (changeFilter.value) return toneColor('alarm');
    if (filterLife.value !== undefined && filterLife.value <= LOW_FILTER) return toneColor('warn');
    return toneColor('ok');
  });

  const doing = computed(() =>
    lit.value && purifierState.value && purifierState.value !== AirPurifierState.Inactive ? t(`sensor_states.${sensor().type}.${purifierState.value}`) : undefined,
  );
  const notes = computed(() => {
    const running = lit.value
      ? [
          doing.value,
          oscillating.value ? t('sensor_states.fan.oscillating') : undefined,
          reverse.value ? t(`sensor_states.${sensor().type}.${FanDirection.Reverse}`) : undefined,
          ...flags.value,
          presetName.value,
        ]
      : [];
    return [...running, changeFilter.value ? t('sensor_states.airPurifier.change_filter') : undefined].filter(Boolean);
  });
  const caption = computed(() => notes.value.join(' · ') || undefined);
  const stateText = computed(() => {
    if (!sensor().online.value) return t('common.state.offline');
    const head = doing.value ? [] : [t(`sensor_states.${sensor().type}.${lit.value ? 'on' : 'off'}`)];
    return [...head, ...notes.value].join(' · ');
  });
  function setStep(value: number) {
    commitLevel(value / steps.value);
  }

  function setDirection(value: FanDirection) {
    if (names.direction) send(names.direction, value);
  }

  function setOscillating(value: boolean) {
    if (names.oscillating) send(names.oscillating, value);
  }

  function offers(property: string | undefined): property is string {
    return !!property && sensorOffers(sensor(), property);
  }

  return {
    on,
    lit,
    isPurifier,
    color,
    hasSpeed,
    ratio,
    steps,
    step,
    speedText,
    hasDirection,
    reverse,
    hasOscillation,
    oscillating,
    presets,
    preset,
    toggles,
    working,
    childLock,
    filterLife,
    changeFilter,
    filterColor,
    caption,
    stateText,
    toggle,
    inputLevel,
    commitLevel,
    setStep,
    setDirection,
    setOscillating,
    propertyLabel,
    send,
  };
}
