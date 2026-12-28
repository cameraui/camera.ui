<template>
  <div v-if="choices" class="flex flex-col gap-3">
    <div class="flex flex-col field-gap">
      <label for="push-sensors-mode" class="cui-label">{{ $t('camera_settings.notification.tiles') }}</label>
      <Select
        input-id="push-sensors-mode"
        :model-value="picked ? 'own' : 'automatic'"
        :options="modes"
        option-label="label"
        option-value="value"
        :loading="loading"
        @update:model-value="(mode) => (tiles = mode === 'own' ? [...choices!.automatic] : null)"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ hint }}</Message>
    </div>

    <template v-if="picked">
      <CuiSortList v-if="picked.length" :items="picked" @sort="tiles = $event">
        <template #action="{ item }">
          <Button
            v-tooltip="$t('common.action.remove')"
            text
            rounded
            severity="secondary"
            class="cui-icon-lg"
            :aria-label="$t('common.action.remove')"
            @click="tiles = tileIds.filter((id) => id !== item.id)"
          >
            <template #icon>
              <i-mdi:close />
            </template>
          </Button>
        </template>
      </CuiSortList>

      <Select
        :model-value="null"
        :options="groups"
        option-label="name"
        option-value="id"
        option-group-label="label"
        option-group-children="items"
        filter
        :disabled="tileIds.length >= MAX_NOTIFICATION_TILES || !groups.length"
        :placeholder="$t('camera_settings.notification.tiles_add')"
        :aria-label="$t('camera_settings.notification.tiles_add')"
        @update:model-value="(id) => id && (tiles = [...tileIds, id])"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { MAX_NOTIFICATION_TILES } from '@shared/types';

import { NotificationsQuery } from '@/api/routes/notifications.js';
import { RoomsQuery } from '@/api/routes/rooms.js';
import { SensorsQuery } from '@/api/routes/sensors.js';
import { roomName } from '@/common/roomName.js';

import type { PushSensorsProps } from '../../types.js';

const props = defineProps<PushSensorsProps>();
const tiles = defineModel<string[] | null>({ required: true });

const { t } = useI18n();

const { data: choices } = new NotificationsQuery().getTileChoicesQuery(() => props.cameraId);
const { data: sensors } = new SensorsQuery().getSensorsQuery();
const { data: rooms } = new RoomsQuery().getRoomsQuery();

const modes = computed(() => [
  { label: t('camera_settings.notification.tiles_automatic'), value: 'automatic' },
  { label: t('camera_settings.notification.tiles_own'), value: 'own' },
]);
const options = computed(() => {
  const names = new Map(rooms.value?.rooms.map((room) => [room.id, roomName(room.name)]));
  const ids = new Set(choices.value?.sensorIds);
  return (sensors.value ?? [])
    .filter((sensor) => ids.has(sensor.id))
    .map((sensor) => ({ id: sensor.id, name: sensor.displayName, detail: names.get(sensor.roomId ?? '') ?? t('home.room.none') }));
});
const tileIds = computed(() => tiles.value ?? []);
const picked = computed(() => tiles.value && itemsOf(tiles.value));
const groups = computed(() => {
  const free = options.value.filter((option) => !tileIds.value.includes(option.id)).sort((a, b) => a.name.localeCompare(b.name));
  return [...new Set(free.map((option) => option.detail))]
    .sort((a, b) => a.localeCompare(b))
    .map((label) => ({ label, items: free.filter((option) => option.detail === label) }));
});
const hint = computed(() => {
  if (tiles.value) return t('camera_settings.notification.tiles_own_hint', { max: MAX_NOTIFICATION_TILES });
  const names = itemsOf(choices.value?.automatic ?? []).map((item) => item.name);
  return names.length ? t('camera_settings.notification.tiles_automatic_hint', { sensors: names.join(', ') }) : t('camera_settings.notification.tiles_automatic_empty');
});

function itemsOf(ids: string[]) {
  return ids.flatMap((id) => options.value.find((option) => option.id === id) ?? []);
}
</script>
