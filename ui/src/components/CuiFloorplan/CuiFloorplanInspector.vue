<template>
  <div class="h-full flex flex-col overflow-hidden">
    <div class="flex items-center gap-2 px-4 py-3 border-bottom-color">
      <div class="flex items-center justify-center w-8 h-8 rounded-lg shrink-0 inspector-icon">
        <i-mdi:cctv v-if="camera" class="w-4 h-4" />
        <i-mdi:door-open v-else-if="connection" class="w-4 h-4" />
        <i-mdi:vector-square v-else class="w-4 h-4" />
      </div>
      <div class="flex-1 min-w-0">
        <div class="text-sm font-semibold truncate text-color">{{ (room && roomName(room.name)) ?? camera?.name ?? sensor?.name ?? connectionTitle }}</div>
        <div class="text-xs text-muted truncate">{{ subtitle }}</div>
      </div>
      <Button severity="secondary" text rounded class="shrink-0 cui-icon-sm" @click="emit('close')">
        <template #icon>
          <i-mdi:close width="100%" height="100%" />
        </template>
      </Button>
    </div>

    <div class="flex-1 overflow-y-auto" :class="{ 'pb-[var(--cui-bottom-gap)]': readOnly }">
      <CuiSensorTile v-if="liveSensor" :key="liveSensor.id" :sensor="liveSensor" size="small" :disabled="!canControl" class="p-4 border-bottom-color" />

      <Accordion multiple :value="openPanels" :class="fluid ? 'w-full' : 'w-[300px]'">
        <AccordionPanel v-if="room" value="general">
          <AccordionHeader class="px-4 rounded-none!">
            <span class="text-color font-normal text-sm">{{ $t('common.noun.room') }}</span>
          </AccordionHeader>
          <AccordionContent :pt="{ content: { class: fluid ? 'px-4 w-full' : 'px-4 w-[300px]' } }">
            <div class="flex flex-col gap-6">
              <div v-if="roomChoices.length > 1" class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('floorplan.room.belongs_to') }}</label>
                <Select
                  :model-value="room.roomId"
                  :options="roomChoices"
                  option-label="label"
                  option-value="value"
                  :disabled="readOnly"
                  @update:model-value="(value) => value && patchRoom({ roomId: value })"
                />
                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('floorplan.room.belongs_to_hint') }}</Message>
              </div>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('floorplan.room.name') }}</label>
                <InputText :model-value="room.name" :disabled="readOnly" @update:model-value="(value) => patchRoom({ name: value ?? '' })" />
                <Message v-if="partCount > 1" severity="secondary" variant="simple" size="small" class="cui-input-hint">
                  {{ $t('floorplan.room.part_count', { count: partCount }) }}
                </Message>
              </div>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('floorplan.level.label') }}</label>
                <Select
                  :model-value="room.levelId"
                  :options="levelOptions"
                  option-label="label"
                  option-value="value"
                  :disabled="readOnly"
                  @update:model-value="(value) => patchRoom({ levelId: value })"
                />
              </div>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('floorplan.room.kind') }}</label>
                <Select
                  :model-value="roomKind"
                  :options="roomKindOptions"
                  option-label="label"
                  option-value="value"
                  :disabled="readOnly"
                  @update:model-value="(value) => patchRoom(kindPatch(value))"
                />
                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t(`floorplan.room_kind_hint.${roomKind}`) }}</Message>
              </div>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('floorplan.page.note') }}</label>
                <Textarea
                  :model-value="room.note"
                  :disabled="readOnly"
                  :maxlength="FLOORPLAN_NOTE_MAX"
                  rows="3"
                  auto-resize
                  @update:model-value="(value) => patchRoom({ note: value ?? '' })"
                />
                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('floorplan.page.note_hint') }}</Message>
              </div>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('floorplan.room.size') }}</label>
                <span class="text-sm text-muted">{{ lengthLabel(room.width) }} x {{ lengthLabel(room.height) }}</span>
              </div>
            </div>
          </AccordionContent>
        </AccordionPanel>

        <AccordionPanel v-if="connection" value="general">
          <AccordionHeader class="px-4 rounded-none!">
            <span class="text-color font-normal text-sm">{{ $t('floorplan.connection.title') }}</span>
          </AccordionHeader>
          <AccordionContent :pt="{ content: { class: fluid ? 'px-4 w-full' : 'px-4 w-[300px]' } }">
            <div class="flex flex-col field-gap">
              <label class="cui-label">{{ $t('floorplan.connection.type') }}</label>
              <Select
                v-if="!crossLevel"
                :model-value="connection.type"
                :options="connectionTypeOptions"
                option-label="label"
                option-value="value"
                :disabled="readOnly"
                @update:model-value="(value) => emit('update-connection', { id: connection!.id, patch: { type: value } })"
              />
              <span v-else class="text-sm text-color">{{ $t('floorplan.connection_type.stairs') }}</span>
              <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">
                {{ crossLevel ? $t('floorplan.connection.level_hint') : $t('floorplan.connection.type_hint') }}
              </Message>
            </div>

            <div v-if="!crossLevel" class="flex flex-col field-gap mt-6">
              <label class="cui-label">{{ $t('floorplan.connection.width', { value: lengthLabel(connection.width) }) }}</label>
              <Slider
                :model-value="connection.width"
                :disabled="readOnly"
                :min="FLOORPLAN_PASSAGE_RANGE.min"
                :max="FLOORPLAN_PASSAGE_RANGE.max"
                :step="5"
                @update:model-value="(value) => emit('update-connection', { id: connection!.id, patch: { width: Number(value) } })"
              />
              <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('floorplan.connection.width_hint') }}</Message>
            </div>

            <div class="flex flex-col field-gap mt-6">
              <label class="cui-label">{{ $t('floorplan.page.note') }}</label>
              <Textarea
                :model-value="connection.note"
                :disabled="readOnly"
                :maxlength="FLOORPLAN_NOTE_MAX"
                rows="3"
                auto-resize
                @update:model-value="(value) => emit('update-connection', { id: connection!.id, patch: { note: value ?? '' } })"
              />
              <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('floorplan.page.note_hint') }}</Message>
            </div>
          </AccordionContent>
        </AccordionPanel>

        <AccordionPanel v-if="sensor" value="general">
          <AccordionHeader class="px-4 rounded-none!">
            <span class="text-color font-normal text-sm">{{ $t('common.noun.sensor') }}</span>
          </AccordionHeader>
          <AccordionContent :pt="{ content: { class: fluid ? 'px-4 w-full' : 'px-4 w-[300px]' } }">
            <div class="flex flex-col gap-6">
              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('common.noun.room') }}</label>
                <Select
                  :model-value="sensor.roomId"
                  :options="sensorRoomOptions"
                  :disabled="readOnly || followsCamera"
                  option-label="label"
                  option-value="value"
                  @update:model-value="(value) => value && patchSensor({ roomId: value })"
                />
                <Message v-if="followsCamera" severity="secondary" variant="simple" size="small" class="cui-input-hint">
                  {{ $t('floorplan.sensor.room_hint') }}
                </Message>
              </div>

              <div v-if="passageOptions.length" class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('floorplan.sensor.connection') }}</label>
                <Select
                  :model-value="sensor.connectionId"
                  :options="passageOptions"
                  :disabled="readOnly"
                  option-label="label"
                  option-value="value"
                  show-clear
                  @update:model-value="(value) => patchSensor({ connectionId: value ?? null })"
                />
                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('floorplan.sensor.connection_hint') }}</Message>
              </div>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('floorplan.page.note') }}</label>
                <Textarea
                  :model-value="sensor.note"
                  :disabled="readOnly"
                  :maxlength="FLOORPLAN_NOTE_MAX"
                  rows="3"
                  auto-resize
                  @update:model-value="(value) => patchSensor({ note: value ?? '' })"
                />
                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('floorplan.page.note_hint') }}</Message>
              </div>
            </div>
          </AccordionContent>
        </AccordionPanel>

        <template v-if="camera">
          <AccordionPanel value="general">
            <AccordionHeader class="px-4 rounded-none!">
              <span class="text-color font-normal text-sm">{{ $t('common.noun.camera') }}</span>
            </AccordionHeader>
            <AccordionContent :pt="{ content: { class: fluid ? 'px-4 w-full' : 'px-4 w-[300px]' } }">
              <div class="flex flex-col gap-6">
                <div class="flex flex-col field-gap">
                  <label class="cui-label">{{ $t('common.noun.room') }}</label>
                  <Select
                    :model-value="camera.roomId"
                    :options="roomOptions"
                    :disabled="readOnly"
                    option-label="label"
                    option-value="value"
                    @update:model-value="(value) => value && patchCamera({ roomId: value })"
                  />
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('floorplan.camera.room_hint') }}</Message>
                </div>

                <div class="flex flex-col field-gap">
                  <label class="cui-label">{{ $t('floorplan.page.note') }}</label>
                  <Textarea
                    :model-value="camera.note"
                    :disabled="readOnly"
                    :maxlength="FLOORPLAN_NOTE_MAX"
                    rows="3"
                    auto-resize
                    @update:model-value="(value) => patchCamera({ note: value ?? '' })"
                  />
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('floorplan.page.note_hint') }}</Message>
                </div>
              </div>
            </AccordionContent>
          </AccordionPanel>

          <AccordionPanel value="view">
            <AccordionHeader class="px-4 rounded-none!">
              <span class="text-color font-normal text-sm">{{ $t('floorplan.camera.view') }}</span>
            </AccordionHeader>
            <AccordionContent :pt="{ content: { class: fluid ? 'px-4 w-full' : 'px-4 w-[300px]' } }">
              <div class="flex flex-col gap-6">
                <div class="flex flex-col field-gap">
                  <label class="cui-label">{{ $t('floorplan.camera.direction', { angle: formatUnit(normalizedRotation, 'degree', 'long') }) }}</label>
                  <Slider
                    :model-value="normalizedRotation"
                    :disabled="readOnly"
                    :min="0"
                    :max="359"
                    @update:model-value="(value) => patchCamera({ rotation: Number(value) })"
                  />
                </div>

                <div class="flex flex-col field-gap">
                  <label class="cui-label">{{ $t('floorplan.camera.field_of_view', { angle: formatUnit(camera.fov, 'degree', 'long') }) }}</label>
                  <Slider :model-value="camera.fov" :disabled="readOnly" :min="30" :max="180" @update:model-value="(value) => patchCamera({ fov: Number(value) })" />
                </div>

                <div class="flex flex-col field-gap">
                  <label class="cui-label">{{ $t('floorplan.camera.range', { value: lengthLabel(camera.range, 1) }) }}</label>
                  <Slider
                    :disabled="readOnly"
                    :model-value="camera.range"
                    :min="FLOORPLAN_CAMERA_RANGE.min"
                    :max="FLOORPLAN_CAMERA_RANGE.max"
                    :step="50"
                    @update:model-value="(value) => patchCamera({ range: Number(value) })"
                  />
                </div>
              </div>
            </AccordionContent>
          </AccordionPanel>
        </template>
      </Accordion>
    </div>

    <div v-if="!readOnly" class="px-4 pt-4 pb-[max(1rem,var(--cui-bottom-gap))] border-top-color">
      <Button
        severity="danger"
        outlined
        fluid
        class="w-full cui-button-medium"
        :label="
          room ? $t('floorplan.room.delete') : connection ? $t('floorplan.connection.remove') : sensor ? $t('floorplan.sensor.remove') : $t('floorplan.camera.remove')
        "
        @click="onRemove"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useAllSensors } from '@camera.ui/browser';

