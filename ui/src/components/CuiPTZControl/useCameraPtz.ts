import { usePTZControl } from '@camera.ui/browser';
import { PTZCapability, PTZProperty } from '@camera.ui/sdk';

import { extractErrorMessage } from '@/common/utils.js';

import type { ReactiveCameraDevice, ReactiveSensor } from '@camera.ui/browser';
import type { PTZPoint } from '@camera.ui/sdk';
import type { MaybeRefOrGetter } from 'vue';

export function useCameraPtz(camera: MaybeRefOrGetter<ReactiveCameraDevice | undefined>, sensorId: MaybeRefOrGetter<string | undefined>) {
  const { sensor } = usePTZControl(camera, sensorId);
  return usePtzSensor(sensor);
}

export function usePtzSensor(ptz: MaybeRefOrGetter<ReactiveSensor<object> | undefined>) {
  const toast = useCuiToast();
  const sensor = computed(() => toValue(ptz));

  const hasPan = computed(() => sensor.value?.hasCapability(PTZCapability.Pan) ?? false);
  const hasTilt = computed(() => sensor.value?.hasCapability(PTZCapability.Tilt) ?? false);
  const hasZoom = computed(() => sensor.value?.hasCapability(PTZCapability.Zoom) ?? false);
  const hasHome = computed(() => sensor.value?.hasCapability(PTZCapability.Home) ?? false);
  const hasPanTilt = computed(() => hasPan.value || hasTilt.value);
  const movesByStep = computed(() => sensor.value?.hasCapability(PTZCapability.StepMove) ?? false);
  const movesByDistance = computed(() => sensor.value?.hasCapability(PTZCapability.RelativeMove) ?? false);
  const pointMove = computed(() => sensor.value?.hasCapability(PTZCapability.PointMove) ?? false);
  const turnsToPoint = computed(() => pointMove.value || (movesByDistance.value && !movesByStep.value));

  const presets = computed(() => sensor.value?.getProperty<string[]>(PTZProperty.Presets) ?? []);
  const hasPresets = computed(() => (sensor.value?.hasCapability(PTZCapability.Presets) ?? false) && presets.value.length > 0);

  async function goToHome(): Promise<void> {
    try {
      await sensor.value?.setProperty(PTZProperty.Home, true);
    } catch (error) {
      toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
    }
  }

  async function goToPreset(preset: string): Promise<void> {
    try {
      await sensor.value?.setProperty(PTZProperty.TargetPreset, preset);
    } catch (error) {
      toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
    }
  }

  async function turnToPoint(point: PTZPoint): Promise<void> {
    try {
      if (pointMove.value) await sensor.value?.setProperty(PTZProperty.PointMove, point);
      else await sensor.value?.setProperty(PTZProperty.RelativeMove, { panDelta: point.x - 0.5, tiltDelta: 0.5 - point.y, zoomDelta: 0 });
    } catch (error) {
      toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 3000 });
    }
  }

  return {
    sensor,
    hasPan,
    hasTilt,
    hasZoom,
    hasPanTilt,
    hasHome,
    hasPresets,
    movesByStep,
    movesByDistance,
    turnsToPoint,
    presets,
    goToHome,
    goToPreset,
    turnToPoint,
  };
}
