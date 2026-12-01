<template>
  <Form class="w-full" :validation-schema="cameraCreateSchema">
    <CuiCameraSetup ref="setupRef" :form="cameraForm" :is-loading="isLoading" />
  </Form>
</template>

<script setup lang="ts">
import { defaultCameraSettings } from '@shared/types';
import { Form } from 'vee-validate';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { normalizeSource } from '@/common/cameraSources.js';
import { deepToRaw } from '@/common/utils.js';
import { cameraSetupControls } from '@/components/CuiCameraSetup/cameraSetupControls.js';
import { cameraCreateSchema } from '@/schemas/cameras.schema.js';
import { DEFAULT_CAMERA } from './types.js';

import type { CameraSetupForm, CuiCameraSetupExposed } from '@/components/CuiCameraSetup/types.js';
import type { CreateCameraInput } from '@shared/types';

const camerasQuery = new CamerasQuery();

const drawer = useCuiCameraDrawer();

const { mutateAsync: addCamera, isPending: addLoading } = camerasQuery.createCameraQuery();

const setupRef = useTemplateRef<CuiCameraSetupExposed>('setupRef');
const cameraForm = ref<CameraSetupForm>(deepToRaw(DEFAULT_CAMERA));

const isLoading = computed(() => addLoading.value);

async function onSave() {
  if (!(await setupRef.value?.next())) return null;

  const { activityMode, snapshotMode, recordingMode, sources, ...camera } = deepToRaw(cameraForm.value);
  const defaults = defaultCameraSettings();

  const newCameraData: Omit<CreateCameraInput, '_id'> = {
    ...defaults,
    ...camera,
    interfaceSettings: { ...defaults.interfaceSettings, activityMode },
    snapshotSettings: { ...defaults.snapshotSettings, mode: snapshotMode },
    recordingSettings: { ...defaults.recordingSettings, mode: recordingMode },
    sources: sources.map((input) => ({
      ...input,
      muted: input.muted ?? false,
      backchannelDisabled: input.backchannelDisabled ?? false,
      urls: input.urls.map(normalizeSource).filter(Boolean),
    })),
  };

  const created = await addCamera({ cameraData: newCameraData });
  drawer.open({ cameraName: created.name });
}

defineExpose({
  isLoading,
  onConfirm: onSave,
  ...cameraSetupControls(setupRef),
});
</script>

<style scoped></style>