import { formatUnit } from '@/common/format.js';
import { roomName } from '@/common/roomName.js';

import { FLOORPLAN_CAMERA_RANGE, FLOORPLAN_CONNECTION_TYPES, FLOORPLAN_NOTE_MAX, FLOORPLAN_PASSAGE_RANGE } from './types.js';
import { lengthLabel, sharedWall } from './utils.js';

import type { CuiFloorplanInspectorEmits, CuiFloorplanInspectorProps, FloorplanCamera, FloorplanRoom, FloorplanSensor } from './types.js';

const props = defineProps<CuiFloorplanInspectorProps>();

const emit = defineEmits<CuiFloorplanInspectorEmits>();

const { t } = useI18n();
const { sensors: liveSensors } = useAllSensors();

const canControl = canControlSensors();

const openPanels = ref(['general', 'view']);

const room = computed(() => (props.selection?.kind === 'room' ? props.rooms.find((item) => item.id === props.selection?.id) : undefined));
const camera = computed(() => (props.selection?.kind === 'camera' ? props.cameras.find((item) => item.id === props.selection?.id) : undefined));

const levelOptions = computed(() => props.levels.map((level) => ({ label: level.name, value: level.id })));

const roomKind = computed(() => (!room.value?.outdoor ? 'indoor' : room.value.publicSpace ? 'public' : 'outdoor'));

