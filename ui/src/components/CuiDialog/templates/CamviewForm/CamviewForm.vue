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

    <div v-if="type === 'dnd'" class="flex flex-col gap-6 justify-center">
      <Transition name="fade">
        <span v-if="noCamerasSelected" class="text-red-500 text-center mb-5">{{ $t('components.form.error.no_cameras_selected') }}</span>
      </Transition>

      <div class="md:max-h-[350px] overflow-y-auto">
        <label class="block cui-label mb-3">{{ $t('components.form.label.cameras') }}</label>
        <div v-for="(camera, index) in cameras" :key="index" class="cui-list-item">
          <CuiListItem class="h-14" :active="selectedDndCameras.some((c) => c._id === camera._id)" @click="toggleCamera(camera)">
            <span>{{ camera.name }}</span>

            <template #append>
              <ToggleSwitch :model-value="selectedDndCameras.some((c) => c._id === camera._id)" @update:model-value="toggleCamera(camera)" />
            </template>
          </CuiListItem>
        </div>
      </div>
    </div>
    <div v-else class="flex flex-col gap-6 justify-center">
      <Transition name="fade">
        <span v-if="noViewSelected" class="text-red-500 text-center mb-5">{{ $t('components.form.error.no_view_selected') }}</span>
      </Transition>

      <div class="md:max-h-[450px] overflow-y-auto">
        <label class="block cui-label mb-3">{{ $t('components.form.label.views') }}</label>
        <div class="view-select-container">
          <button
            v-for="i in CAMVIEW_PRESETS"
            :key="i"
            type="button"
            class="view-select-item w-full"
            :aria-pressed="!viewForm.grid && viewForm.viewSize === i"
            @click="selectPreset(i)"
          >
            <span class="view-select-item-icon block w-full p-3" :class="{ 'selected-view': !viewForm.grid && viewForm.viewSize === i }">
              <component v-if="i !== CAMVIEW_MAX_SLOTS" :is="resolveIcon(i)" style="width: 100%; height: 100%" />
              <span v-else aria-hidden="true" class="grid-preview" :style="{ '--grid-rows': CAMVIEW_GRID_MAX_DIMENSION, '--grid-columns': CAMVIEW_GRID_MAX_DIMENSION }">
                <span v-for="slot in CAMVIEW_MAX_SLOTS" :key="slot" />
              </span>
            </span>

            <span class="view-select-item-label text-muted mt-3 px-2 py-1 cui-rounded-corners" :class="{ 'selected-view-label': !viewForm.grid && viewForm.viewSize === i }"
              >{{ i }} {{ $t('views.camview.cameras') }}</span
            >
          </button>
          <button type="button" class="view-select-item w-full" :aria-pressed="Boolean(viewForm.grid)" @click="selectCustom">
            <span class="view-select-item-icon block w-full p-3" :class="{ 'selected-view': viewForm.grid }">
              <span
                aria-hidden="true"
                class="grid-preview"
                :style="{ '--grid-rows': viewForm.grid?.rows ?? 2, '--grid-columns': viewForm.grid?.columns ?? 2 }"
              >
                <span v-for="slot in (viewForm.grid?.rows ?? 2) * (viewForm.grid?.columns ?? 2)" :key="slot" />
              </span>
            </span>
            <span class="view-select-item-label text-muted mt-3 px-2 py-1 cui-rounded-corners" :class="{ 'selected-view-label': viewForm.grid }">
              {{ $t('views.camview.custom_grid') }}
            </span>
          </button>
        </div>
        <div v-if="viewForm.grid" class="mt-4 flex flex-wrap gap-4">
          <div class="flex flex-col gap-2">
            <label :for="`${gridId}-rows`" class="cui-label">{{ $t('views.camview.grid_rows') }}</label>
            <select :id="`${gridId}-rows`" v-model.number="viewForm.grid.rows" class="cui-grid-select">
              <option v-for="size in CAMVIEW_GRID_MAX_DIMENSION" :key="size" :value="size">{{ size }}</option>
            </select>
          </div>
          <div class="flex flex-col gap-2">
            <label :for="`${gridId}-columns`" class="cui-label">{{ $t('views.camview.grid_columns') }}</label>
            <select :id="`${gridId}-columns`" v-model.number="viewForm.grid.columns" class="cui-grid-select">
              <option v-for="size in CAMVIEW_GRID_MAX_DIMENSION" :key="size" :value="size">{{ size }}</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  </Form>
