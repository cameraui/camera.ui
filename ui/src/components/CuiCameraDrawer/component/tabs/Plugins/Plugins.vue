<template>
  <div class="p-4 flex flex-col gap-2">
    <SectionLabel :label="$t('components.camera_options.categories')" :loading="categoriesLoading" />

    <CuiChipGroup v-model="selectedExtension" mandatory @update:model-value="updateSelectedPlugin()">
      <CuiChip v-for="extension in EXTENSION_TYPES" :key="extension" size="small" :disabled="extension === 'cameraController' && !hasCameraTab" :value="extension">
        {{ $t(`components.camera_options.chip_${extension}`) }}
      </CuiChip>
    </CuiChipGroup>

    <Divider class="m-0 py-3" />

    <div v-if="selectedExtension === 'cameraController'" class="flex flex-col gap-2">
      <template v-if="!cameraTabPlugins.length">
        <SectionLabel :label="$t('components.camera_options.chip_plugins')" :loading="contentLoading" />
        <span v-if="!contentLoading" class="text-sm text-muted text-center min-h-[30px]">{{ $t('components.camera_options.no_plugins_enabled') }}</span>
      </template>

      <template v-else>
        <SectionLabel :label="$t('components.camera_options.chip_plugins')" :loading="extensionConfigLoading" />

        <CuiChipGroup v-model="selectedPlugin" :disabled="isExtensionsLoading" mandatory class="min-h-[30px]">
          <CuiChip
            v-for="extension in cameraTabPlugins"
            :key="extension.pluginName"
            v-tooltip.top="pluginChipTooltip(extension.pluginName)"
            size="small"
            :disabled="isPluginChipDisabled(extension.pluginName, selectedPlugin)"
            :value="extension.pluginName"
          >
            {{ extension.displayName }}
          </CuiChip>
        </CuiChipGroup>

        <template v-if="pluginSettings">
          <Divider class="m-0 py-3" />

          <SectionLabel :label="$t('components.camera_options.plugin_settings')" />

          <CuiSchema
            v-if="pluginSettings.schema?.length"
            ref="schemaRef"
            :key="selectedPlugin"
            :schema-form="{ schema: pluginSettings.schema, config: pluginSettings.config }"
            :loading="configPatchLoading"
            @on-form-submit="(configData: PluginConfig) => onFormSubmit(selectedPlugin, configData)"
            @on-submit="(state) => onSubmit(state, selectedPlugin)"
            @on-action="(state) => onAction(state, selectedPlugin)"
          />
          <span v-else class="text-sm text-muted text-center min-h-[30px]">{{ $t('components.camera_options.no_plugin_settings') }}</span>
        </template>
      </template>
    </div>

    <div v-else-if="selectedExtension === 'hub'" class="flex flex-col gap-2">
      <template v-if="!hubExtensions.length">
        <SectionLabel :label="$t('components.camera_options.chip_plugins')" :loading="contentLoading" />
        <span v-if="!contentLoading" class="text-sm text-muted text-center min-h-[30px]">{{ $t('components.camera_options.no_plugins_enabled') }}</span>
      </template>

      <template v-else>
        <SectionLabel :label="$t('components.camera_options.chip_plugins')" :loading="extensionConfigLoading" />

        <CuiChipGroup v-model="selectedHubPlugin" :disabled="isExtensionsLoading" mandatory class="min-h-[30px]">
          <CuiChip
            v-for="extension in hubExtensions"
            :key="extension.pluginName"
            v-tooltip.top="pluginChipTooltip(extension.pluginName)"
            size="small"
            :disabled="isPluginChipDisabled(extension.pluginName, selectedHubPlugin)"
            :value="extension.pluginName"
          >
            {{ extension.displayName }}
          </CuiChip>
        </CuiChipGroup>

        <template v-if="pluginSettings">
          <Divider class="m-0 py-3" />

          <SectionLabel :label="$t('components.camera_options.plugin_settings')" />

          <CuiSchema
            v-if="pluginSettings.schema?.length"
            ref="schemaRef"
            :key="selectedPlugin"
            :schema-form="{ schema: pluginSettings.schema, config: pluginSettings.config }"
            :loading="configPatchLoading"
            @on-form-submit="(configData: PluginConfig) => onFormSubmit(selectedPlugin, configData)"
            @on-submit="(state) => onSubmit(state, selectedPlugin)"
            @on-action="(state) => onAction(state, selectedPlugin)"
          />
          <span v-else class="text-sm text-muted text-center min-h-[30px]">{{ $t('components.camera_options.no_plugin_settings') }}</span>
        </template>
      </template>
    </div>

    <div v-else-if="sensorCategory" class="flex flex-col gap-2">
      <SectionLabel :label="$t('components.camera_options.sensor_types')" :loading="contentLoading" />

      <span v-if="!availableTypes.length && !contentLoading" class="text-sm text-muted text-center min-h-[30px]">{{
        $t('components.camera_options.no_plugins_enabled')
      }}</span>

      <template v-else-if="availableTypes.length">
        <CuiChipGroup v-model="selectedType" mandatory class="min-h-[30px]">
          <CuiChip v-for="type in availableTypes" :key="type" size="small" :value="type">
            {{ $t(`components.camera_options.sensor_type_${type}`) }}
          </CuiChip>
        </CuiChipGroup>

        <template v-if="originsForType.length">
          <Divider class="m-0 py-3" />

          <SectionLabel :label="$t('components.camera_options.chip_plugins')" :loading="originConfigLoading" />

          <CuiChipGroup v-model="selectedOrigin" :disabled="isExtensionsLoading" mandatory class="min-h-[30px]">
            <CuiChip
              v-for="origin in originsForType"
              :key="origin.id"
              v-tooltip.top="origin.pluginName ? pluginChipTooltip(origin.pluginName) : ''"
              size="small"
              :disabled="!!origin.pluginName && isPluginChipDisabled(origin.pluginName, selectedOriginPluginName)"
              :value="origin.id"
            >
              {{ origin.label }}
            </CuiChip>
          </CuiChipGroup>

          <template v-if="originSettings">
            <Divider class="m-0 py-3" />

            <SectionLabel :label="$t('components.camera_options.plugin_settings')" />

            <CuiSchema
              v-if="originSettings.schema?.length"
              :key="`origin-${selectedOrigin}`"
              :schema-form="{ schema: originSettings.schema, config: originSettings.config }"
              :loading="configPatchLoading"
              @on-form-submit="(configData: PluginConfig) => onOriginFormSubmit(configData)"
              @on-submit="(state) => onOriginSubmit(state)"
              @on-action="(state) => onOriginAction(state)"
            />
            <span v-else class="text-sm text-muted text-center min-h-[30px]">{{ $t('components.camera_options.no_plugin_settings') }}</span>
          </template>

          <Divider class="m-0 py-3" />

          <SectionLabel :label="$t('components.camera_options.sensors')" :loading="sensorConfigLoading" />

          <CuiChipGroup v-if="sensorsForOrigin.length" :model-value="selectedSensorId" class="min-h-[30px]" @update:model-value="onSensorChip">
            <CuiChip
              v-for="sensor in sensorsForOrigin"
              :key="sensor.id"
              v-tooltip.top="sensorChipTooltip(sensor)"
              size="small"
              :checked="isInUse(sensor)"
              :disabled="!sensor.connected.value && !isInUse(sensor) && sensor.id !== selectedSensorId"
              :value="sensor.id"
            >
              {{ sensor.displayName.value }}
            </CuiChip>
          </CuiChipGroup>

          <template v-else-if="!contentLoading && !allSensorsLoading && !assignableSensors.length">
            <template v-if="originDiscoversSensors">
              <span class="text-sm text-muted text-center">{{ $t('components.camera_options.adopt_sensor_first') }}</span>
              <Button severity="secondary" size="small" class="self-center" :label="$t('components.camera_options.open_sensors')" @click="$router.push('/sensors')" />
            </template>
            <span v-else class="text-sm text-muted text-center min-h-[30px]">{{ $t('components.camera_options.no_sensors') }}</span>
          </template>

          <template v-if="assignableSensors.length">
            <Button
              severity="secondary"
              outlined
              size="small"
              class="self-start"
              aria-haspopup="menu"
              :label="$t('components.camera_options.assign_sensor')"
              :loading="assignSensorPending"
              @click="assignMenuRef?.toggleMenu($event)"
            />
            <CuiMenu ref="assignMenuRef" :items="assignMenuItems" max-height="60vh" />
          </template>

          <template v-if="selectedSensor">
            <Divider class="m-0 py-3" />

            <SectionLabel :label="$t('components.camera_options.sensor_settings')" />

            <template v-if="sensorSettings">
              <CuiSchema
                v-if="sensorSettings.schema?.length"
                :key="`sensor-${selectedSensorId}`"
                :schema-form="{ schema: sensorSettings.schema, config: sensorSettings.config }"
                :loading="configPatchLoading"
                @on-form-submit="(configData: PluginConfig) => onSensorFormSubmit(configData)"
                @on-submit="(state) => onSensorSubmit(state)"
                @on-action="(state) => onSensorAction(state)"
              />
              <span v-else class="text-sm text-muted text-center min-h-[30px]">{{ $t('components.camera_options.no_sensor_settings') }}</span>
            </template>
            <span v-else-if="!selectedSensorPluginId" class="text-sm text-muted text-center min-h-[30px]">{{ $t('components.camera_options.no_sensor_settings') }}</span>
          </template>
        </template>

        <template v-if="showObjectAssist">
          <Divider class="m-0 py-3" />

          <SectionLabel :label="$t('components.camera_options.object_assist')" :loading="objectAssistSensorConfigLoading" />

          <CuiChipGroup v-model="selectedObjectAssistPlugin" :disabled="isExtensionsLoading" class="min-h-[30px]">
            <CuiChip
              v-for="extension in objectAssistPlugins"
              :key="extension.pluginName"
              v-tooltip.top="pluginChipTooltip(extension.pluginName)"
              size="small"
              filter
              :disabled="isPluginChipDisabled(extension.pluginName, selectedObjectAssistPlugin)"
              :value="extension.pluginName"
            >
              {{ extension.displayName }}
            </CuiChip>
          </CuiChipGroup>

          <template v-if="objectAssistSettings">
            <Divider class="m-0 py-3" />

            <SectionLabel :label="$t('components.camera_options.sensor_settings')" />

            <CuiSchema
              v-if="objectAssistSettings.schema?.length"
              :key="`object-assist-${objectAssistSensorId}`"
              :schema-form="{ schema: objectAssistSettings.schema, config: objectAssistSettings.config }"
              :loading="configPatchLoading"
              @on-form-submit="(configData: PluginConfig) => onObjectAssistFormSubmit(configData)"
              @on-submit="(state) => onObjectAssistSubmit(state)"
              @on-action="(state) => onObjectAssistAction(state)"
            />
            <span v-else class="text-sm text-muted text-center min-h-[30px]">{{ $t('components.camera_options.no_sensor_settings') }}</span>
          </template>
        </template>
      </template>
    </div>

    <div v-else-if="selectedExtension === 'more'" class="flex flex-col gap-2">
      <SectionLabel :label="$t('components.camera_options.manage_plugins')" :loading="extensionsListLoading" />

      <span v-if="!filteredExtensions.length && !extensionsListLoading" class="text-sm text-muted text-center min-h-[30px]">{{
        $t('components.camera_options.no_plugins_found')
      }}</span>

      <div v-else class="w-full h-full">
        <div
          v-for="filteredCameraExtension in filteredExtensions"
          :key="filteredCameraExtension.pluginName"
          v-tooltip.top="{ value: isPluginEnabled(filteredCameraExtension.pluginName) === undefined ? $t('components.form.tooltip.disabled') : '' }"
          class="cui-list-item"
        >
          <CuiListItem
            :disabled="isExtensionsLoading || !isPluginEnabled(filteredCameraExtension.pluginName)"
            class="h-14"
            @click="$router.push(`/plugins/${filteredCameraExtension.pluginName}`)"
          >
            <span>{{ filteredCameraExtension.displayName }}</span>

            <template #append>
              <ToggleSwitch
                :model-value="cameraExtensions?.some((plugin: PluginExtension) => plugin.pluginName === filteredCameraExtension.pluginName)"
                :disabled="isExtensionsLoading || !isPluginEnabled(filteredCameraExtension.pluginName)"
                @update:model-value="toggleExtension(filteredCameraExtension)"
              />
            </template>
          </CuiListItem>
        </div>
      </div>

      <div class="cui-list-item">
        <CuiListItem class="h-14" @click="$router.push(`/plugins`)">
          <span>{{ $t('components.camera_options.more_plugins') }}</span>
          <template #append>
            <Button text rounded severity="secondary" class="cui-icon-md">
              <template #icon>
                <i-majesticons:open width="100%" height="100%" />
              </template>
            </Button>
          </template>
        </CuiListItem>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useCameraStorage, useSensors, useSensorStorage } from '@camera.ui/browser';
