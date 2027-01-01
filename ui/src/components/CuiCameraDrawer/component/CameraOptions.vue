<template>
  <div class="drawer-header cui-panel-header flex items-center w-full h-[var(--cui-panel-header,45px)] border-b-[1px] border-color px-3">
    <span class="font-semibold text-lg truncate">{{ cameraName }}</span>
    <Button text rounded severity="secondary" class="ml-auto cui-icon-md shrink-0" @click="emit('close')">
      <template #icon>
        <i-mdi:close width="100%" height="100%" />
      </template>
    </Button>
  </div>

  <Form
    ref="formRef"
    class="w-full"
    :style="{
      height: `calc(100% - var(--cui-panel-header, 45px) - ${showSaveButton ? '70px' : '0px'})`,
    }"
    :validation-schema="cameraPatchSchema"
  >
    <Tabs v-model:value="currentSegment" scrollable class="w-full h-full">
      <TabList class="justify-between" :pt="{ tablist: { class: 'h-[65px]' }, activeBar: { class: '!w-auto' } }">
        <!-- @vue-ignore -->
        <Tab v-for="(segment, i) in segments" :key="i" v-slot="slotProps" :value="segment.name" as-child>
          <div
            v-bind="(slotProps as any).a11yAttrs"
            class="flex flex-col items-center justify-center flex-1 content-background !py-3"
            :class="[
              {
                'hover:!text-color active:!text-color focus:!text-color': !(slotProps as any).active,
              },
              (slotProps as any).class,
            ]"
            @click="(slotProps as any).onClick"
          >
            <component :is="segment.icon" class="w-5 h-5" />
            <span class="text-xs truncate">{{ $t(segment.labelKey) }}</span>
          </div>
        </Tab>
      </TabList>

      <TabPanels class="p-0 h-[calc(100%-65px)]">
        <div class="w-full h-full max-h-full overflow-y-scroll">
          <!-- @vue-ignore -->
          <TabPanel v-for="(segment, i) in segments" :key="i" v-slot="slotProps" :value="segment.name" as-child>
            <div v-if="(slotProps as any).active" :class="(slotProps as any).class" v-bind="(slotProps as any).a11yAttrs">
              <div v-if="!cameraForm || !camera || !cameraDevice" class="flex w-full h-full items-center justify-center mt-5">
                <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
              </div>

              <CuiEditGate v-else :editable="editable" hint-class="px-4 pt-4" class="w-full h-full">
                <Overview
                  v-if="currentSegment === 'overview'"
                  :camera
                  :camera-device
                  :loading="isLoading"
                  :latest-snapshot-src="latestSnapshotSrc"
                  @close="emit('close')"
                ></Overview>
                <Sources v-if="currentSegment === 'sources'" v-model="cameraForm" :camera :camera-device :loading="isLoading" @close="emit('close')"></Sources>
                <Settings v-if="currentSegment === 'settings'" v-model="cameraForm" :camera :camera-device :loading="isLoading" @close="emit('close')"></Settings>
                <Plugins v-if="currentSegment === 'plugins'" :camera :camera-device :loading="isLoading" @close="emit('close')"></Plugins>
              </CuiEditGate>
            </div>
          </TabPanel>
        </div>
      </TabPanels>
    </Tabs>

    <div v-if="showSaveButton" class="w-full flex items-center justify-center p-4 h-[70px]">
      <Button fluid class="cui-button-medium" :label="$t('common.action.save')" @click="onFormSubmit"></Button>
    </div>
  </Form>
</template>

<script setup lang="ts">
import { Form } from 'vee-validate';
import CctvIcon from '~icons/bxs/cctv';
import SourceIcon from '~icons/humbleicons/url';
import SettingsIcon from '~icons/mdi/cog';
import PluginsIcon from '~icons/tabler/puzzle-filled';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { deepToRaw } from '@/common/utils.js';
import { cameraPatchSchema } from '@/schemas/cameras.schema.js';

import type { ReactiveCameraDevice } from '@camera.ui/browser';
import type { DBCamera } from '@shared/types';
import type { CameraOptionsEmits, CameraOptionsProps, CameraOptionsSegment } from './types.js';

const camerasQuery = new CamerasQuery();

