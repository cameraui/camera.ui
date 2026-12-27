<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('common.noun.sensor') }}</label>
      <Select
        :model-value="data.sensorId"
        :options="sensorOptions"
        option-label="label"
        option-value="value"
        :placeholder="t('automations.step.select_sensor')"
        class="w-full"
        :loading="isLoading"
        filter
        @update:model-value="onSensorChange"
      />
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automations.step.sensor_properties') }}</label>
      <MultiSelect
        :model-value="data.properties"
        :options="propertyOptions"
        option-label="label"
        option-value="value"
        :placeholder="t('automation_triggers.sensor.properties_placeholder')"
        class="w-full"
        :disabled="!data.sensorId"
        @update:model-value="update('properties', $event)"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('automation_triggers.sensor.properties_hint') }}</Message>
    </div>

    <CuiToggleRow :label="t('automation_triggers.sensor.only_for_value')">
      <ToggleSwitch :model-value="valueMode" :disabled="!data.sensorId" @update:model-value="onValueMode" />
    </CuiToggleRow>

    <template v-if="valueMode">
      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ t('common.field.value') }}</label>
        <ConfigSensorValueInput
          :sensor-type="data.sensorType"
          :property="valueProperty"
          :model-value="data.value ?? ''"
          :sensor-id="data.sensorId"
          @update:model-value="update('value', $event)"
        />
      </div>

      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ t('automation_triggers.sensor.held_for') }}</label>
        <DurationInput :model-value="data.forMs" :placeholder="t('automation_triggers.sensor.held_for_placeholder')" @update:model-value="update('forMs', $event)" />
        <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('automation_triggers.sensor.held_for_hint') }}</Message>
      </div>
    </template>

    <div v-if="!data.forMs" class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automation_triggers.sensor.at_most_every') }}</label>
      <DurationInput
        :model-value="data.throttleMs"
        default-unit="seconds"
        :placeholder="t('automation_triggers.sensor.at_most_every_placeholder')"
        @update:model-value="update('throttleMs', $event)"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('automation_triggers.sensor.at_most_every_hint') }}</Message>
    </div>
  </div>
</template>

<script setup lang="ts">
import ConfigSensorValueInput from './ConfigSensorValueInput.vue';
import DurationInput from './DurationInput.vue';
import { getSensorPropertyDefaultValue } from './sensorPropertyInputs.js';
import { useCameraOptions } from './useCameraOptions.js';

import type { ConfigNodeUpdateEmits, ConfigTriggerSensorProps } from '../types.js';

const props = defineProps<ConfigTriggerSensorProps>();

const emit = defineEmits<ConfigNodeUpdateEmits>();

const { t } = useI18n();
const { useSensorOptions, getPropertiesForSensor } = useCameraOptions();

const { sensorOptions, sensorById, isLoading } = useSensorOptions();

const valueMode = ref(!!props.data.value);

const propertyOptions = computed(() => {
  if (!props.data.sensorType) return [];
  return getPropertiesForSensor(props.data.sensorType);
});

const valueProperty = computed(() => (props.data.properties?.length === 1 ? props.data.properties[0] : ''));

function onSensorChange(value: unknown) {
  const sensor = sensorById(String(value ?? ''));
  valueMode.value = false;
  emit('update:data', { sensorId: value, sensorType: sensor ? String(sensor.type) : '', properties: [], value: '', forMs: undefined });
}

function onValueMode(enabled: boolean) {
  valueMode.value = enabled;
  const value = enabled && valueProperty.value ? getSensorPropertyDefaultValue(props.data.sensorType, valueProperty.value) : '';
  emit('update:data', { value, forMs: undefined });
}

function update(key: string, value: unknown) {
  emit('update:data', { [key]: value });
}
</script>
