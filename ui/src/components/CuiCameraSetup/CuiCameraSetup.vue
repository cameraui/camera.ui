<template>
  <!-- eslint-disable vue/no-mutating-props -- form is a shared reactive object owned by the parent dialog -->
  <div ref="rootRef" class="flex flex-col w-full gap-6 pb-2">
    <div class="flex items-baseline justify-between gap-4">
      <span class="text-sm">{{ stepHint }}</span>
      <span class="text-sm text-muted shrink-0">{{ stepIndex + 1 }} / {{ SETUP_STEPS.length }}</span>
    </div>

    <CuiCameraDetailsFields v-show="step === 'camera'" :form="form" :is-loading="isLoading">
      <slot name="details" />
    </CuiCameraDetailsFields>

    <div v-show="step === 'operation'" class="flex flex-col gap-6">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div class="flex flex-col field-gap">
          <label class="cui-label">{{ $t('components.dialog.components.new_camera.power') }}</label>
          <SelectButton
            :model-value="form.info.power ?? 'mains'"
            :options="powerOptions"
            option-label="label"
            option-value="value"
            :allow-empty="false"
            :disabled="isLoading"
            fluid
            @update:model-value="setPower"
          />
        </div>

        <div class="flex flex-col field-gap">
          <label class="cui-label">{{ $t('components.dialog.components.new_camera.connection') }}</label>
          <SelectButton
            :model-value="form.isCloud"
            :options="connectionOptions"
            option-label="label"
            option-value="value"
            :allow-empty="false"
            :disabled="isLoading"
            fluid
            @update:model-value="setCloud"
          />
        </div>
      </div>

      <Divider class="my-0" />

      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ $t('components.form.label.activity_mode') }}</label>
        <InputGroup>
          <Select v-model="form.activityMode" :options="activityOptions" option-label="label" option-value="value" :loading="isLoading" />
        </InputGroup>
        <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t(ACTIVITY_MODE_KEYS[form.activityMode].hint) }}</Message>
      </div>

      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ $t('components.form.label.snapshot_mode') }}</label>
        <InputGroup>
          <Select v-model="form.snapshotMode" :options="snapshotOptions" option-label="label" option-value="value" :loading="isLoading" />
        </InputGroup>
        <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t(SNAPSHOT_MODE_KEYS[form.snapshotMode].hint) }}</Message>
      </div>

      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ $t('components.form.label.recording_mode') }}</label>
        <InputGroup>
          <Select v-model="form.recordingMode" :options="recordingOptions" option-label="label" option-value="value" :loading="isLoading" />
        </InputGroup>
        <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t(RECORDING_MODE_KEYS[form.recordingMode].hint) }}</Message>
      </div>

      <CuiToggleRow :label="$t('components.dialog.components.new_camera.keep_ready')" :hint="$t('components.dialog.components.new_camera.keep_ready_hint')">
        <ToggleSwitch :model-value="keepReady" :loading="isLoading" @value-change="setKeepReady" />
      </CuiToggleRow>
    </div>

    <div v-show="step === 'sources'" class="flex flex-col gap-6">
      <CuiCameraSources ref="sourcesRef" :sources="form.sources" :is-loading="isLoading" :keep-ready="keepReady" />

      <div class="flex justify-center">
        <Button
          severity="secondary"
          outlined
          :label="$t('components.dialog.components.new_camera.another_source')"
          :loading="isLoading"
          class="cui-button-medium"
          @click="sourcesRef?.newSource()"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { cameraPresets, hasCloudProtocol } from '@shared/types';
import { useFormContext } from 'vee-validate';

import { ACTIVITY_MODE_KEYS, labeledOptions, RECORDING_MODE_KEYS, SNAPSHOT_MODE_KEYS } from '@/common/cameraOptions.js';
import { SETUP_STEP_FIELDS, SETUP_STEPS } from './types.js';

import type { CameraPower } from '@camera.ui/sdk';
import type { CuiCameraSetupProps, SetupStep } from './types.js';

const props = withDefaults(defineProps<CuiCameraSetupProps>(), {
  adopted: false,
});

