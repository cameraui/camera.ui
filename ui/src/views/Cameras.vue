<template>
  <div ref="pageRef" class="flex flex-col cui-selectable" :class="{ 'cui-selecting': selectionMode }">
    <h1 v-if="!smBreakpoint" class="page-title">
      {{ $t(`views.${String($route.name).toLowerCase()}.title`) }}
    </h1>

    <div v-if="!isAdmin" class="flex min-h-0 flex-col">
      <Card class="cui-card">
        <template #content>
          <CuiCameraTable />
        </template>
      </Card>
    </div>

    <template v-else>
      <div v-if="isLoading" class="flex flex-1 min-h-0 flex-col items-center justify-center w-full gap-4">
        <ProgressSpinner stroke-width="5" class="w-[30px] h-[30px]" />
      </div>

      <CuiEmptyState
        v-if="!isLoading && !hasDevices"
        :title="isScanning ? $t('views.devices.scanning') : $t('views.devices.no_devices')"
        :hint="isScanning ? $t('views.devices.scanning_hint') : $t('views.devices.no_devices_hint')"
      >
        <template #icon>
          <i-bxs:cctv />
        </template>
        <Button class="cui-button-medium" severity="secondary" :label="$t('views.devices.rescan')" :loading="isScanning" @click="handleRescan" />
      </CuiEmptyState>

      <div v-if="!isLoading && hasDevices" class="flex min-h-0 flex-col">
        <span class="card-title">{{ $t('views.devices.status_adopted_cameras') }}</span>
        <Card class="cui-card">
          <template #content>
            <CuiDataTable
              v-if="addedDevices.length"
              :value="addedDevices"
              striped-rows
              :pt="tablePtOptions"
              class="w-full"
              @row-click="(e: DataTableRowClickEvent) => onRowClick(e.data, e.originalEvent)"
            >
              <Column header="" header-class="p-2 pl-4 w-12 max-w-12 cui-select-only" class="p-2 pl-4 w-12 max-w-12 cui-select-only">
                <template #body="{ data }">
                  <CuiSelectMark :selected="selectedIds.has(deviceKey(data))" />
                </template>
              </Column>
              <Column header="" header-class="p-2 pl-4 w-5 max-w-5" class="p-2 pl-4 w-5 max-w-5">
                <template #body="{ data }">
                  <div class="flex items-center justify-center">
                    <Badge v-tooltip="{ value: getStatusTooltip(data.status) }" :style="{ background: getStatusColor(data.status) }" />
                  </div>
                </template>
              </Column>
              <Column field="name" sortable :header="$t('views.devices.name')" header-class="p-2" class="p-2 w-full min-w-[200px] max-w-0">
                <template #body="{ data }">
                  <div class="font-bold text-color truncate" :data-device-key="deviceKey(data)">{{ data.name }}</div>
                  <div class="text-xs text-muted truncate">{{ data.manufacturer || $t('views.devices.unknown') }} · {{ data.model || $t('views.devices.unknown') }}</div>
                  <div v-if="data.errorMessage" class="text-xs text-red-500 truncate">{{ data.errorMessage }}</div>
                </template>
              </Column>
              <Column field="room" sortable :header="$t('components.form.label.room')" header-class="p-2 whitespace-nowrap" class="p-2 whitespace-nowrap">
                <template #body="{ data }">
                  <Chip v-if="data.room" :label="data.room === 'Default' ? $t('components.form.label.room_default') : data.room" class="text-xs whitespace-nowrap" />
                </template>
              </Column>
              <Column field="provider" sortable :header="$t('views.devices.provider')" header-class="p-2 pr-4 whitespace-nowrap" class="p-2 pr-4 whitespace-nowrap">
                <template #body="{ data }">
                  <CuiLinkChip :label="data.provider" :to="pluginPath(data.provider)" />
                </template>
              </Column>
              <Column header="" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                <template #body>
                  <div class="cui-entry-tools cui-browse-only">
                    <CuiEntryMore @click="entryMenu.openFrom" />
                  </div>
                </template>
              </Column>
            </CuiDataTable>
            <div v-else class="flex flex-col items-center justify-center py-6 gap-2">
              <i-bxs:cctv width="32px" height="32px" class="text-muted" />
              <span class="text-muted text-sm">{{ $t('views.devices.no_adopted') }}</span>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="!isLoading && hasDevices" class="flex min-h-0 flex-col mt-6">
        <span class="card-title">{{ $t('views.devices.status_discovered') }}</span>
        <Card class="cui-card">
          <template #content>
            <template v-if="discoveredDevices.length">
              <div class="flex flex-col gap-6">
                <CuiDataTable
                  :value="discoveredDevices"
                  striped-rows
                  :pt="tablePtOptions"
                  class="w-full"
                  @row-click="(e: DataTableRowClickEvent) => onRowClick(e.data, e.originalEvent)"
                >
                  <Column header="" header-class="p-2 pl-4 w-12 max-w-12 cui-select-only" class="p-2 pl-4 w-12 max-w-12 cui-select-only">
                    <template #body="{ data }">
                      <CuiSelectMark :selected="selectedIds.has(deviceKey(data))" />
                    </template>
                  </Column>
                  <Column header="" header-class="p-2 pl-4 w-5 max-w-5" class="p-2 pl-4 w-5 max-w-5">
                    <template #body="{ data }">
                      <div class="flex items-center justify-center">
                        <Badge v-tooltip="{ value: getStatusTooltip(data.status) }" :style="{ background: getStatusColor(data.status) }" />
                      </div>
                    </template>
                  </Column>
                  <Column field="name" sortable :header="$t('views.devices.name')" header-class="p-2" class="p-2 w-full min-w-[200px] max-w-0">
                    <template #body="{ data }">
                      <div :class="['font-bold text-color truncate', getRowClass(data)]" :data-device-key="deviceKey(data)">{{ data.name }}</div>
                      <div :class="['text-xs text-muted truncate', getRowClass(data)]">
                        {{ data.manufacturer || $t('views.devices.unknown') }} · {{ data.model || $t('views.devices.unknown') }}
                      </div>
                    </template>
                  </Column>
                  <Column field="address" sortable :header="$t('views.devices.address')" header-class="p-2 whitespace-nowrap" class="p-2 whitespace-nowrap">
                    <template #body="{ data }">
                      <span v-if="data.address" :class="['text-xs text-muted whitespace-nowrap', getRowClass(data)]">{{ data.address }}</span>
                    </template>
                  </Column>
                  <Column field="provider" sortable :header="$t('views.devices.provider')" header-class="p-2 whitespace-nowrap" class="p-2 whitespace-nowrap">
                    <template #body="{ data }">
                      <CuiLinkChip :label="data.provider" :to="pluginPath(data.provider)" :class="getRowClass(data)" />
                    </template>
                  </Column>
                  <Column header="" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                    <template #body>
                      <div class="cui-entry-tools cui-browse-only">
                        <CuiEntryMore @click="entryMenu.openFrom" />
                      </div>
                    </template>
                  </Column>
                </CuiDataTable>
              </div>
            </template>
            <div v-else class="flex flex-col items-center justify-center py-6 gap-2">
              <i-svg-spinners:ring-resize v-if="isScanning" width="24px" height="24px" class="text-muted" />
              <i-mdi:radar v-else width="32px" height="32px" class="text-muted" />
              <span class="text-muted text-sm">{{ isScanning ? $t('views.devices.scanning') : $t('views.devices.no_discovered') }}</span>
            </div>
            <div class="flex flex-wrap items-center gap-2 mt-4">
              <div class="ml-auto"></div>
              <Button
                v-if="hiddenCount > 0"
                severity="secondary"
                class="cui-button-medium"
                :label="showHidden ? $t('views.devices.hide_hidden') : `${$t('views.devices.show_hidden')} (${hiddenCount})`"
                @click="handleToggleShowHidden"
              />
              <Button severity="secondary" class="cui-button-medium" :label="$t('views.devices.rescan')" :loading="isScanning" @click="handleRescan" />
            </div>
          </template>
        </Card>
      </div>
    </template>

    <CuiFloatingButtonGroup v-if="isAdmin" :force-visible="selectionMode">
      <CuiFabMenu
        v-if="selectionMode || addedDevices.length || discoveredDevices.length"
        v-model:open="selectionMode"
        :count="selectedItems.length"
        :label="$t('views.devices.select')"
        :close-label="$t('components.form.tooltip.cancel_selection')"
        @select-all="!allSelected && toggleSelectAll()"
        @delete="selectedCameras.length && confirmDeleteCameras(selectedCameras)"
      >
        <CuiFloatingButton
          v-if="selectedCameras.length"
          :tooltip-props="{ value: $t('views.devices.delete_selected') }"
          :button-props="{ severity: 'danger', disabled: bulkBusy }"
          :icon="TrashIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="confirmDeleteCameras(selectedCameras)"
        />
        <CuiFloatingButton
          v-if="hideableSelected.length"
          :tooltip-props="{ value: $t('views.devices.hide_selected') }"
          :button-props="{ severity: 'secondary', disabled: bulkBusy }"
          :icon="EyeOffIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="hideSelected"
        />
        <CuiFloatingButton
          :tooltip-props="{ value: allSelected ? $t('components.form.tooltip.deselect_all') : $t('components.form.tooltip.select_all') }"
          :button-props="{ severity: allSelected ? 'primary' : 'secondary' }"
          :icon="SelectAllIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="toggleSelectAll"
        />
      </CuiFabMenu>
      <CuiFloatingButton
        :tooltip-props="{ value: $t('views.cameras.add_camera') }"
        :button-props="{ class: 'text-white' }"
        :icon="PlusIcon"
        :icon-props="{ width: '30px', height: '30px' }"
        @click="openAddCameraDialog"
      />
    </CuiFloatingButtonGroup>
  </div>
