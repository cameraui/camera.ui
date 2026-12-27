<template>
  <InputGroup>
    <Select
      v-model="roomId"
      :options="roomOptions"
      option-label="label"
      option-value="value"
      :option-group-label="grouped ? 'label' : undefined"
      :option-group-children="grouped ? 'items' : undefined"
      :loading="roomsLoading"
      :disabled
      :invalid
      class="min-w-0"
    />
    <InputGroupAddon>
      <Button v-tooltip.top="$t('cameras.room.create')" type="button" severity="secondary" text :disabled @click="openCreateRoom((room) => (roomId = room.id))">
        <template #icon><i-mdi:plus /></template>
      </Button>
    </InputGroupAddon>
    <InputGroupAddon>
      <Button
        v-tooltip.top="$t('cameras.room.delete')"
        type="button"
        severity="danger"
        text
        :disabled="disabled || !deletableRoom"
        :loading="deletingRoom"
        @click="confirmDeleteRoom"
      >
        <template #icon><i-mdi:delete-outline /></template>
      </Button>
    </InputGroupAddon>
  </InputGroup>
</template>

<script setup lang="ts">
import { RoomsQuery } from '@/api/routes/rooms.js';
import { buildRoomOptions, findDefaultRoom, NEW_ROOM } from './rooms.js';
import { useCreateRoom } from './useCreateRoom.js';

import type { RoomOption, RoomOptionGroup } from './rooms.js';
import type { CuiRoomSelectProps } from './types.js';

const roomsQuery = new RoomsQuery();

const props = withDefaults(defineProps<CuiRoomSelectProps>(), { disabled: false, invalid: false });
const roomId = defineModel<string | null>({ required: true });

const dialog = useCuiDialog();
const { t } = useI18n();
const { openCreateRoom } = useCreateRoom();

const { data: catalog, isBusy: roomsLoading } = roomsQuery.getRoomsQuery();
const { mutateAsync: deleteRoom, isPending: deletingRoom } = roomsQuery.deleteRoomMutation();

const grouped = computed(() => (catalog.value?.levels.length ?? 0) > 0);
const pendingRoom = computed(() => {
  const name = props.newRoom?.trim();
  if (!name || catalog.value?.rooms.some((room) => room.name.toLowerCase() === name.toLowerCase())) return undefined;
  return name;
});
const roomOptions = computed<RoomOption[] | RoomOptionGroup[]>(() => {
  const options = buildRoomOptions(catalog.value, t);
  const name = pendingRoom.value;
  if (!name) return options;
  if (!grouped.value) return [{ label: t('cameras.room.name_new', { name }), value: NEW_ROOM }, ...(options as RoomOption[])];
  return [{ label: t('cameras.room.new'), items: [{ label: name, value: NEW_ROOM }] }, ...(options as RoomOptionGroup[])];
});
const defaultRoom = computed(() => findDefaultRoom(catalog.value));
const deletableRoom = computed(() => catalog.value?.rooms.find((room) => room.id === roomId.value && room.id !== defaultRoom.value?.id));

function confirmDeleteRoom() {
  const room = deletableRoom.value;
  if (!room) return;
  dialog.openTextDialog({
    data: {
      title: t('common.message.confirm'),
      confirmText: t('common.action.remove'),
      contentText: t('cameras.room.delete_confirm', { name: room.name }),
      confirmButtonProps: { severity: 'danger' },
    },
    onConfirm: async () => {
      await deleteRoom(room.id);
      if (roomId.value === room.id) roomId.value = defaultRoom.value?.id ?? null;
    },
  });
}
</script>