const roomKindOptions = computed(() => (['indoor', 'outdoor', 'public'] as const).map((kind) => ({ label: t(`floorplan.room_kind.${kind}`), value: kind })));

const partCount = computed(() => (room.value ? props.rooms.filter((item) => item.roomId === room.value?.roomId).length : 0));

const roomChoices = computed(() => {
  const part = room.value;
  if (!part) return [];

  const seen = new Set<string>();
  const options = [{ label: roomName(part.name), value: part.roomId }];
  seen.add(part.roomId);

  for (const other of props.rooms) {
    if (other.roomId === part.roomId || seen.has(other.roomId) || other.levelId !== part.levelId) continue;
    if (!sharedWall(part, other)) continue;

    seen.add(other.roomId);
    options.push({ label: roomName(other.name), value: other.roomId });
  }

  return options;
});

const roomOptions = computed(() => {
  const seen = new Set<string>();
  return props.rooms
    .filter((item) => item.levelId === camera.value?.levelId && !seen.has(item.roomId) && seen.add(item.roomId))
    .map((item) => ({ label: roomName(item.name), value: item.roomId }));
});

const sensor = computed(() => (props.selection?.kind === 'sensor' ? props.sensors.find((item) => item.id === props.selection?.id) : undefined));
const followsCamera = computed(() => !!sensor.value && !!props.boundSensorIds?.includes(sensor.value.id));
const liveSensor = computed(() => sensor.value && liveSensors.value.find((item) => item.id === sensor.value?.id));