</template>

<script setup lang="ts">
import { useRecordingsDelete } from '@camera.ui/nvr';
import SelectAllIcon from '~icons/fluent/select-all-on-20-filled';
import CameraIcon from '~icons/mdi/cctv';
import CheckCircleIcon from '~icons/mdi/check-circle-outline';
import TrashIcon from '~icons/mdi/delete-outline';
import EyeIcon from '~icons/mdi/eye';
import EyeOffIcon from '~icons/mdi/eye-off';
import LinkIcon from '~icons/mdi/link-variant';
import PencilIcon from '~icons/mdi/pencil-outline';
import PlusIcon from '~icons/typcn/plus';

import { CamerasQuery, removeCameraFn } from '@/api/routes/cameras.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { cameraPath, isSelectClick } from '@/common/entryMenu.js';
import { cameraAspectRatio, keepUnchangedItems } from '@/common/utils.js';
import CuiCameraSnapshot from '@/components/CuiCameraSnapshot/CuiCameraSnapshot.vue';
import { CAMERA_SETUP_DIALOG_SIZE } from '@/components/CuiCameraSetup/types.js';
import { CUI_DATA_TABLE_PT } from '@/components/CuiDataTable/types.js';
import { useBulkReport } from '@/composables/useBulkReport.js';
import { useCardSelection } from '@/composables/useCardSelection.js';