const { t } = useI18n();
const validation = useFormContext();

const rootRef = useTemplateRef<HTMLElement>('rootRef');
const sourcesRef = useTemplateRef<{ newSource: () => void }>('sourcesRef');

const step = ref<SetupStep>('camera');

const stepIndex = computed(() => SETUP_STEPS.indexOf(step.value));
const stepHint = computed(() => {
  if (step.value === 'camera') return t('components.dialog.components.new_camera.camera_hint');
  if (step.value === 'operation') return t('components.dialog.components.new_camera.operation_hint');
  return props.adopted ? t('components.dialog.components.new_camera.sources_hint_adopted') : t('components.dialog.components.new_camera.sources_hint');
});
const confirmText = computed(() => (stepIndex.value < SETUP_STEPS.length - 1 ? t('components.form.button.next') : undefined));
const cancelText = computed(() => (stepIndex.value > 0 ? t('components.form.button.back') : undefined));
const powerOptions = computed(() => [
  { label: t('components.dialog.components.new_camera.power_mains'), value: 'mains' },
  { label: t('components.dialog.components.new_camera.power_battery'), value: 'battery' },
]);
const connectionOptions = computed(() => [
  { label: t('components.dialog.components.new_camera.connection_local'), value: false },
  { label: t('components.dialog.components.new_camera.connection_cloud'), value: true },
]);
const activityOptions = computed(() => labeledOptions(ACTIVITY_MODE_KEYS, t));
const snapshotOptions = computed(() => labeledOptions(SNAPSHOT_MODE_KEYS, t));
const recordingOptions = computed(() => labeledOptions(RECORDING_MODE_KEYS, t));
const streamSources = computed(() => props.form.sources.filter((source) => source.role !== 'snapshot'));
const keepReady = computed(() => streamSources.value.length > 0 && streamSources.value.every((source) => source.hotMode && source.preload));
const cloudUrl = computed(() => hasCloudProtocol(props.form.sources.flatMap((source) => source.urls)));

function goTo(target: SetupStep): void {
  step.value = target;
  rootRef.value?.closest('.p-dialog-body')?.scrollTo({ top: 0 });
}

async function next(): Promise<boolean> {
  const { errors } = await validation.validate({ mode: 'silent' });
  const failing = Object.keys(errors).filter((path) => errors[path]);
  const invalid = SETUP_STEPS.slice(0, stepIndex.value + 1).find((item) => failing.some(SETUP_STEP_FIELDS[item]));

  if (invalid) {
    goTo(invalid);
    await Promise.all(failing.filter(SETUP_STEP_FIELDS[invalid]).map((path) => validation.validateField(path)));
    return false;
  }

  if (stepIndex.value === SETUP_STEPS.length - 1) return true;

  goTo(SETUP_STEPS[stepIndex.value + 1]);
  return false;
}

function back(): boolean {
  if (stepIndex.value === 0) return false;

  goTo(SETUP_STEPS[stepIndex.value - 1]);
  return true;
}

/* eslint-disable vue/no-mutating-props -- form is the parent dialog's reactive object */
function setPower(power: CameraPower): void {
  props.form.info.power = power;
  applyPresets();
}

function setCloud(isCloud: boolean): void {
  props.form.isCloud = isCloud;
  applyPresets();
}

function setKeepReady(ready: boolean): void {
  for (const source of streamSources.value) {
    source.hotMode = ready;
    source.preload = ready;
  }
}

function applyPresets(): void {
  const presets = cameraPresets(props.form.info.power, props.form.isCloud);
  props.form.activityMode = presets.activityMode;
  props.form.snapshotMode = presets.snapshotMode;
  props.form.recordingMode = presets.recordingMode;
  setKeepReady(presets.keepConnected);
}
/* eslint-enable vue/no-mutating-props */

watch(cloudUrl, (cloud) => {
  if (cloud && !props.form.isCloud) setCloud(true);
});

defineExpose({
  confirmText,
  cancelText,
  next,
  back,
});
</script>

<style scoped></style>
