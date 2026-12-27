<template>
  <div class="flex flex-col gap-2 w-full">
    <Message v-if="warning" severity="warn" size="small" class="mb-2 whitespace-pre-line" :closable="false">{{ warning }}</Message>
    <label for="personName" class="cui-label">{{ $t('common.field.name') }}</label>
    <AutoComplete
      id="personName"
      v-model="name"
      :suggestions="filtered"
      class="w-full"
      fluid
      dropdown
      dropdown-mode="blank"
      complete-on-focus
      :placeholder="$t('faces.person.choose_name')"
      autofocus
      @complete="search"
    />
  </div>
</template>

<script setup lang="ts">
import { isPartlyVisible } from '@/common/faceMarks.js';
import { formatList } from '@/common/format.js';

import type { CustomDialogComponent } from '@/composables/useCuiDialog.js';
import type { AutoCompleteCompleteEvent } from 'openvue/autocomplete';
import type { FaceNewPersonProps } from './types.js';

const props = defineProps<FaceNewPersonProps>();

const { t } = useI18n();

const name = ref('');
const filtered = ref<string[]>([]);

const warning = computed(() => {
  const faces = props.faces ?? [];
  const total = faces.length;
  const filed = faces.filter((face) => face.alsoFiledUnder?.length);
  const partlyVisible = faces.filter((face) => isPartlyVisible(face.clarity)).length;
  const lines: string[] = [];
  if (filed.length) {
    const names = formatList([...new Set(filed.flatMap((face) => face.alsoFiledUnder ?? []))]);
    lines.push(total === 1 ? t('faces.assign.filed_under', { names }) : t('faces.assign.filed_under_count', { names, affected: filed.length, count: total }));
  }
  if (partlyVisible) {
    lines.push(total === 1 ? t('faces.assign.partly_visible') : t('faces.assign.partly_visible_count', { affected: partlyVisible, count: total }));
  }
  return lines.join('\n');
});

function search(event: AutoCompleteCompleteEvent) {
  const query = event.query.trim().toLowerCase();
  const names = props.knownNames ?? [];
  filtered.value = query ? names.filter((n) => n.toLowerCase().includes(query)) : [...names];
}

defineExpose<CustomDialogComponent>({
  onConfirm: async () => {
    const trimmed = name.value.trim();
    if (!trimmed) return null;
    return trimmed;
  },
});
</script>