import { canCreateCameras, isHub, PluginInterface, SensorType } from '@camera.ui/sdk';
import {
  chosenSensorId,
  getAccessorySensorTypes,
  getCoreSensorTypes,
  getDetectionSensorTypes,
  isSensorInUse,
  isSingleProviderType,
  PLUGIN_STATUS,
  sensorSlot,
  VIRTUAL_SENSOR_OWNER_ID,
} from '@shared/types';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { PluginsQuery } from '@/api/routes/plugins.js';
import { SensorsQuery } from '@/api/routes/sensors.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { canJoinCamera } from '@/common/cameraPlugins.js';
import CuiSchema from '@/components/CuiSchema/CuiSchema.vue';

import type { PluginSchemaProps } from '@/components/CuiDialog/templates/PluginSchema/types.js';
import type { ReactiveSensor } from '@camera.ui/browser';
import type { AssignedPlugin, PluginConfig } from '@camera.ui/sdk';
import type { PluginExtension, TransformedSensor } from '@shared/types';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { CameraOptionsTabEmits, CameraOptionsTabProps } from '../../types.js';

const PluginSchemaDialog = asyncComponent(() => import('@/components/CuiDialog/templates/PluginSchema/PluginSchema.vue'));

type ExtensionTypes = 'hub' | 'detection' | 'core' | 'accessories' | 'cameraController' | 'more';
type SensorCategory = 'detection' | 'core' | 'accessories';