const props = defineProps<CameraOptionsProps>();

const emit = defineEmits<CameraOptionsEmits>();

const log = useLogger();
const toast = useCuiToast();
const { t } = useI18n();
const { latestSnapshotSrc } = toRefs(props);

const cameraName = ref(props.cameraName);

const { camera: liveCameraDevice, isLoading: cameraDeviceLoading } = useCameraById(cameraName);

const { data: camera, isBusy: cameraLoading } = camerasQuery.getCameraQuery(cameraName);
const { mutate: patchCamera, isPending: patchLoading } = camerasQuery.patchCameraQuery();

const formRef = useTemplateRef<InstanceType<typeof Form>>('formRef');
const cameraDevice = shallowRef<ReactiveCameraDevice>();
const cameraForm = ref<DBCamera>();
const currentSegment = ref('overview');
const ALL_SEGMENTS: CameraOptionsSegment[] = [
  {
    name: 'overview',
    labelKey: 'common.section.overview',
    icon: CctvIcon,
  },
  {
    name: 'sources',
    labelKey: 'cameras.source.title',
    icon: SourceIcon,
    right: 'sources:read',
    edit: 'sources:write',
  },
  {
    name: 'settings',
    labelKey: 'common.section.settings',
    icon: SettingsIcon,
    right: 'settings:read',
    edit: 'settings:write',
  },
  {
    name: 'plugins',
    labelKey: 'common.noun.plugins',
    icon: PluginsIcon,
    right: 'settings:read',
    edit: 'settings:write',
  },
];

const isLoading = computed(() => cameraLoading.value || cameraDeviceLoading.value || patchLoading.value);

const segments = computed(() => ALL_SEGMENTS.filter(({ right }) => !right || can(right, camera.value?._id)));
const editable = computed(() => {
  const right = segments.value.find(({ name }) => name === currentSegment.value)?.edit;
  return !right || can(right, camera.value?._id);
});
const showSaveButton = computed(() => editable.value && (currentSegment.value === 'sources' || currentSegment.value === 'settings'));

function withPipSources(values: Record<string, any>): Record<string, any> {
  if (!Array.isArray(values.sources)) {
    return values;
  }

  return {
    ...values,
    sources: values.sources.map((source: { _id?: string }, index: number) => {
      const formSource = cameraForm.value?.sources.find((s) => s._id && s._id === source._id) ?? cameraForm.value?.sources[index];
      return {
        ...source,
        childSourceId: formSource?.childSourceId ?? null,
        childCameraId: formSource?.childCameraId ?? null,
        childCameraRole: formSource?.childCameraRole ?? null,
        ...(formSource?.pipDisabled !== undefined && { pipDisabled: formSource.pipDisabled }),
      };
    }),
  };
}

// the server refuses the whole form when one field is not allowed
function allowedFields({ roomId, privacy, ...values }: Record<string, any>): Record<string, any> {
  const id = camera.value?._id;
  return {
    ...values,
    ...(can('rooms:write', id) && roomId !== undefined && { roomId }),
    ...(can('privacy:write', id) && privacy && { privacy }),
  };
}

async function onFormSubmit() {
  const result = await formRef.value?.validate();
  if (result?.valid && result.values) {
    const newName = result.values.name;
    patchCamera(
      { cameraname: cameraName.value, cameraData: allowedFields(withPipSources(result.values)) },
      {
        onSuccess: () => {
          if (newName && newName !== cameraName.value) {
            cameraName.value = newName;
          }
        },
      },
    );
  } else {
    log.error('Validation failed', result);
    toast.add({ severity: 'error', detail: t('common.message.validation_failed'), life: 3000 });
  }
}

watch(
  liveCameraDevice,
  (device) => {
    if (device) {
      cameraDevice.value = device;
    }
  },
  { immediate: true },
);

watch(
  () => props.cameraName,
  (name) => {
    cameraDevice.value = undefined;
    cameraName.value = name;
  },
);

watch(
  camera,
  (data) => {
    if (data) {
      cameraForm.value = deepToRaw(data);
    }
  },
  { deep: true, immediate: true },
);
</script>

<style scoped>
.drawer-header {
  background: var(--p-drawer-background);
}
</style>
