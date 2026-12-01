<template>
  <!-- eslint-disable vue/no-mutating-props -- form is a shared reactive object owned by the parent dialog -->
  <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-6">
    <Field v-slot="{ field, errors }" v-model.trim="form.name" name="name" as="div" class="flex flex-col field-gap sm:col-span-2">
      <label for="name" class="cui-label">{{ $t('components.form.label.name') }}</label>
      <InputGroup>
        <InputText v-bind="field" :invalid="errors.length > 0" :loading="isLoading" type="text" />
      </InputGroup>

      <Transition name="fade">
        <ErrorMessage name="name" class="cui-input-error" />
      </Transition>

      <Message v-if="!errors.length" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('components.form.hint.camera_name') }}</Message>
    </Field>

    <div class="flex flex-col field-gap">
      <label for="type" class="cui-label">{{ $t('components.form.label.type') }}</label>
      <InputGroup>
        <Select :model-value="form.type" :options="typeOptions" option-label="label" option-value="value" :loading="isLoading" @value-change="(e) => (form.type = e)" />
      </InputGroup>
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('components.form.hint.camera_type') }}</Message>
    </div>

    <div class="flex flex-col field-gap">
      <label for="room" class="cui-label">{{ $t('components.form.label.room') }}</label>
      <CuiRoomSelect v-model="roomSelection" :new-room="form.room" />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('components.form.hint.room') }}</Message>
    </div>

    <div class="sm:col-span-2 empty:hidden"><slot /></div>

    <Divider class="my-0 sm:col-span-2" />

    <Field
      v-for="item in BRANDING_FIELDS"
      :key="item.key"
      v-slot="{ field, errors }"
      v-model.trim="form.info[item.key]"
      :name="`info.${item.key}`"
      as="div"
      class="flex flex-col field-gap"
    >
      <label :for="`info.${item.key}`" class="cui-label">{{ $t(item.label) }}</label>
      <InputGroup>
        <InputText v-bind="field" :invalid="errors.length > 0" :loading="isLoading" type="text" />
      </InputGroup>
      <Transition name="fade">
        <ErrorMessage :name="`info.${item.key}`" class="cui-input-error" />
      </Transition>
      <Message v-if="!errors.length" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t(item.hint) }}</Message>
    </Field>
  </div>
</template>

<script setup lang="ts">
import { ErrorMessage, Field } from 'vee-validate';

import { RoomsQuery } from '@/api/routes/rooms.js';
import { CAMERA_TYPE_KEYS, labeledOptions } from '@/common/cameraOptions.js';
import { NEW_ROOM } from '@/components/CuiRoomSelect/rooms.js';
import { BRANDING_FIELDS } from './types.js';

import type { CuiCameraDetailsFieldsProps } from './types.js';

const props = defineProps<CuiCameraDetailsFieldsProps>();

const { t } = useI18n();

const { data: catalog } = new RoomsQuery().getRoomsQuery();

const typeOptions = computed(() => labeledOptions(CAMERA_TYPE_KEYS, t));
const namedRoom = computed(() => catalog.value?.rooms.find((room) => room.name.toLowerCase() === props.form.room.trim().toLowerCase()));
const roomSelection = computed({
  get: () => props.form.roomId ?? namedRoom.value?.id ?? NEW_ROOM,
  set: (roomId: string | null) => {
    // without an id the server files the camera under form.room and creates that room if needed
    // eslint-disable-next-line vue/no-mutating-props
    props.form.roomId = roomId === NEW_ROOM ? null : roomId;
  },
});
</script>

<style scoped></style>