interface SensorOrigin {
  id: string;
  label: string;
  pluginName?: string;
}

const camerasQuery = new CamerasQuery();
const pluginsQuery = new PluginsQuery();
const sensorsQuery = new SensorsQuery();

const props = defineProps<CameraOptionsTabProps>();

defineEmits<CameraOptionsTabEmits>();

const toast = useCuiToast();
const dialog = useCuiDialog();
const { showSubmitResponse } = useSubmitResponse();
const { t } = useI18n();
const { statusWithPlacement } = usePlacementLabel();
const { camera, cameraDevice, loading } = toRefs(props);

const { data: plugins, isBusy: pluginsLoading } = pluginsQuery.getPluginsQuery({ page: 1, pageSize: -1 });
const { data: cameraExtensions, isBusy: cameraExtensionsLoading, suspense: cameraExtensionsSuspense } = camerasQuery.getCameraExtensionsQuery(camera.value.name);
const { data: cameraSensors, isBusy: cameraSensorsLoading } = sensorsQuery.getCameraSensorsQuery(camera.value._id);
const { data: everySensor, isLoading: allSensorsLoading } = sensorsQuery.getSensorsQuery();
const { mutateAsync: assignSensor, isPending: assignSensorPending } = sensorsQuery.assignSensorQuery();
const { data: extensionsList, isBusy: extensionsListLoading } = pluginsQuery.getPluginsExtensionsQuery({ page: 1, pageSize: -1 });
const { mutateAsync: enableExtension, isPending: enableExtensionPending } = camerasQuery.enableCameraExtensionQuery();
const { mutateAsync: disableExtension, isPending: disableExtensionPending } = camerasQuery.disableCameraExtensionQuery();
const { mutateAsync: activateExtension, isPending: activateExtensionPending } = camerasQuery.activateCameraExtensionQuery();
const { mutateAsync: deactivateExtension, isPending: deactivateExtensionPending } = camerasQuery.deactivateCameraExtensionQuery();
const { mutateAsync: setSensorUse, isPending: sensorUsePending } = camerasQuery.setCameraSensorUseQuery();

