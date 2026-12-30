<template>
  <div class="flex flex-col field-gap">
    <label class="cui-label">{{ $t('access.scope.title') }}</label>
    <Select v-model="kind" :options="kinds" option-label="label" option-value="value" :disabled="disabled" fluid />

    <template v-if="scope !== 'all'">
      <MultiSelect
        v-model="chosen"
        :options="options"
        option-label="label"
        option-value="value"
        option-group-label="label"
        option-group-children="items"
        :placeholder="$t('access.scope.choose')"
        :max-selected-labels="3"
        :selected-items-label="$t('access.scope.count', { count: chosen.length })"
        :disabled="disabled"
        :invalid="!chosen.length"
        filter
        fluid
        class="mt-1"
      />
      <Message :severity="chosen.length ? 'secondary' : 'error'" variant="simple" size="small" class="cui-input-hint">
        {{ $t(chosen.length ? 'access.scope.some_hint' : 'access.scope.empty') }}
      </Message>
    </template>
  </div>
</template>

<script setup lang="ts">
import { CamerasQuery } from '@/api/routes/cameras.js';
import { RoomsQuery } from '@/api/routes/rooms.js';

import type { AccessScope } from '@shared/types';
import type { CuiAccessScopeProps } from './types.js';

defineProps<CuiAccessScopeProps>();

const scope = defineModel<AccessScope>({ required: true });

const { t } = useI18n();

const { data: cameras } = new CamerasQuery().getCamerasQuery(ref({ page: 1, pageSize: -1 }));
const { data: roomCatalog } = new RoomsQuery().getRoomsQuery();

const kinds = computed(() => [
  { value: 'all', label: t('access.scope.all') },
  { value: 'some', label: t('access.scope.some') },
]);

const kind = computed({
  get: () => (scope.value === 'all' ? 'all' : 'some'),
  set: (value) => (scope.value = value === 'all' ? 'all' : { rooms: [], cameras: [] }),
});

const options = computed(() =>
  [
    { label: t('common.noun.rooms'), items: (roomCatalog.value?.rooms ?? []).map(({ id, name }) => ({ value: `room:${id}`, label: name })) },
    { label: t('common.noun.cameras'), items: (cameras.value?.result ?? []).map(({ _id, name }) => ({ value: `camera:${_id}`, label: name })) },
  ].filter(({ items }) => items.length),
);

const chosen = computed({
  get: () => (scope.value === 'all' ? [] : [...scope.value.rooms.map((id) => `room:${id}`), ...scope.value.cameras.map((id) => `camera:${id}`)]),
  set: (values) => (scope.value = { rooms: idsOf(values, 'room:'), cameras: idsOf(values, 'camera:') }),
});

function idsOf(values: string[], prefix: string): string[] {
  return values.filter((value) => value.startsWith(prefix)).map((value) => value.slice(prefix.length));
}
</script>
