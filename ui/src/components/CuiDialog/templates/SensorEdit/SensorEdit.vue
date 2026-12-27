<template>
  <div class="flex flex-col gap-4 w-full">
    <div v-if="hasTile" class="flex flex-col field-gap">
      <label class="cui-label">{{ $t('sensors.edit.control') }}</label>
      <CuiSensorTile v-if="liveSensor" :sensor="liveSensor" size="large" :disabled="!canControl" />
      <Message v-else severity="secondary" variant="simple" size="small" class="cui-input-hint">
        {{ $t('sensors.edit.control_offline') }}
      </Message>
    </div>

    <div class="flex flex-col field-gap">
      <label for="sensorDisplayName" class="cui-label">{{ device ? $t('sensors.device.name') : $t('sensors.edit.name') }}</label>
      <InputText id="sensorDisplayName" v-model.trim="displayName" class="w-full" />
      <Message v-if="sensor.device && !device" severity="secondary" variant="simple" size="small" class="cui-input-hint">
        {{ $t('sensors.device.short_name_hint') }}
      </Message>
    </div>

    <div v-if="sensor.nativeId" class="flex flex-col field-gap">
      <label for="sensorNativeId" class="cui-label">{{ $t('sensors.edit.native_id') }}</label>
      <InputText id="sensorNativeId" :model-value="sensor.nativeId" readonly class="w-full font-mono text-sm" />
    </div>

    <template v-if="sensor.virtual">
      <CuiVirtualSensorCapabilities
        :sensor-id="sensor.id"
        :type="sensor.type as VirtualSensorType"
        :capabilities="sensor.capabilities"
        :property-specs="sensor.propertySpecs"
      />
      <CuiVirtualDeviceField v-model="device" :devices="devices" />
    </template>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ $t('common.noun.room') }}</label>
      <CuiRoomSelect v-model="roomId" :disabled="sensor.assignmentLocked" />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">
        {{ sensor.assignmentLocked ? $t('sensors.assign.room_locked_hint') : $t('sensors.assign.room_hint') }}
      </Message>
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ $t('sensors.assign.cameras') }}</label>
      <div v-if="sensor.assignmentLocked" class="flex flex-wrap gap-2">
        <Chip v-for="camera in lockedCameras" :key="camera.value" :label="camera.label" />
      </div>
      <MultiSelect
        v-else
        v-model="assignedCameraIds"
        :options="cameraOptions"
        option-label="label"
        option-value="value"
        :placeholder="$t('sensors.assign.cameras_placeholder')"
        class="w-full"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">
        {{ sensor.assignmentLocked ? $t('sensors.assign.cameras_locked_hint') : $t('sensors.assign.cameras_hint') }}
      </Message>
    </div>

    <CuiToggleRow :label="$t('sensors.expose.sensor')" :hint="$t('sensors.expose.sensor_hint')">
      <ToggleSwitch v-model="exposed" />
    </CuiToggleRow>

    <div v-if="notifies" class="flex flex-col field-gap">
      <label class="cui-label">{{ $t('common.noun.notifications') }}</label>
      <div class="flex flex-wrap gap-2">
        <Button severity="secondary" class="cui-button-medium" :label="$t('sensors.notification.settings')" @click="leaveTo('/settings/notifications#sensors')" />
        <Button
          severity="secondary"
          class="cui-button-medium"
          :label="$t('sensors.notification.create_automation')"
          @click="leaveTo(`/automations/new?sensor=${encodeURIComponent(sensor.id)}`)"
        />
      </div>
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">
        {{ $t('sensors.notification.hint') }}
      </Message>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useAllSensors } from '@camera.ui/browser';
import { sensorMeta } from '@camera.ui/sdk';

import CuiSensorTile from '@/components/CuiSensorTile/CuiSensorTile.vue';
import { hasSensorTile } from '@/components/CuiSensorTile/tiles.js';
import CuiVirtualDeviceField from '@/components/CuiVirtualDeviceField/CuiVirtualDeviceField.vue';
import { isIncompleteChoice } from '@/components/CuiVirtualDeviceField/types.js';
import CuiVirtualSensorCapabilities from '@/components/CuiVirtualSensorCapabilities/CuiVirtualSensorCapabilities.vue';

import type { VirtualDeviceChoice } from '@/components/CuiVirtualDeviceField/types.js';
import type { CustomDialogComponent } from '@/composables/useCuiDialog.js';
import type { VirtualSensorType } from '@shared/types';
import type { DynamicDialogInstance } from 'openvue/dynamicdialogoptions';
import type { Ref } from 'vue';
import type { SensorEditProps, SensorEditResult } from './types.js';

const props = defineProps<SensorEditProps>();

const displayName = ref(props.device?.name ?? (props.sensor.shortName || props.sensor.name));
const assignedCameraIds = ref<string[]>([...props.sensor.assignedCameraIds]);
const exposed = ref(props.sensor.exposed);
const roomId = ref(props.sensor.roomId ?? null);
const device = ref<VirtualDeviceChoice>({ deviceId: props.sensor.device?.id ?? null, newName: null });

const { t } = useI18n();
const toast = useCuiToast();
const router = useRouter();

const { sensors: allSensors } = useAllSensors({ sensorIds: () => [props.sensor.id] });

const dialogRef = inject<Ref<DynamicDialogInstance>>('dialogRef')!;

const canControl = canControlSensors();
const lockedCameras = computed(() => props.cameraOptions.filter((camera) => props.sensor.assignedCameraIds.includes(camera.value)));
const hasTile = computed(() => hasSensorTile(props.sensor.type));
const liveSensor = computed(() => allSensors.value.find((sensor) => sensor.id === props.sensor.id));
const notifies = computed(() => !!sensorMeta(String(props.sensor.type))?.notify);

function leaveTo(path: string) {
  dialogRef.value.close();
  router.push(path);
}

defineExpose<CustomDialogComponent>({
  onConfirm: async (): Promise<SensorEditResult | null> => {
    if (isIncompleteChoice(device.value)) {
      toast.add({ severity: 'error', detail: t('common.message.validation_failed'), life: 3000 });
      return null;
    }

    const deviceId = props.sensor.device?.id ?? null;
    return {
      displayName: displayName.value || (props.device?.sourceName ?? props.sensor.name),
      assignedCameraIds: assignedCameraIds.value,
      exposed: exposed.value,
      roomId: roomId.value !== (props.sensor.roomId ?? null) ? roomId.value : undefined,
      deviceId: device.value.newName === null && device.value.deviceId !== deviceId ? device.value.deviceId : undefined,
      newDeviceName: device.value.newName?.trim() || undefined,
    };
  },
});
</script>