const { sensors: allSensors, isLoading: sensorsLoading } = useSensors(cameraDevice);
const pluginStatuses = usePluginStatuses(() => [
  ...(cameraExtensions.value ?? []).map((p) => p.pluginName),
  ...(camera.value.pluginInfo ? [camera.value.pluginInfo.name] : []),
]);

const EXTENSION_TYPES: ExtensionTypes[] = ['cameraController', 'hub', 'detection', 'core', 'accessories', 'more'];

const SENSOR_TYPES: Record<SensorCategory, SensorType[]> = {
  detection: getDetectionSensorTypes().filter((type: SensorType) => type !== SensorType.ObjectAssist),
  core: getCoreSensorTypes(),
  accessories: getAccessorySensorTypes(),
};

const schemaRef = useTemplateRef<InstanceType<typeof CuiSchema>>('schemaRef');
const assignMenuRef = useTemplateRef('assignMenuRef');
const selectedExtension = ref<ExtensionTypes>();
const selectedPlugin = ref('');
const selectedHubPlugin = ref<string>();
const selectedType = ref<SensorType>();
const selectedOrigin = ref<string>();
const selectedSensorId = ref<string>();
const selectedObjectAssistPlugin = ref<string>();
const originConfigFor = ref<string>();
const sensorConfigFor = ref<string>();

const sensorCategory = computed<SensorCategory | undefined>(() => {
  const extension = selectedExtension.value;
  return extension === 'detection' || extension === 'core' || extension === 'accessories' ? extension : undefined;
});

const availableTypes = computed<SensorType[]>(() => {
  const category = sensorCategory.value;
  if (!category) return [];
  return SENSOR_TYPES[category]
    .filter(typeOffered)
    .sort((a, b) => t(`components.camera_options.sensor_type_${a}`).localeCompare(t(`components.camera_options.sensor_type_${b}`)));
});

const installedSensors = computed(() =>
  allSensors.value.filter((sensor) => sensor.pluginId === VIRTUAL_SENSOR_OWNER_ID || !plugins.value || plugins.value.result.some((p) => p.id === sensor.pluginId)),
);

const unassignedSensors = computed<TransformedSensor[]>(() =>
  (everySensor.value ?? []).filter((sensor) => !sensor.assignmentLocked && !sensor.assignedCameraIds.includes(camera.value._id)),
);

const sensorsForType = computed<ReactiveSensor[]>(() => installedSensors.value.filter((sensor) => sensor.type === selectedType.value));

const originsForType = computed<SensorOrigin[]>(() => {
  const type = selectedType.value;
  if (!type) return [];
  const ids = new Set(sensorsForType.value.map((sensor) => sensor.pluginId));
  for (const extension of cameraExtensions.value ?? []) {
    const id = pluginIdOf(extension.pluginName);
    if (id && extension.contract.provides.includes(type) && pluginProvidesTypeHere(extension, type)) ids.add(id);
  }
  if (virtualSensorLeft(type)) ids.add(VIRTUAL_SENSOR_OWNER_ID);
  return [...ids].map(originOf).sort(compareOrigins);
});

const selectedOriginPluginName = computed(() => originsForType.value.find((origin) => origin.id === selectedOrigin.value)?.pluginName);

const sensorsForOrigin = computed<ReactiveSensor[]>(() =>
  sensorsForType.value.filter((sensor) => sensor.pluginId === selectedOrigin.value).sort((a, b) => a.displayName.value.localeCompare(b.displayName.value)),
);

const selectedSensor = computed(() => sensorsForOrigin.value.find((sensor) => sensor.id === selectedSensorId.value));

const assignableSensors = computed<TransformedSensor[]>(() =>
  unassignedSensors.value
    .filter((sensor) => sensor.type === selectedType.value && sensor.pluginId === selectedOrigin.value)
    .sort((a, b) => a.displayName.localeCompare(b.displayName)),
);

const assignMenuItems = computed<MenuItem[]>(() =>
  assignableSensors.value.map((sensor) => ({
    key: sensor.id,
    label: sensor.displayName,
    description: sensor.room === 'Default' ? t('components.form.label.room_default') : sensor.room,
    onClick: () => assignToCamera(sensor),
  })),
);

const originDiscoversSensors = computed(() =>
  cameraExtensions.value?.some((p) => p.pluginName === selectedOriginPluginName.value && p.contract.interfaces.includes(PluginInterface.SensorDiscovery)),
);

const originSettingsPlugin = computed(() => {
  const name = selectedOriginPluginName.value;
  if (!name || name === camera.value.pluginInfo?.name) return '';
  return (cameraExtensions.value ?? []).some((p) => p.pluginName === name) ? name : '';
});

const originStorage = useCameraStorage(cameraDevice, originSettingsPlugin);
const originConfigLoading = originStorage.isLoading;