import type { ConfirmCameraProps } from '@/components/CuiDialog/templates/ConfirmCamera/types.js';
import type { ConnectionSchemaProps } from '@/components/CuiDialog/templates/ConnectionSchema/types.js';
import type { DeleteCameraProps } from '@/components/CuiDialog/templates/DeleteCamera/types.js';
import type { EntryMenuPreview } from '@/components/CuiEntryMenu/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { PassThrough } from '@openvue/core';
import type { DBCamera, DeviceListItem, DeviceStatus } from '@shared/types';
import type { DataTablePassThroughOptions, DataTableRowClickEvent } from 'openvue';

const AddCameraDialog = asyncComponent(() => import('@/components/CuiDialog/templates/AddCamera/AddCamera.vue'));
const ConfirmCameraDialog = asyncComponent(() => import('@/components/CuiDialog/templates/ConfirmCamera/ConfirmCamera.vue'));
const ConnectionSchemaDialog = asyncComponent(() => import('@/components/CuiDialog/templates/ConnectionSchema/ConnectionSchema.vue'));
const DeleteCameraDialog = asyncComponent(() => import('@/components/CuiDialog/templates/DeleteCamera/DeleteCamera.vue'));

const camerasQuery = new CamerasQuery();

const { t } = useI18n();
const toast = useCuiToast();
const dialog = useCuiDialog();
const drawer = useCuiCameraDrawer();
const { smBreakpoint } = useSharedCuiBreakpoint();

