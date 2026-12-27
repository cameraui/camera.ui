<template>
  <div class="flex flex-col gap-4 w-full">
    <div v-if="props.cropUrl" class="flex justify-center">
      <div class="relative">
        <img :src="props.cropUrl" :alt="displayOldName" class="w-36 h-36 rounded-xl object-cover bg-neutral-900" />
        <span v-if="props.confidence" class="absolute bottom-1 right-1 text-xs font-medium px-1 rounded bg-black/60" :class="confidenceColor">
          {{ formatPercent(props.confidence) }}
        </span>
      </div>
    </div>

    <div class="flex flex-col gap-2 w-full">
      <label class="cui-label">{{ $t('recordings.face.identified_as') }}</label>
      <InputText :model-value="displayOldName" class="w-full" fluid disabled />
    </div>

    <div class="flex flex-col gap-2 w-full">
      <label for="reassignTarget" class="cui-label">{{ $t('recordings.face.right_person') }}</label>
      <Select
        id="reassignTarget"
        v-model="selected"
        :options="options"
        option-label="label"
        option-value="value"
        class="w-full"
        fluid
        :loading="namesLoading"
        :disabled="namesLoading"
        :placeholder="$t('faces.person.choose_name')"
      />
    </div>

    <Message v-if="warning" severity="warn" size="small" class="whitespace-pre-line" :closable="false">{{ warning }}</Message>
  </div>
</template>

<script setup lang="ts">
import { useFaceActions } from '@camera.ui/nvr';

import { FACE_CLARITY_CLEAR, FACE_CLARITY_UNCLEAR } from '@/common/constants.js';
import { formatList, formatPercent } from '@/common/format.js';

import type { CustomDialogComponent } from '@/composables/useCuiDialog.js';
import type { EventFaceCheck } from '@camera.ui/nvr';
import type { FaceReassignProps } from './types.js';

const props = defineProps<FaceReassignProps>();

const { t } = useI18n();
const { isAvailable, knownNames: loadKnownNames, checkEventFace } = useFaceActions();

const selected = ref<string | null>(null);
const knownNames = ref<string[]>([]);
const namesLoading = ref(true);
const check = ref<EventFaceCheck>();

const displayOldName = computed(() => (props.oldName === 'unknown' ? t('recordings.face.unknown') : props.oldName));

const confidenceColor = computed(() => {
  const confidence = props.confidence ?? 0;
  if (confidence >= 0.9) return 'text-green-400';
  if (confidence >= 0.7) return 'text-yellow-400';
  return 'text-red-400';
});

const warning = computed(() => {
  const found = check.value;
  if (!found || selected.value === '') return '';
  const clarity = found.clarity ?? 1;
  if (clarity < FACE_CLARITY_UNCLEAR) return t('recordings.face.unclear_hint');
  const filed = (found.alsoFiledUnder ?? []).filter((name) => name !== props.oldName && name !== selected.value);
  const lines: string[] = [];
  if (filed.length) lines.push(t('faces.assign.filed_under', { names: formatList(filed) }));
  if (clarity < FACE_CLARITY_CLEAR) lines.push(t('faces.assign.partly_visible'));
  return lines.join('\n');
});

const options = computed(() => {
  const opts = knownNames.value.filter((name) => name !== props.oldName).map((name) => ({ label: name, value: name }));
  if (props.oldName !== 'unknown') {
    opts.push({ label: t('recordings.face.mark_unknown'), value: '' });
  }
  return opts;
});

async function loadCheck() {
  try {
    const options = props.attrIndex !== undefined ? { attrIndex: props.attrIndex } : undefined;
    check.value = await checkEventFace(props.eventId, props.segIndex, props.oldName, options);
  } catch {
    // ignore
  }
}

watch(
  isAvailable,
  async (available) => {
    if (!available) return;
    loadCheck();

    try {
      knownNames.value = await loadKnownNames();
    } catch {
      // the select stays empty, unknown-option still works
    } finally {
      namesLoading.value = false;
    }
  },
  { immediate: true },
);

defineExpose<CustomDialogComponent>({
  onConfirm: async () => selected.value,
});
</script>