const originSettings = computed(() => (originSettingsPlugin.value && originConfigFor.value === originSettingsPlugin.value ? originStorage.config.value : undefined));

const selectedSensorPluginId = computed(() => (selectedSensor.value && selectedSensor.value.pluginId !== VIRTUAL_SENSOR_OWNER_ID ? selectedSensor.value.pluginId : ''));

const sensorStorage = useSensorStorage(selectedSensorId, selectedSensorPluginId);
const sensorConfigLoading = sensorStorage.isLoading;

const sensorSettings = computed(() => (selectedSensorPluginId.value && sensorConfigFor.value === selectedSensorId.value ? sensorStorage.config.value : undefined));

const extensionStorage = useCameraStorage(cameraDevice, selectedPlugin);
const extensionConfig = extensionStorage.config;
const extensionConfigLoading = extensionStorage.isLoading;

const pluginSettings = computed(() => (selectedPlugin.value ? extensionConfig.value : undefined));

const categoriesLoading = computed(() => pluginsLoading.value || extensionsListLoading.value || cameraExtensionsLoading.value || cameraSensorsLoading.value);

const contentLoading = computed(() => categoriesLoading.value || isExtensionsLoading.value || sensorsLoading.value);

const isExtensionsLoading = computed(
  () =>
    cameraExtensionsLoading.value ||
    extensionsListLoading.value ||
    enableExtensionPending.value ||
    disableExtensionPending.value ||
    activateExtensionPending.value ||
    deactivateExtensionPending.value,
);

const configPatchLoading = computed(
  () => isExtensionsLoading.value || loading.value || extensionStorage.isLoading.value || originStorage.isLoading.value || sensorStorage.isLoading.value,
);

const cameraControllerExtension = computed<PluginExtension | undefined>(() => {
  const ex = extensionsList.value?.result.filter((p) => canCreateCameras(p.contract) && p.pluginName === camera.value.pluginInfo?.name) || [];
  return ex[0];
});

const hubExtensions = computed<PluginExtension[]>(() => {
  const ex = cameraExtensions.value?.filter((p) => isHub(p.contract)) || [];
  return sortExtensions(ex);
});

const cameraTabPlugins = computed<PluginExtension[]>(() => {
  if (cameraControllerExtension.value && isPluginEnabled(cameraControllerExtension.value.pluginName)) {
    return [cameraControllerExtension.value];
  }
  return [];
});

const hasCameraTab = computed(() => cameraTabPlugins.value.length > 0);

const objectSlot = computed<AssignedPlugin | undefined>(() => {
  const slot = sensorSlot(camera.value.assignments, SensorType.Object);
  return Array.isArray(slot) ? undefined : slot;
});

const objectAssistAssignmentName = computed(() => {
  const assist = camera.value.assignments.objectAssist;
  return assist && isPluginEnabled(assist.name) ? assist.name : undefined;
});

const objectSensorIsExternal = computed(() => {
  const sensorId = objectSlot.value?.sensorId;
  if (!sensorId) return false;
  const sensor = (cameraSensors.value ?? []).find((s) => s.connected && s.id === sensorId);
  return sensor?.requiresFrames === false;
});

const objectAssistPlugins = computed<PluginExtension[]>(() => {
  const objectPluginName = objectSlot.value?.name;
  const frameBased = new Set(
    (cameraSensors.value ?? [])
      .filter((s) => s.type === SensorType.Object && s.requiresFrames)
      .map((s) => pluginNameOf(s.pluginId))
      .filter((name) => name !== undefined),
  );
  const ex = cameraExtensions.value?.filter((p) => p.pluginName !== objectPluginName && frameBased.has(p.pluginName)) || [];
  return sortExtensions(ex);
});

const showObjectAssist = computed(
  () =>
    sensorCategory.value === 'detection' &&
    selectedType.value === SensorType.Object &&
    selectedSensorId.value === objectSlot.value?.sensorId &&
    objectSensorIsExternal.value &&
    objectAssistPlugins.value.length > 0,
);

const objectAssistSensor = computed<ReactiveSensor | undefined>(() => {
  const pluginName = selectedObjectAssistPlugin.value;
  if (!pluginName || pluginName === objectSlot.value?.name) return undefined;
  return allSensors.value.find((s) => s.type === SensorType.Object && pluginNameOf(s.pluginId) === pluginName);
});

const objectAssistSensorId = computed(() => objectAssistSensor.value?.id ?? '');
const objectAssistSensorPluginId = computed(() => objectAssistSensor.value?.pluginId ?? '');

const objectAssistSensorStorage = useSensorStorage(objectAssistSensorId, objectAssistSensorPluginId);
const objectAssistSensorConfig = objectAssistSensorStorage.config;
const objectAssistSensorConfigLoading = objectAssistSensorStorage.isLoading;

const objectAssistSettings = computed(() => (objectAssistSensorId.value ? objectAssistSensorConfig.value : undefined));

const filteredExtensions = computed<PluginExtension[]>(() => {
  const _plugins = plugins.value?.result || [];
  const _extensions = extensionsList.value?.result || [];
  return _extensions.filter((extension) => {
    if (camera.value.pluginInfo?.name === extension.pluginName) return false;
    return _plugins.some((p) => p.pluginName === extension.pluginName) && canJoinCamera(extension.contract);
  });
});

