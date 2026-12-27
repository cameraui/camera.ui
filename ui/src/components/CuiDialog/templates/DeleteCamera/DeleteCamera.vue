<template>
  <div class="flex flex-col gap-4">
    <span class="text-wrap">{{ $t('cameras.delete.confirm', { count }) }}</span>
    <CuiToggleRow v-if="isAvailable" :label="$t('cameras.delete.with_recordings')" :hint="$t('cameras.delete.with_recordings_hint')" label-for="removeCameraRecordings">
      <ToggleSwitch v-model="withRecordings" input-id="removeCameraRecordings" />
    </CuiToggleRow>
  </div>
</template>

<script setup lang="ts">
import { useRecordingsDelete } from '@camera.ui/nvr';

import type { DeleteCameraProps } from './types.js';
import type { CustomDialogComponent } from '@/composables/useCuiDialog.js';

withDefaults(defineProps<DeleteCameraProps>(), { count: 1 });

const { isAvailable } = useRecordingsDelete();

const withRecordings = ref(false);

defineExpose<CustomDialogComponent>({
  onConfirm: async () => isAvailable.value && withRecordings.value,
});
</script>
