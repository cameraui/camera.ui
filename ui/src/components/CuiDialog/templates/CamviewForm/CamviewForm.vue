<template>
  <Form ref="formRef" class="flex flex-col gap-6" :validation-schema="userPreferencesCamviewViewsLayoutSchema" :initial-values="viewForm">
    <Field v-slot="{ field, errors }" v-model.trim="viewForm.name" name="name" as="div" class="flex flex-col field-gap">
      <label for="name" class="cui-label">{{ $t('components.form.label.name') }}</label>
      <InputGroup>
        <InputText v-bind="field" :invalid="errors.length > 0" :loading="isLoading" type="text" />
      </InputGroup>

      <Transition name="fade">
        <ErrorMessage name="name" class="cui-input-error" />
      </Transition>
    </Field>

    <Divider class="m-0 py-3" />

    <div class="flex flex-col gap-6 justify-center">
      <Transition name="fade">
        <span v-if="noViewSelected" class="text-red-500 text-center mb-5">{{ $t('components.form.error.no_view_selected') }}</span>
      </Transition>

      <div class="md:max-h-[450px] overflow-y-auto">
        <label class="block cui-label mb-3">{{ $t('components.form.label.views') }}</label>
        <div class="view-select-container">
          <div v-for="i in availableViews" :key="i" class="view-select-item w-full" @click="viewForm.viewSize = i">
            <div class="view-select-item-icon w-full p-3" :class="{ 'selected-view': viewForm.viewSize === i }">
              <CuiCameraGridIconLayout :size="i" style="width: 100%; height: 100%" />
            </div>

            <span class="view-select-item-label text-muted mt-3 px-2 py-1 cui-rounded-corners" :class="{ 'selected-view-label': viewForm.viewSize === i }"
              >{{ i }} {{ $t('views.camview.cameras') }}</span
            >
          </div>
        </div>
      </div>
    </div>
  </Form>
</template>

<script setup lang="ts">
import { ErrorMessage, Field, Form } from 'vee-validate';

import { deepToRaw } from '@/common/utils.js';
import { userPreferencesCamviewViewsLayoutSchema } from '@/schemas/users.schema.js';

import type { DialogRefProps } from '@/composables/useCuiDialog.js';
import type { DBCamviewLayout, DBCamviewViewSize } from '@shared/types';
import type { CamviewFormProps } from './types.js';

const props = defineProps<CamviewFormProps>();

const log = useLogger();
const toast = useCuiToast();
const { t } = useI18n();
const dialogRefProps = inject<DialogRefProps>('dialogRefProps')!;

const { form, views } = toRefs(props);
const formRef = useTemplateRef<InstanceType<typeof Form>>('formRef');
const availableViews = ref<DBCamviewViewSize[]>([1, 4, 6, 7, 9, 10, 12, 13, 15, 16, 20, 26, 32, 40, 46, 52, 58, 64]);
const noViewSelected = ref(true);
const isEditing = ref(Boolean(form.value));
const viewForm = ref<DBCamviewLayout>(form.value ? deepToRaw(form.value) : ({} as DBCamviewLayout));

if (!isEditing.value) {
  viewForm.value.viewSize = availableViews.value[0];
}

const isLoading = computed(() => Boolean(dialogRefProps.loading?.value));

async function onConfirm(): Promise<DBCamviewLayout | null | undefined> {
  if (!formRef.value) {
    return;
  }

  const viewAlreadyExist = views.value.find((view) => view.name === viewForm.value.name);
  if (viewAlreadyExist && !isEditing.value) {
    log.error('View already exists', viewAlreadyExist);
    toast.add({ severity: 'error', detail: t('components.toast.validation_failed'), life: 3000 });
    return null;
  }

  if (noViewSelected.value) {
    log.error('No view selected');
    toast.add({ severity: 'error', detail: t('components.toast.validation_failed'), life: 3000 });
    return null;
  }

  viewForm.value.cameras = [];
  viewForm.value.type = 'view';

  formRef.value.setFieldValue('type', 'view');
  formRef.value.setFieldValue('cameras', []);

  const result = await formRef.value.validate();

  if (!result?.valid) {
    log.error('Validation failed', result);
    toast.add({ severity: 'error', detail: t('components.toast.validation_failed'), life: 3000 });
    return null;
  }

  return deepToRaw(viewForm.value);
}

watch(
  viewForm,
  (newForm) => {
    for (const [key, val] of Object.entries(newForm)) {
      formRef.value?.setFieldValue(key, val);
    }

    if (newForm.viewSize) {
      noViewSelected.value = false;
    }
  },
  { deep: true, immediate: true },
);

defineExpose({
  isLoading,
  onConfirm,
});
</script>

<style scoped>
.view-select-container {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(4, 1fr);
  gap: 30px;
}

.view-select-item {
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.view-select-item-icon {
  transition: box-shadow 0.2s;
  background: var(--border-color);
  border-radius: 8px;
}

.view-select-item-label {
  font-size: 14px;
  border-radius: 4px;
}

.view-select-item:hover .view-select-item-icon,
.selected-view {
  box-shadow: inset 0px 0px 0px 1px var(--text-primary-color);
}

.view-select-item:hover .view-select-item-label,
.selected-view-label {
  transition: background 0.2s;
  background: var(--text-primary-color);
  color: #fff !important;
}
</style>