const camerasSocket = useCamerasSocket();
const queryClient = useQueryClient();
const reportBulk = useBulkReport('views.devices.bulk_failed');
const { deleteCameraRecordings } = useRecordingsDelete();

const { data: cameraList } = camerasQuery.getCamerasQuery({ page: 1, pageSize: -1 });

const tablePtOptions: PassThrough<DataTablePassThroughOptions> = {
  ...CUI_DATA_TABLE_PT,
  datatable: {
    class: 'z-0',
  },
};

const isAdmin = computed(() => hasPermission(undefined, 'admin'));
const sortedDevices = computed(() => camerasSocket.sortedDevices.value);
const addedDevices = computed<DeviceListItem[]>((previous) =>
  keepUnchangedItems(
    previous,
    sortedDevices.value.filter((d) => d.type === 'camera'),
    (d) => d.id,
  ),
);
const discoveredDevices = computed<DeviceListItem[]>((previous) =>
  keepUnchangedItems(
    previous,
    sortedDevices.value.filter((d) => d.type === 'discovered'),
    (d) => d.id,
  ),
);
const isLoading = computed(() => camerasSocket.isLoading.value);
const isScanning = computed(() => camerasSocket.isScanning.value);
const hiddenDevices = computed(() => camerasSocket.hiddenDevices.value);
const showHidden = computed(() => camerasSocket.showHidden.value);
const hiddenCount = computed(() => hiddenDevices.value.length);
const hasDevices = computed(() => sortedDevices.value.length > 0 || hiddenCount.value > 0);

const { selectionMode, selectedIds, selectedItems, allSelected, bulkBusy, exitSelectionMode, toggleSelectAll, toggleSelection } = useCardSelection(
  () => [...addedDevices.value, ...discoveredDevices.value],
  deviceKey,
);

const selectedCameras = computed(() => selectedItems.value.filter((device) => device.type === 'camera'));
const hideableSelected = computed(() => selectedItems.value.filter((device) => device.type === 'discovered' && !isDeviceHidden(device)));

function deviceKey(device: DeviceListItem): string {
  return `${device.type}:${device.id}`;
}

function getStatusColor(status: DeviceStatus): string {
  switch (status) {
    case 'added':
      return 'green';
    case 'discovered':
      return 'orange';
    case 'adopting':
      return 'orange';
    case 'error':
      return 'red';
    default:
      return 'gray';
  }
}

function getStatusTooltip(status: DeviceStatus): string {
  switch (status) {
    case 'added':
      return t('views.devices.status_added');
    case 'discovered':
      return t('views.devices.status_discovered');
    case 'adopting':
      return t('views.devices.status_adopting');
    case 'error':
      return t('views.devices.status_error');
    default:
      return t('views.devices.status_unknown');
  }
}

function isDeviceHidden(device: DeviceListItem): boolean {
  return camerasSocket.isHidden(device);
}

const pageRef = useTemplateRef<HTMLElement>('pageRef');

const entryMenu = useEntryMenu(pageRef, {
  selector: '.p-datatable-tbody > tr',
  enabled: () => !selectionMode.value,
  items: deviceMenuItems,
  preview: cameraPreview,
  previewAbove: true,
});

function entryDevice(entry: HTMLElement): DeviceListItem | undefined {
  const key = entry.querySelector<HTMLElement>('[data-device-key]')?.dataset.deviceKey;
  return [...addedDevices.value, ...discoveredDevices.value].find((item) => deviceKey(item) === key);
}

function cameraPreview(entry: HTMLElement): EntryMenuPreview | undefined {
  const cameraId = entryDevice(entry)?.cameraId;
  const camera = cameraList.value?.result.find((item) => item._id === cameraId);
  if (!camera) return undefined;
  return { aspect: cameraAspectRatio(camera), content: { component: CuiCameraSnapshot, props: { camera } } };
}

