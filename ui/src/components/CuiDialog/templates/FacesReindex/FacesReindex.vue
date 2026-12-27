<template>
  <div class="flex flex-col gap-4">
    <span class="text-sm text-pretty">{{ message }}</span>

    <div v-if="started || running" class="flex flex-col gap-2">
      <ProgressBar :mode="checking ? 'indeterminate' : 'determinate'" :value="progressPercent" :show-value="false" class="h-2" />
      <div v-if="running && !checking" class="text-sm text-muted">
        {{ $t('faces.index.progress', { done: status?.done ?? 0, total: status?.total ?? 0 }) }}
      </div>
    </div>

    <span v-if="skippedNames.length" class="text-sm text-pretty text-muted">
      {{ $t('faces.index.skipped_hint', { names: formatList(skippedNames) }) }}
    </span>

    <span v-if="unusable.length" class="text-sm text-pretty text-muted">
      {{ $t('faces.index.unusable_hint', { names: formatList(unusable) }) }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { useFacesReindex } from '@camera.ui/nvr';

import { formatList } from '@/common/format.js';

import type { CustomDialogComponent, DialogRefProps } from '@/composables/useCuiDialog.js';

const dialogRefProps = inject<DialogRefProps>('dialogRefProps')!;

const { t } = useI18n();
const { status, isBusy, checking, refresh, start, cancel } = useFacesReindex();

const started = ref(false);
const finished = ref(false);
const fillValue = ref(0);

const running = computed(() => status.value?.running === true);
const unusable = computed(() => (running.value ? [] : (status.value?.unusable ?? [])));
const skippedNames = computed(() => (running.value ? [] : (status.value?.skippedNames ?? []).filter((name) => !unusable.value.includes(name))));

const message = computed(() => {
  if (finished.value) {
    if (!status.value?.total) return t('faces.index.up_to_date');
    const { done, total } = status.value;
    return t('faces.index.result', { done, count: total });
  }
  if (checking.value) return t('faces.index.checking');
  if (running.value) return t('faces.index.running_hint');
  return t('faces.index.description');
});

const progressPercent = computed(() => {
  if (finished.value) return fillValue.value;
  const total = status.value?.total ?? 0;
  if (total <= 0) return 0;
  return Math.min(100, Math.round((((status.value?.done ?? 0) + (status.value?.skipped ?? 0)) / total) * 100));
});

async function onConfirm(): Promise<null> {
  if (running.value) {
    cancel();
  } else {
    started.value = true;
    start();
  }
  return null;
}

watch(running, (now, was) => {
  if (!was || now || !started.value) return;
  finished.value = true;
  fillValue.value = status.value?.total ? 100 : 0;
  if (!status.value?.total) requestAnimationFrame(() => (fillValue.value = 100));
});

watchEffect(() => {
  if (dialogRefProps.hideConfirmButton) dialogRefProps.hideConfirmButton.value = finished.value;
  if (dialogRefProps.confirmText) {
    dialogRefProps.confirmText.value = running.value ? t('common.action.stop') : t('search.index.start');
  }
  if (dialogRefProps.confirmButtonProps) dialogRefProps.confirmButtonProps.value = running.value ? { severity: 'danger' } : {};
  if (dialogRefProps.disabled) dialogRefProps.disabled.value = isBusy.value;
});

onMounted(() => {
  if (status.value?.running) started.value = true;
  refresh().then(() => {
    if (status.value?.running) started.value = true;
  });
});

defineExpose<CustomDialogComponent>({ onConfirm });
</script>