function typeOffered(type: SensorType): boolean {
  if (virtualSensorLeft(type) || installedSensors.value.some((sensor) => sensor.type === type)) return true;
  return (cameraExtensions.value ?? []).some((p) => p.contract.provides.includes(type) && pluginProvidesTypeHere(p, type));
}

function virtualSensorLeft(type: SensorType): boolean {
  return unassignedSensors.value.some((sensor) => sensor.virtual && sensor.type === type);
}

function pluginProvidesTypeHere(p: PluginExtension, type: SensorType): boolean {
  if (p.pluginName !== camera.value.pluginInfo?.name) return true;
  return (cameraSensors.value ?? []).some((s) => s.type === type && pluginNameOf(s.pluginId) === p.pluginName);
}

function pluginNameOf(pluginId: string): string | undefined {
  return camera.value.plugins.find((p) => p.id === pluginId)?.name ?? plugins.value?.result.find((p) => p.id === pluginId)?.pluginName;
}

function pluginIdOf(pluginName: string): string | undefined {
  return camera.value.plugins.find((p) => p.name === pluginName)?.id ?? plugins.value?.result.find((p) => p.pluginName === pluginName)?.id;
}

function originOf(id: string): SensorOrigin {
  if (id === VIRTUAL_SENSOR_OWNER_ID) return { id, label: t('views.sensors.owner_virtual') };
  const pluginName = pluginNameOf(id);
  const displayName = plugins.value?.result.find((p) => p.id === id)?.displayName;
  return { id, pluginName, label: displayName ?? pluginName ?? id };
}

function compareOrigins(a: SensorOrigin, b: SensorOrigin): number {
  const rank = (origin: SensorOrigin) => (!origin.pluginName ? 2 : isPluginEnabled(origin.pluginName) ? 0 : 1);
  return rank(a) - rank(b) || a.label.localeCompare(b.label);
}

function defaultOrigin(): string | undefined {
  const type = selectedType.value;
  if (!type) return undefined;
  const origins = originsForType.value;
  const inUse = sensorsForType.value.filter(isInUse).map((sensor) => sensor.pluginId);
  return (origins.find((origin) => inUse.includes(origin.id)) ?? origins[0])?.id;
}

function isInUse(sensor: ReactiveSensor): boolean {
  return isSensorInUse(camera.value.assignments, sensor.type, sensor.id);
}

function isPluginEnabled(extension?: AssignedPlugin | string): string | undefined {
  const name = typeof extension === 'string' ? extension : extension?.name;
  if (name && plugins.value && plugins.value.result.some((plugin) => plugin.pluginName === name && !plugin.disabled)) {
    return name;
  }
}

function isPluginOffline(pluginName: string): boolean {
  const status = pluginStatuses.status(pluginName);
  return status !== undefined && status !== PLUGIN_STATUS.UNKNOWN && status !== PLUGIN_STATUS.DISABLED && status !== PLUGIN_STATUS.STARTED;
}

function isPluginChipDisabled(pluginName: string, selected: string | string[] | undefined): boolean {
  if (!isPluginEnabled(pluginName) || loading.value) return true;
  const isSelected = Array.isArray(selected) ? selected.includes(pluginName) : selected === pluginName;
  return isPluginOffline(pluginName) && !isSelected;
}

function pluginChipTooltip(pluginName: string): string {
  if (!isPluginEnabled(pluginName)) return t('components.plugin_card.status_disabled');
  const status = pluginStatuses.status(pluginName);
  if (!status || !isPluginOffline(pluginName)) return '';
  return statusWithPlacement(t(`components.plugin_card.status_${status}`), pluginStatuses.placement(pluginName));
}

function sensorChipTooltip(sensor: ReactiveSensor): string {
  if (sensor.id === selectedSensorId.value) {
    if (isInUse(sensor)) return t('components.camera_options.sensor_select_to_release');
    const current = isSingleProviderType(sensor.type) ? chosenSensorId(camera.value.assignments, sensor.type) : undefined;
    const currentName = current ? allSensors.value.find((s) => s.id === current)?.displayName.value : undefined;
    return currentName ? t('components.camera_options.sensor_select_to_replace', { name: currentName }) : t('components.camera_options.sensor_select_to_use');
  }
  if (sensor.connected.value) return '';
  const pluginName = pluginNameOf(sensor.pluginId);
  return (pluginName && isPluginOffline(pluginName) ? pluginChipTooltip(pluginName) : '') || t('components.camera_options.sensor_offline');
}

function defaultSensorId(sensors: ReactiveSensor[]): string | undefined {
  return (sensors.find(isInUse) ?? sensors.find((s) => s.connected.value) ?? sensors[0])?.id;
}

function sortExtensions(extensions: PluginExtension[]): PluginExtension[] {
  return extensions.sort((a, b) => {
    if (!isPluginEnabled(a.pluginName) && isPluginEnabled(b.pluginName)) {
      return 1;
    } else if (isPluginEnabled(a.pluginName) && !isPluginEnabled(b.pluginName)) {
      return -1;
    } else {
      return a.displayName.localeCompare(b.displayName);
    }
  });
}

async function updateSelectedPlugin(): Promise<void> {
  switch (selectedExtension.value) {
    case 'cameraController':
      selectedPlugin.value = isPluginEnabled(cameraControllerExtension.value?.pluginName) || '';
      break;
    case 'hub':
      selectedPlugin.value = isPluginEnabled(selectedHubPlugin.value) || isPluginEnabled(hubExtensions.value[0]?.pluginName) || '';
      selectedHubPlugin.value = selectedPlugin.value || undefined;
      break;
    default:
      selectedPlugin.value = '';
      break;
  }

  if (selectedPlugin.value) {
    await extensionStorage.getConfig();
  }
}