function deviceMenuItems(entry: HTMLElement): MenuItem[] {
  const device = entryDevice(entry);
  if (!device) return [];
  const hidden = isDeviceHidden(device);
  const camera = device.type === 'camera';
  return [
    { key: 'camera', label: t('components.entry_menu.open_camera'), icon: CameraIcon, hide: !camera, to: cameraPath(device.name) },
    { key: 'edit', label: t('components.form.button.edit'), icon: PencilIcon, hide: !camera, onClick: () => drawer.open({ cameraName: device.name }) },
    { key: 'connect', label: t('views.devices.connect'), icon: LinkIcon, hide: camera || hidden, onClick: () => handleRowClick(device) },
    {
      key: 'hide',
      label: hidden ? t('views.devices.unhide') : t('views.devices.hide'),
      icon: hidden ? EyeIcon : EyeOffIcon,
      hide: camera,
      onClick: () => (hidden ? unhideDevice(device) : hideDevice(device)),
    },
    { key: 'select', label: t('components.form.button.select'), icon: CheckCircleIcon, onClick: () => selectDevice(device) },
    {
      key: 'delete',
      label: t('components.form.button.remove'),
      icon: TrashIcon,
      hide: !camera,
      buttonProps: { severity: 'danger' },
      onClick: () => confirmDeleteCameras([device]),
    },
  ];
}

function selectDevice(device: DeviceListItem) {
  selectionMode.value = true;
  toggleSelection(deviceKey(device));
}

function onRowClick(device: DeviceListItem, event?: Event) {
  if (!selectionMode.value && isSelectClick(event)) {
    selectDevice(device);
    return;
  }
  if (selectionMode.value) {
    toggleSelection(deviceKey(device));
    return;
  }
  handleRowClick(device);
}

async function handleRowClick(device: DeviceListItem) {
  if (isDeviceHidden(device)) return;

  if (device.type === 'camera') {
    drawer.open({ cameraName: device.name });
    return;
  }

  if (device.type === 'discovered' && device.discoveredId) {
    if (device.status === 'adopting') {
      return;
    }

    try {
      const result = await camerasSocket.getConnectionSchema(device.discoveredId);

      if (!result.success) {
        toast.add({
          severity: 'error',
          summary: t('views.devices.connect'),
          detail: result.error,
          life: 3000,
        });
        return;
      }

      dialog.openComponentDialog<ConnectionSchemaProps>(ConnectionSchemaDialog, {
        data: {
          title: `${t('views.devices.connect')}: ${device.name}`,
          confirmText: t('views.devices.connect'),
          contentProps: {
            camera: {
              id: device.discoveredId,
              name: device.name,
              model: device.model,
              address: device.address,
              provider: device.provider,
              connectionStatus: 'idle',
            },
            schema: result.schema ?? [],
            onConnect: async (credentials: Record<string, unknown>) => {
              const draft = await camerasSocket.prepareDevice(device.discoveredId!, credentials);
              openConfirmCameraDialog(draft, device.discoveredId!);
            },
          },
        },
      });
    } catch (error: unknown) {
      toast.add({
        severity: 'error',
        summary: t('views.devices.connect'),
        detail: error,
        life: 3000,
      });
    }
  }
}

function openConfirmCameraDialog(draft: DBCamera, discoveredId: string) {
  dialog.openComponentDialog<ConfirmCameraProps>(ConfirmCameraDialog, {
    data: {
      title: t('views.devices.confirm_title'),
      confirmText: t('views.devices.confirm'),
      contentProps: {
        draft,
        onConfirm: async (editedDraft: DBCamera) => {
          const { cameraName } = await camerasSocket.confirmDevice(editedDraft, discoveredId);
          toast.add({
            severity: 'success',
            summary: t('views.devices.connect'),
            detail: t('components.toast.camera_added'),
            life: 3000,
          });
          drawer.open({ cameraName });
        },
      },
    },
    dialogSize: CAMERA_SETUP_DIALOG_SIZE,
  });
}