const sensorRoomOptions = computed(() => {
  const seen = new Set<string>();
  return props.rooms
    .filter((item) => item.levelId === sensor.value?.levelId && !seen.has(item.roomId) && seen.add(item.roomId))
    .map((item) => ({ label: roomName(item.name), value: item.roomId }));
});

const passageOptions = computed(() => {
  if (!sensor.value) return [];

  return props.connections
    .filter((item) => item.fromRoomId === sensor.value?.roomId || item.toRoomId === sensor.value?.roomId)
    .map((item) => {
      const other = item.fromRoomId === sensor.value?.roomId ? item.toRoomId : item.fromRoomId;
      return { label: nameOf(other) ?? other, value: item.id };
    });
});

const connection = computed(() => (props.selection?.kind === 'connection' ? props.connections.find((item) => item.id === props.selection?.id) : undefined));

const crossLevel = computed(() => {
  if (!connection.value) return false;
  const from = props.rooms.find((room) => room.roomId === connection.value?.fromRoomId);
  const to = props.rooms.find((room) => room.roomId === connection.value?.toRoomId);
  return !!from && !!to && from.levelId !== to.levelId;
});

const connectionTypeOptions = computed(() =>
  FLOORPLAN_CONNECTION_TYPES.filter((type) => type !== 'stairs').map((type) => ({ label: t(`floorplan.connection_type.${type}`), value: type })),
);

const connectionTitle = computed(() => {
  if (!connection.value) return '';
  const from = nameOf(connection.value.fromRoomId) ?? '';
  const to = nameOf(connection.value.toRoomId) ?? '';
  return `${from} · ${to}`;
});

const normalizedRotation = computed(() => (((camera.value?.rotation ?? 0) % 360) + 360) % 360);

const subtitle = computed(() => {
  if (sensor.value) return sensor.value.owner || (nameOf(sensor.value.roomId) ?? '');
  if (room.value) return props.levels.find((level) => level.id === room.value?.levelId)?.name ?? '';
  if (connection.value) return t(`floorplan.connection_type.${connection.value.type}`);
  if (!camera.value) return '';
  return nameOf(camera.value.roomId) ?? t('floorplan.room.none');
});

function nameOf(roomId: string): string | undefined {
  const found = props.rooms.find((item) => item.roomId === roomId);
  return found && roomName(found.name);
}

function patchSensor(patch: Partial<FloorplanSensor>): void {
  if (!sensor.value) return;
  emit('update-sensor', { id: sensor.value.id, patch });
}

function kindPatch(kind: string): Partial<FloorplanRoom> {
  return { outdoor: kind !== 'indoor', publicSpace: kind === 'public' };
}

function patchRoom(patch: Partial<FloorplanRoom>): void {
  if (!room.value) return;
  emit('update-room', { id: room.value.id, patch });
}

function patchCamera(patch: Partial<FloorplanCamera>): void {
  if (!camera.value) return;
  emit('update-camera', { id: camera.value.id, patch });
}

function onRemove(): void {
  if (room.value) emit('remove', { kind: 'room', id: room.value.id });
  else if (sensor.value) emit('remove', { kind: 'sensor', id: sensor.value.id });
  else if (camera.value) emit('remove', { kind: 'camera', id: camera.value.id });
  else if (connection.value) emit('remove', { kind: 'connection', id: connection.value.id });
}
</script>

<style scoped>
.inspector-icon {
  background: var(--p-primary-color);
  color: var(--p-primary-color);
  background-color: color-mix(in srgb, var(--p-primary-color) 15%, transparent);
}
</style>
