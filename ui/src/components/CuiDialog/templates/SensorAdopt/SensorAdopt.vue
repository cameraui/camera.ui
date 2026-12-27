<template>
  <div class="flex flex-col gap-4 w-full">
    <span class="text-sm text-muted">{{ source }}</span>

    <div class="flex flex-col field-gap">
      <label for="adoptName" class="cui-label">{{ device ? $t('sensors.device.name') : $t('sensors.edit.name') }}</label>
      <InputText id="adoptName" v-model.trim="name" class="w-full" />
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ $t('common.noun.room') }}</label>
      <CuiRoomSelect v-model="roomId" :new-room="area" />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ roomHint }}</Message>
    </div>

    <div v-if="!device" class="flex flex-col field-gap">
      <label class="cui-label">{{ $t('sensors.assign.cameras') }}</label>
      <MultiSelect
        v-model="assignedCameraIds"
        :options="cameraOptions"
        option-label="label"
        option-value="value"
        :placeholder="$t('sensors.assign.cameras_placeholder')"
        class="w-full"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('sensors.assign.cameras_hint') }}</Message>
    </div>

    <CuiToggleRow :label="$t('sensors.expose.sensor')" :hint="$t('sensors.expose.sensor_hint')">
      <ToggleSwitch v-model="exposed" />
    </CuiToggleRow>
  </div>
</template>

<script setup lang="ts">
import { RoomsQuery } from '@/api/routes/rooms.js';
import { findDefaultRoom, NEW_ROOM } from '@/components/CuiRoomSelect/rooms.js';

import type { CustomDialogComponent } from '@/composables/useCuiDialog.js';
import type { AdoptSensorSettings } from '@shared/types';
import type { SensorAdoptProps } from './types.js';

const props = defineProps<SensorAdoptProps>();

const { t } = useI18n();

const { data: catalog } = new RoomsQuery().getRoomsQuery();

const area = props.items.map((item) => item.room?.trim()).find(Boolean);
const name = ref(props.name);
const roomId = ref<string | null>(null);
const assignedCameraIds = ref<string[]>([]);
const exposed = ref(false);

const source = computed(() =>
  props.device ? t('sensors.adopt.device_source', { count: props.items.length, plugin: props.pluginName }) : t('sensors.adopt.source', { plugin: props.pluginName }),
);
const roomHint = computed(() => {
  if (area) return t('sensors.adopt.room_area', { plugin: props.pluginName, area });
  return props.device ? t('sensors.assign.device_room_hint') : t('sensors.assign.room_hint');
});

whenever(
  catalog,
  (value) => {
    if (!area) {
      roomId.value = findDefaultRoom(value)?.id ?? null;
      return;
    }
    const match = value.rooms.find((room) => room.name.toLowerCase() === area.toLowerCase());
    roomId.value = match?.id ?? NEW_ROOM;
  },
  { immediate: true, once: true },
);

defineExpose<CustomDialogComponent>({
  onConfirm: async (): Promise<AdoptSensorSettings> => {
    const renamed = name.value && name.value !== props.name ? name.value : undefined;
    const room = roomId.value === NEW_ROOM ? { roomName: area } : { roomId: roomId.value };
    if (props.device) return { ...room, deviceName: renamed, exposed: exposed.value };
    return { ...room, displayName: renamed, exposed: exposed.value, ...(assignedCameraIds.value.length ? { assignedCameraIds: assignedCameraIds.value } : {}) };
  },
});
</script>