function initCategorySelection(): void {
  if (selectedExtension.value === 'cameraController' && cameraTabPlugins.value.length && !selectedPlugin.value) {
    selectedPlugin.value = cameraTabPlugins.value[0].pluginName;
  } else if (selectedExtension.value === 'hub' && hubExtensions.value.length) {
    selectedHubPlugin.value = hubExtensions.value.find((e) => isPluginEnabled(e.pluginName))?.pluginName;
  }
}

async function toggleExtension(extension: PluginExtension): Promise<void> {
  if (cameraExtensions.value) {
    const isActive = cameraExtensions.value.some((p) => p.pluginName === extension.pluginName);

    if (isActive) {
      await deactivateExtension({ cameraname: camera.value.name, pluginname: extension.pluginName });
      schemaRef.value?.reset();
    } else {
      await activateExtension({ cameraname: camera.value.name, pluginname: extension.pluginName });
    }
  }
}

async function onSensorChip(value: string | number | object | undefined): Promise<void> {
  if (typeof value === 'string') {
    selectedSensorId.value = value;
    return;
  }
  // the group reports a click on the selected chip as undefined, that click checks or unchecks it
  const sensor = selectedSensor.value;
  if (!sensor || loading.value || sensorUsePending.value) return;
  try {
    await setSensorUse({ cameraname: camera.value.name, sensorId: sensor.id, inUse: !isInUse(sensor) });
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

async function assignToCamera(sensor: TransformedSensor): Promise<void> {
  if (assignSensorPending.value) return;
  try {
    await assignSensor({ sensor, cameraId: camera.value._id, cameraname: camera.value.name });
    selectedSensorId.value = sensor.id;
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

async function onAction(state: { key: string }, _pluginName: string): Promise<void> {
  try {
    await extensionStorage.setValue(state.key, undefined);
    toast.add({ severity: 'success', detail: t('components.toast.config_updated'), life: 3000 });
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

async function onSubmit(state: { key: string; payload: any }, pluginName: string): Promise<void> {
  try {
    const response = await extensionStorage.submitValue(state.key, state.payload);
    showSubmitResponse(response);
    if (response?.schema && response.schema.length) {
      dialog.openComponentDialog<PluginSchemaProps>(PluginSchemaDialog, {
        data: {
          title: t('components.dialog.title.config'),
          hideConfirmButton: true,
          contentProps: {
            schemaConfig: { schema: response.schema, config: state.payload },
            pluginName,
            cameraId: camera.value._id,
            buttonKey: state.key,
          },
        },
      });
    }
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

async function onFormSubmit(_pluginname: string, configData: Record<string, any>): Promise<void> {
  try {
    await extensionStorage.setConfig(configData);
    toast.add({ severity: 'success', detail: t('components.toast.config_updated'), life: 3000 });
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

async function onSensorAction(state: { key: string }): Promise<void> {
  if (!selectedSensorPluginId.value || !selectedSensorId.value) return;
  try {
    await sensorStorage.setValue(state.key, undefined);
    toast.add({ severity: 'success', detail: t('components.toast.config_updated'), life: 3000 });
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

async function onSensorSubmit(state: { key: string; payload: any }): Promise<void> {
  if (!selectedSensorPluginId.value || !selectedSensorId.value) return;
  try {
    const response = await sensorStorage.submitValue(state.key, state.payload);
    showSubmitResponse(response);
    if (response?.schema && response.schema.length) {
      dialog.openComponentDialog<PluginSchemaProps>(PluginSchemaDialog, {
        data: {
          title: t('components.dialog.title.config'),
          hideConfirmButton: true,
          contentProps: {
            schemaConfig: { schema: response.schema, config: state.payload },
            pluginName: pluginNameOf(selectedSensorPluginId.value) ?? '',
            cameraId: camera.value._id,
            buttonKey: state.key,
            sensorId: selectedSensorId.value,
            pluginId: selectedSensorPluginId.value,
          },
        },
      });
    }
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

async function onSensorFormSubmit(configData: Record<string, any>): Promise<void> {
  if (!selectedSensorPluginId.value || !selectedSensorId.value) return;
  try {
    await sensorStorage.setConfig(configData);
    toast.add({ severity: 'success', detail: t('components.toast.config_updated'), life: 3000 });
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

async function onOriginAction(state: { key: string }): Promise<void> {
  if (!originSettingsPlugin.value) return;
  await originStorage.setValue(state.key, undefined);
}

async function onOriginSubmit(state: { key: string; payload: any }): Promise<void> {
  if (!originSettingsPlugin.value) return;
  try {
    const response = await originStorage.submitValue(state.key, state.payload);
    showSubmitResponse(response);
    if (response?.schema && response.schema.length) {
      dialog.openComponentDialog<PluginSchemaProps>(PluginSchemaDialog, {
        data: {
          title: t('components.dialog.title.config'),
          hideConfirmButton: true,
          contentProps: {
            schemaConfig: { schema: response.schema, config: state.payload },
            pluginName: originSettingsPlugin.value,
            cameraId: camera.value._id,
            buttonKey: state.key,
          },
        },
      });
    }
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

async function onOriginFormSubmit(configData: Record<string, any>): Promise<void> {
  if (!originSettingsPlugin.value) return;
  await originStorage.setConfig(configData);
}

async function onObjectAssistAction(state: { key: string }): Promise<void> {
  if (!objectAssistSensorId.value) return;
  try {
    await objectAssistSensorStorage.setValue(state.key, undefined);
    toast.add({ severity: 'success', detail: t('components.toast.config_updated'), life: 3000 });
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

async function onObjectAssistSubmit(state: { key: string; payload: any }): Promise<void> {
  if (!objectAssistSensorId.value) return;
  try {
    const response = await objectAssistSensorStorage.submitValue(state.key, state.payload);
    showSubmitResponse(response);
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

async function onObjectAssistFormSubmit(configData: Record<string, any>): Promise<void> {
  if (!objectAssistSensorId.value) return;
  try {
    await objectAssistSensorStorage.setConfig(configData);
    toast.add({ severity: 'success', detail: t('components.toast.config_updated'), life: 3000 });
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

watch(
  selectedExtension,
  () => {
    nextTick(() => {
      initCategorySelection();
      updateSelectedPlugin();
    });
  },
  { immediate: true },
);

watch(
  [hubExtensions, plugins],
  async ([extensions, pluginsData]) => {
    if (selectedExtension.value === 'hub' && extensions.length && pluginsData?.result && !selectedHubPlugin.value) {
      const firstEnabled = extensions.find((e) => isPluginEnabled(e.pluginName));
      if (firstEnabled) {
        selectedHubPlugin.value = firstEnabled.pluginName;
        selectedPlugin.value = firstEnabled.pluginName;
        await extensionStorage.getConfig();
      }
    }
  },
  { immediate: true },
);

watch(
  [cameraTabPlugins, () => selectedExtension.value],
  async ([plugins, extension]) => {
    if (extension === 'cameraController' && plugins.length && !selectedPlugin.value) {
      selectedPlugin.value = plugins[0].pluginName;
      await extensionStorage.getConfig();
    }
  },
  { immediate: true },
);

watch(
  () => selectedPlugin.value,
  async (newValue, oldValue) => {
    if (selectedExtension.value === 'cameraController' && newValue && newValue !== oldValue) {
      await extensionStorage.getConfig();
    }
  },
);

watch(selectedHubPlugin, async (newValue, oldValue) => {
  if (newValue && newValue !== oldValue && isPluginEnabled(newValue)) {
    selectedPlugin.value = newValue;
    await extensionStorage.getConfig();
  }
});

watch(
  availableTypes,
  (types) => {
    if (selectedType.value && types.includes(selectedType.value)) return;
    selectedType.value = types[0];
  },
  { immediate: true, flush: 'sync' },
);

watch(
  selectedType,
  () => {
    selectedOrigin.value = defaultOrigin();
  },
  { flush: 'sync' },
);

watch(
  originsForType,
  (origins) => {
    if (selectedOrigin.value && origins.some((origin) => origin.id === selectedOrigin.value)) return;
    selectedOrigin.value = defaultOrigin();
  },
  { immediate: true, flush: 'sync' },
);

watch(
  selectedOrigin,
  () => {
    selectedSensorId.value = defaultSensorId(sensorsForOrigin.value);
  },
  { flush: 'sync' },
);

watch(
  sensorsForOrigin,
  (sensors) => {
    if (selectedSensorId.value && sensors.some((s) => s.id === selectedSensorId.value)) return;
    selectedSensorId.value = defaultSensorId(sensors);
  },
  { immediate: true, flush: 'sync' },
);

watch(
  originSettingsPlugin,
  async (pluginName) => {
    originConfigFor.value = undefined;
    if (!pluginName) return;
    await originStorage.getConfig();
    if (originSettingsPlugin.value === pluginName) originConfigFor.value = pluginName;
  },
  { immediate: true },
);

watch(
  [selectedSensorId, selectedSensorPluginId],
  async ([sensorId, pluginId]) => {
    sensorConfigFor.value = undefined;
    if (!sensorId || !pluginId) return;
    await sensorStorage.getConfig();
    if (selectedSensorId.value === sensorId) sensorConfigFor.value = sensorId;
  },
  { immediate: true },
);

watch(objectAssistAssignmentName, (name) => (selectedObjectAssistPlugin.value = name), { immediate: true });

watch(selectedObjectAssistPlugin, async (newValue, oldValue) => {
  if (newValue === oldValue || newValue === objectAssistAssignmentName.value) return;

  if (!newValue && oldValue) {
    await disableExtension({ cameraname: camera.value.name, pluginname: oldValue, type: SensorType.ObjectAssist });
  } else if (newValue) {
    await enableExtension({ cameraname: camera.value.name, pluginname: newValue, type: SensorType.ObjectAssist });
  }
});

watch(
  [hasCameraTab, categoriesLoading],
  ([hasCamera, loading]) => {
    if (hasCamera) {
      selectedExtension.value ??= 'cameraController';
    } else if (!loading && (!selectedExtension.value || selectedExtension.value === 'cameraController')) {
      selectedExtension.value = 'hub';
    }
  },
  { immediate: true, flush: 'sync' },
);

onBeforeMount(async () => {
  await cameraExtensionsSuspense();
  initCategorySelection();
  updateSelectedPlugin();
});
</script>

<style scoped></style>
