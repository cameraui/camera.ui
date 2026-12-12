<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.wait_for') }}</label>
      <SelectButton
        :model-value="data.waitFor"
        :options="waitForOptions"
        option-label="label"
        option-value="value"
        :allow-empty="false"
        fluid
        @update:model-value="update('waitFor', $event)"
      />
    </div>

    <template v-if="data.waitFor === 'sensor'">
      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ t('components.automation_nodes.sensor_label') }}</label>
        <Select
          :model-value="data.sensorId"
          :options="sensorOptions"
          option-label="label"
          option-value="value"
          :placeholder="t('components.automation_nodes.sensor_placeholder')"
          class="w-full"
          :loading="isLoading"
          filter
          @update:model-value="onSensorChange"
        />
      </div>

      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ t('components.automation_nodes.wait_property') }}</label>
        <Select
          :model-value="data.property"
          :options="propertyOptions"
          option-label="label"
          option-value="value"
          class="w-full"
          :disabled="!data.sensorId"
          @update:model-value="onPropertyChange"
        />
      </div>

      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ t('components.automation_nodes.wait_value') }}</label>
        <ConfigSensorValueInput
          :sensor-type="data.sensorType"
          :property="data.property"
          :model-value="data.value"
          :sensor-id="data.sensorId"
          :disabled="!data.property"
          @update:model-value="update('value', $event)"
        />
      </div>
    </template>

    <template v-else>
      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ t('components.automation_nodes.cameras') }}</label>
        <MultiSelect
          :model-value="data.cameraIds"
          :options="cameraOptions"
          option-label="label"
          option-value="value"
          :placeholder="t('components.automation_nodes.cameras_all')"
          filter
          class="w-full"
          @update:model-value="update('cameraIds', $event)"
        />
      </div>

      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ t('components.automation_nodes.detection_labels') }}</label>
        <MultiSelect
          :model-value="data.detectionLabels"
          :options="kindOptions"
          option-label="label"
          option-value="value"
          :placeholder="t('components.automation_nodes.detection_labels_placeholder')"
          class="w-full"
          @update:model-value="update('detectionLabels', $event)"
        />
        <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('components.automation_nodes.wait_detection_hint') }}</Message>
      </div>

      <div v-if="showsConfidence" class="flex flex-col field-gap">
        <label class="cui-label">{{ t('components.automation_nodes.confidence') }}</label>
        <div class="flex items-center gap-3">
          <Slider
            :model-value="data.confidenceThreshold * 100"
            :min="0"
            :max="100"
            class="flex-1"
            @update:model-value="update('confidenceThreshold', (Number($event) || 0) / 100)"
          />
          <span class="text-sm text-muted w-10 text-right">{{ Math.round(data.confidenceThreshold * 100) }}%</span>
        </div>
      </div>
    </template>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.wait_timeout') }}</label>
      <DurationInput :model-value="data.timeoutMs" :max="MAX_WAIT_MS" @update:model-value="update('timeoutMs', $event)" />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('components.automation_nodes.wait_timeout_hint') }}</Message>
    </div>
  </div>
</template>

<script setup lang="ts">
import ConfigSensorValueInput from './ConfigSensorValueInput.vue';
import { detectionKindOptions, OBJECT_KINDS } from './detectionKinds.js';
import DurationInput from './DurationInput.vue';
import { getSensorPropertyDefaultValue } from './sensorPropertyInputs.js';
import { useCameraOptions } from './useCameraOptions.js';

import type { ConfigConditionWaitProps, ConfigNodeUpdateEmits } from '../types.js';

const MAX_WAIT_MS = 24 * 3_600_000;

const props = defineProps<ConfigConditionWaitProps>();

const emit = defineEmits<ConfigNodeUpdateEmits>();

const { t } = useI18n();
const { cameraOptions, useSensorOptions, getPropertiesForSensor } = useCameraOptions();
const { sensorOptions, sensorById, isLoading } = useSensorOptions();

const waitForOptions = [
  { label: t('components.automation_nodes.wait_for_sensor'), value: 'sensor' },
  { label: t('components.automation_nodes.wait_for_detection'), value: 'detection' },
];

const kindOptions = detectionKindOptions(t).filter(({ value }) => value !== 'classifier');

const propertyOptions = computed(() => (props.data.sensorType ? getPropertiesForSensor(props.data.sensorType) : []));

const showsConfidence = computed(() => (props.data.detectionLabels ?? []).some((kind) => OBJECT_KINDS.includes(kind)));

function onSensorChange(value: unknown) {
  const sensor = sensorById(String(value ?? ''));
  emit('update:data', { sensorId: value, sensorType: sensor ? String(sensor.type) : '', property: '', value: '' });
}

function onPropertyChange(property: string) {
  emit('update:data', { property, value: getSensorPropertyDefaultValue(props.data.sensorType, property) });
}

function update(key: string, value: unknown) {
  emit('update:data', { [key]: value });
}
</script>
