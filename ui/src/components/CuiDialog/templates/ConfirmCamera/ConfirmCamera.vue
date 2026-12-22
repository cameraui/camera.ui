<template>
  <Form class="w-full" :validation-schema="confirmCameraSchema">
    <CuiCameraSetup ref="setupRef" :form="cameraForm" :is-loading="isLoading" :owner-plugin-id="originalDraft.pluginInfo?.id" adopted>
      <template #details>
        <div v-if="readOnlyInfo.length" class="flex flex-col gap-6">
          <div v-for="entry in readOnlyInfo" :key="entry.label" class="flex flex-col field-gap">
            <label class="cui-label">{{ entry.label }}</label>
            <InputGroup>
              <InputText :model-value="entry.value" readonly type="text" />
            </InputGroup>
          </div>
        </div>
      </template>
    </CuiCameraSetup>
  </Form>
</template>

<script setup lang="ts">
import { Form } from 'vee-validate';
import * as zod from 'zod';

import { normalizeSource } from '@/common/cameraSources.js';
import { deepToRaw } from '@/common/utils.js';
import { cameraSetupControls } from '@/components/CuiCameraSetup/cameraSetupControls.js';

import type { CameraSetupForm, CuiCameraSetupExposed } from '@/components/CuiCameraSetup/types.js';
import type { DBCamera } from '@shared/types';
import type { ConfirmCameraProps } from './types.js';

const confirmCameraSchema = zod
  .object({
    name: zod.string().trim().min(1),
  })
  .passthrough();

const props = defineProps<ConfirmCameraProps>();

const toast = useCuiToast();
const { t } = useI18n();

const setupRef = useTemplateRef<CuiCameraSetupExposed>('setupRef');
const originalDraft = ref<DBCamera>(deepToRaw(props.draft));
const cameraForm = ref<CameraSetupForm>({
  name: originalDraft.value.name,
  type: originalDraft.value.type,
  room: originalDraft.value.room,
  roomId: originalDraft.value.roomId,
  info: { ...originalDraft.value.info },
  isCloud: originalDraft.value.isCloud,
  sources: originalDraft.value.sources.map((source) => ({
    ...source,
    urls: [...source.urls],
  })),
  activityMode: originalDraft.value.interfaceSettings.activityMode,
  snapshotMode: originalDraft.value.snapshotSettings.mode,
  recordingMode: originalDraft.value.recordingSettings.mode,
  plugins: [...originalDraft.value.plugins],
});
const confirming = ref(false);

const readOnlyInfo = computed(() => {
  const entries: { label: string; value: string }[] = [];
  if (originalDraft.value.pluginInfo?.name) entries.push({ label: t('views.devices.plugin'), value: originalDraft.value.pluginInfo.name });
  if (originalDraft.value.nativeId) entries.push({ label: t('views.devices.native_id'), value: originalDraft.value.nativeId });
  return entries;
});

const isLoading = computed(() => confirming.value);

async function onSave(): Promise<void | null> {
  if (!(await setupRef.value?.next())) return null;

  confirming.value = true;

  try {
    const { activityMode, snapshotMode, recordingMode, sources, ...camera } = cameraForm.value;
    const draft: DBCamera = {
      ...originalDraft.value,
      ...camera,
      interfaceSettings: { ...originalDraft.value.interfaceSettings, activityMode },
      snapshotSettings: { ...originalDraft.value.snapshotSettings, mode: snapshotMode },
      recordingSettings: { ...originalDraft.value.recordingSettings, mode: recordingMode },
      sources: sources.map((source) => ({
        ...source,
        urls: source.urls.map(normalizeSource).filter(Boolean),
      })),
    };
    await props.onConfirm(draft);
  } catch (error) {
    toast.add({ severity: 'error', summary: t('views.devices.confirm_title'), detail: error, life: 3000 });
    return null;
  } finally {
    confirming.value = false;
  }
}

defineExpose({
  isLoading,
  onConfirm: onSave,
  ...cameraSetupControls(setupRef),
});
</script>

<style scoped></style>