async function handleRescan() {
  try {
    const result = await camerasSocket.forceRescan();
    if (result.success) {
      toast.add({
        severity: 'success',
        summary: t('views.devices.rescan'),
        detail: t('views.devices.rescan_success'),
        life: 3000,
      });
    } else {
      toast.add({
        severity: 'error',
        summary: t('views.devices.rescan'),
        detail: result.error,
        life: 3000,
      });
    }
  } catch (error) {
    toast.add({
      severity: 'error',
      summary: t('views.devices.rescan'),
      detail: error,
      life: 3000,
    });
  }
}

function openAddCameraDialog() {
  dialog.openComponentDialog(AddCameraDialog, {
    data: {
      title: t('components.dialog.components.new_camera.add_camera'),
      confirmText: t('views.devices.confirm'),
      contentProps: {},
    },
    dialogSize: CAMERA_SETUP_DIALOG_SIZE,
  });
}

async function hideDevice(device: DeviceListItem) {
  try {
    const result = await camerasSocket.hideDevice(device);
    if (result.success) {
      toast.add({
        severity: 'success',
        summary: t('views.devices.hide'),
        detail: t('views.devices.device_hidden'),
        life: 3000,
      });
    } else {
      toast.add({
        severity: 'error',
        summary: t('views.devices.hide'),
        detail: result.error,
        life: 3000,
      });
    }
  } catch (error) {
    toast.add({
      severity: 'error',
      summary: t('views.devices.hide'),
      detail: error,
      life: 3000,
    });
  }
}

async function unhideDevice(device: DeviceListItem) {
  try {
    const result = await camerasSocket.unhideDevice(device.discoveredId!);
    if (result.success) {
      toast.add({
        severity: 'success',
        summary: t('views.devices.unhide'),
        detail: t('views.devices.device_unhidden'),
        life: 3000,
      });
    } else {
      toast.add({
        severity: 'error',
        summary: t('views.devices.unhide'),
        detail: result.error,
        life: 3000,
      });
    }
  } catch (error) {
    toast.add({
      severity: 'error',
      summary: t('views.devices.unhide'),
      detail: error,
      life: 3000,
    });
  }
}

function confirmDeleteCameras(targets: DeviceListItem[]) {
  dialog.openComponentDialog<DeleteCameraProps>(DeleteCameraDialog, {
    data: {
      title: t('components.dialog.title.confirm'),
      confirmText: t('components.form.button.remove'),
      confirmButtonProps: { severity: 'danger' },
      contentProps: { count: targets.length },
    },
    onConfirm: async (withRecordings: boolean) => {
      bulkBusy.value = true;
      const failed: string[] = [];
      try {
        for (const device of targets) {
          try {
            await removeCameraFn({ cameraname: device.name });
          } catch {
            failed.push(device.name);
            continue;
          }
          if (withRecordings && device.cameraId) {
            deleteCameraRecordings(device.cameraId, true).catch(() => {
              toast.add({ severity: 'error', detail: t('components.toast.camera_recordings_not_deleted'), life: 5000 });
            });
          }
        }
        await queryClient.refetchQueries({ queryKey: ['camerasList'] });
        exitSelectionMode();
        reportBulk(targets.length - failed.length, failed, 'views.devices.delete_selected_done');
      } finally {
        bulkBusy.value = false;
      }
    },
  });
}

async function hideSelected() {
  const targets = hideableSelected.value;
  bulkBusy.value = true;
  const failed: string[] = [];
  try {
    for (const device of targets) {
      const result = await camerasSocket.hideDevice(device);
      if (!result.success) failed.push(device.name);
    }
    exitSelectionMode();
    reportBulk(targets.length - failed.length, failed, 'views.devices.hide_selected_done');
  } finally {
    bulkBusy.value = false;
  }
}

function handleToggleShowHidden() {
  camerasSocket.toggleShowHidden();
}

function pluginPath(provider: string): string | undefined {
  return isAdmin.value && provider !== 'camera.ui' ? `/plugins/${provider}` : undefined;
}

function getRowClass(device: DeviceListItem): string {
  if (isDeviceHidden(device)) {
    return 'opacity-50 cursor-not-allowed';
  }
  return '';
}

onMounted(() => {
  if (isAdmin.value) camerasSocket.connect();
});

onUnmounted(() => {
  if (isAdmin.value) camerasSocket.unsubscribe();
});
</script>

<style scoped>
:deep(tr) {
  cursor: pointer !important;
}
</style>
