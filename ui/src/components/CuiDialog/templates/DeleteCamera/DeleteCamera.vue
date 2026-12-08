<template>
  <div class="flex flex-col gap-4">
    <span class="text-wrap">{{ count > 1 ? $t('components.dialog.message.confirm_remove_cameras', { count }) : $t('components.dialog.message.confirm_remove') }}</span>
    <CuiToggleRow
      v-if="isAvailable"
      :label="$t('components.dialog.message.remove_camera_recordings')"
      :hint="$t('components.dialog.message.remove_camera_recordings_hint')"
      label-for="removeCameraRecordings"
    >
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
