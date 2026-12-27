<template>
  <div class="flex flex-col gap-4">
    <span class="text-wrap">{{ cameraName ? $t('nvr.delete.confirm', { name: cameraName }) : $t('nvr.delete.confirm_removed') }}</span>
    <CuiToggleRow :label="$t('nvr.delete.events')" :hint="$t('nvr.delete.events_hint')" label-for="deleteRecordingsEvents">
      <ToggleSwitch v-model="withEvents" input-id="deleteRecordingsEvents" />
    </CuiToggleRow>
  </div>
</template>

<script setup lang="ts">
import type { CustomDialogComponent } from '@/composables/useCuiDialog.js';
import type { DeleteCameraRecordingsProps } from './types.js';

defineProps<DeleteCameraRecordingsProps>();

const withEvents = ref(false);

defineExpose<CustomDialogComponent>({
  onConfirm: async () => withEvents.value,
});
</script>