</template>

<script setup lang="ts">
import { CAMVIEW_GRID_MAX_DIMENSION, CAMVIEW_MAX_SLOTS, CAMVIEW_PRESETS } from '@shared/types';
import { ErrorMessage, Field, Form } from 'vee-validate';
import { useId } from 'vue';

import { UsersQuery } from '@/api/routes/users.js';
import { deepToRaw } from '@/common/utils.js';
import CuiCameraGridIcon1 from '@/components/CuiIcons/CuiCameraGridIcon1.vue';
import CuiCameraGridIcon10 from '@/components/CuiIcons/CuiCameraGridIcon10.vue';
import CuiCameraGridIcon12 from '@/components/CuiIcons/CuiCameraGridIcon12.vue';
import CuiCameraGridIcon13 from '@/components/CuiIcons/CuiCameraGridIcon13.vue';
import CuiCameraGridIcon15 from '@/components/CuiIcons/CuiCameraGridIcon15.vue';
import CuiCameraGridIcon16 from '@/components/CuiIcons/CuiCameraGridIcon16.vue';
import CuiCameraGridIcon20 from '@/components/CuiIcons/CuiCameraGridIcon20.vue';
import CuiCameraGridIcon26 from '@/components/CuiIcons/CuiCameraGridIcon26.vue';
import CuiCameraGridIcon4 from '@/components/CuiIcons/CuiCameraGridIcon4.vue';
import CuiCameraGridIcon6 from '@/components/CuiIcons/CuiCameraGridIcon6.vue';
import CuiCameraGridIcon7 from '@/components/CuiIcons/CuiCameraGridIcon7.vue';
import CuiCameraGridIcon9 from '@/components/CuiIcons/CuiCameraGridIcon9.vue';
import { userPreferencesCamviewViewsLayoutSchema } from '@/schemas/users.schema.js';

import type { DialogRefProps } from '@/composables/useCuiDialog.js';
import type { DBCamera, DBCamviewLayout, DBCamviewLayoutCamera, DBCamviewViewSize } from '@shared/types';
import type { CamviewFormProps } from './types.js';

const usersQuery = new UsersQuery();

const props = defineProps<CamviewFormProps>();
const gridId = useId();

const log = useLogger();
const toast = useCuiToast();
const { t } = useI18n();
const dialogRefProps = inject<DialogRefProps>('dialogRefProps')!;

const authStore = useAuthStore();
const { user } = storeToRefs(authStore);

const { mutateAsync: addView, isPending: addViewPending } = usersQuery.createViewQuery();
const { mutateAsync: patchView, isPending: patchViewPending } = usersQuery.patchViewQuery();

const { form, type, cameras, views } = toRefs(props);
const formRef = useTemplateRef<InstanceType<typeof Form>>('formRef');
const noViewSelected = ref(true);
const noCamerasSelected = ref(true);
const selectedDndCameras = ref<DBCamera[]>([]);
const isEditing = ref(Boolean(form.value));
const viewForm = ref<DBCamviewLayout>(form.value ? deepToRaw(form.value) : ({} as DBCamviewLayout));

if (!isEditing.value && type.value === 'view') {
  viewForm.value.viewSize = CAMVIEW_PRESETS[0];
}

const isLoading = computed(() => Boolean(dialogRefProps.loading?.value || addViewPending.value || patchViewPending.value));

function selectPreset(size: DBCamviewViewSize): void {
  viewForm.value.viewSize = size;
  viewForm.value.grid = null;
}

function selectCustom(): void {
  viewForm.value.viewSize = CAMVIEW_MAX_SLOTS;
  viewForm.value.grid ??= { rows: 2, columns: 2 };
}

function toggleCamera(camera: DBCamera): void {
  const index = selectedDndCameras.value.findIndex((c) => c._id === camera._id);

  if (index === -1) {
    if (selectedDndCameras.value.length < CAMVIEW_MAX_SLOTS) selectedDndCameras.value.push(camera);
  } else {
    selectedDndCameras.value.splice(index, 1);
  }
}

function resolveIcon(size: DBCamviewViewSize): any {
  switch (size) {
    case 1:
      return CuiCameraGridIcon1;
    case 4:
      return CuiCameraGridIcon4;
    case 6:
      return CuiCameraGridIcon6;
    case 7:
      return CuiCameraGridIcon7;
    case 9:
      return CuiCameraGridIcon9;
    case 10:
      return CuiCameraGridIcon10;
    case 12:
      return CuiCameraGridIcon12;
    case 13:
      return CuiCameraGridIcon13;
    case 15:
      return CuiCameraGridIcon15;
    case 16:
      return CuiCameraGridIcon16;
    case 20:
      return CuiCameraGridIcon20;
    case 26:
      return CuiCameraGridIcon26;
    default:
      return CuiCameraGridIcon1;
  }
}

async function onConfirm(): Promise<DBCamviewLayout | null | undefined> {
  if (!formRef.value || !user.value) {
    return;
  }

  const viewAlreadyExist = views.value.find((view) => view.name === viewForm.value.name);
  if (viewAlreadyExist && !isEditing.value) {
    log.error('View already exists', viewAlreadyExist);
    toast.add({ severity: 'error', detail: t('components.toast.validation_failed'), life: 3000 });
    return null;
  }

  if (type.value === 'dnd') {
    if (noCamerasSelected.value) {
      log.error('No cameras selected');
      toast.add({ severity: 'error', detail: t('components.toast.validation_failed'), life: 3000 });
      return null;
    }

    const addedCameras: DBCamviewLayoutCamera[] = selectedDndCameras.value.map((camera, index) => ({
      cameraId: camera._id,
      index,
    }));

    viewForm.value.cameras = addedCameras;
    viewForm.value.type = 'dnd';
    viewForm.value.viewSize = 1;

    formRef.value.setFieldValue('type', 'dnd');
    formRef.value.setFieldValue('viewSize', 1);
    formRef.value.setFieldValue('cameras', addedCameras);

    const result = await formRef.value.validate();

    if (!result?.valid) {
      log.error('Validation failed', result);
      toast.add({ severity: 'error', detail: t('components.toast.validation_failed'), life: 3000 });
      return null;
    }

    if (isEditing.value) {
      return await patchView({ username: user.value.username, viewid: viewForm.value._id, viewData: viewForm.value });
    } else {
      return await addView({ username: user.value.username, viewData: viewForm.value });
    }
  } else {
    if (noViewSelected.value) {
      log.error('No view selected');
      toast.add({ severity: 'error', detail: t('components.toast.validation_failed'), life: 3000 });
      return null;
    }

    viewForm.value.cameras = [];
    viewForm.value.type = 'view';

    formRef.value.setFieldValue('viewSize', viewForm.value.viewSize);
    formRef.value.setFieldValue('grid', viewForm.value.grid);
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

    if (newForm.cameras?.length) {
      noCamerasSelected.value = false;
    }
  },
  { deep: true, immediate: true },
);

watch(
  selectedDndCameras,
  (newCameras) => {
    noCamerasSelected.value = newCameras.length === 0;
  },
  { deep: true },
);

onMounted(() => {
  selectedDndCameras.value = cameras.value?.filter((camera) => viewForm.value?.cameras?.some((c) => c.cameraId === camera._id)) || [];
});

defineExpose({
  isLoading,
  onConfirm,
});
</script>

<style scoped>
.view-select-container {
  display: grid;
  grid-template-columns: repeat(3, 1fr);

  gap: 1rem;
}

.grid-preview {
  display: grid;
  aspect-ratio: 970 / 550;
  grid-template: repeat(var(--grid-rows), minmax(0, 1fr)) / repeat(var(--grid-columns), minmax(0, 1fr));
  gap: 1px;
  border: 1px solid currentColor;
  border-radius: 2px;
  background: currentColor;
  overflow: hidden;
}

.grid-preview > span {
  background: var(--border-color);
}

.cui-grid-select {
  min-height: 2.75rem;
  background: var(--border-color);
  border-radius: 8px;
  padding-inline: 0.75rem;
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
