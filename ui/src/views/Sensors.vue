<template>
  <div ref="pageRef" class="flex flex-col">
    <h1 v-if="!phoneChrome" class="page-title">
      {{ t('views.sensors.title') }}
    </h1>

    <CuiTopbarSlot position="left">
      <CuiTopbarBack fallback="/menu" />
    </CuiTopbarSlot>

    <div class="flex gap-2 mb-4">
      <InputGroup class="flex-1">
        <IconField class="flex-1">
          <InputIcon>
            <i-carbon:search class="w-4 h-4" />
          </InputIcon>
          <InputText v-model="searchQuery" :placeholder="t('views.sensors.search')" class="w-full" />
        </IconField>
        <InputGroupAddon>
          <Button severity="secondary" text :class="hidesTypes ? 'text-primary' : 'text-color'" @click="typeMenuRef?.toggleMenu($event)">
            <template #icon>
              <i-mdi:filter-variant class="w-4 h-4" />
            </template>
          </Button>
        </InputGroupAddon>
      </InputGroup>

      <Button
        v-tooltip.left="{ value: t('views.sensors.settings') }"
        severity="secondary"
        outlined
        class="cui-button cui-button-field shrink-0"
        @click="menuRef?.toggleMenu($event)"
      >
        <template #icon>
          <i-carbon:settings class="w-4.5 h-4.5" />
        </template>
      </Button>

      <CuiMenu ref="typeMenuRef" :items="typeMenuItems" :auto-hide="false" />

      <CuiMenu
        ref="menuRef"
        :items="menuItems"
        :auto-hide="false"
        :popover="{
          pt: {
            root: { class: 'w-[22rem]' },
          },
        }"
      />
    </div>

    <div v-if="isLoading" class="flex flex-1 min-h-0 flex-col items-center justify-center w-full gap-4 py-16">
      <ProgressSpinner stroke-width="5" class="w-[30px] h-[30px]" />
    </div>

    <CuiEmptyState
      v-else-if="!hasSensors"
      :title="isScanning ? t('views.sensors.scanning') : t('views.sensors.no_sensors')"
      :hint="isScanning ? t('views.sensors.scanning_hint') : t('views.sensors.no_sensors_hint')"
    >
      <template #icon>
        <i-material-symbols:home-iot-device-outline />
      </template>
      <Button v-if="isAdmin" class="cui-button-medium" severity="secondary" :label="t('views.sensors.rescan')" :loading="isScanning" @click="handleRescan" />
    </CuiEmptyState>

    <div v-else class="flex min-h-0 flex-col cui-selectable" :class="{ 'cui-selecting': selectionMode }">
      <span class="card-title">{{ t('views.sensors.adopted_title') }}</span>
      <Card class="cui-card">
        <template #content>
          <CuiDataTable
            v-if="rows.length"
            v-model:expanded-rows="expandedRows"
            :value="rows"
            data-key="key"
            striped-rows
            :pt="tablePtOptions"
            class="w-full"
            @row-click="(e: DataTableRowClickEvent) => handleRowClick(e.data, e.originalEvent)"
          >
            <Column header="" header-class="p-2 pl-4 w-12 max-w-12 cui-select-only" class="p-2 pl-4 w-12 max-w-12 cui-select-only">
              <template #body="{ data }">
                <CuiSelectMark :selected="selectedIds.has(data.key)" />
              </template>
            </Column>
            <Column header="" header-class="p-2 pl-4 w-5 max-w-5" class="p-2 pl-4 w-5 max-w-5">
              <template #body="{ data }">
                <div class="flex items-center justify-center">
                  <Badge v-tooltip="{ value: data.stateLabel }" :style="{ background: data.stateColor }" />
                </div>
              </template>
            </Column>
            <Column field="label" :header="t('views.sensors.name')" sortable header-class="p-2" class="p-2 w-[40%] min-w-[180px] max-w-0">
              <template #body="{ data }">
                <div class="flex items-center gap-2 min-w-0" :data-row-key="data.key">
                  <component
                    :is="sensorTypeIcon(data.sensor.type, isActive(iconSensor(data)))"
                    class="w-5 h-5 shrink-0 transition-colors"
                    :class="{ 'text-muted': !isActive(iconSensor(data)) }"
                    :style="activeStyle(iconSensor(data))"
                  />
                  <div class="flex items-center gap-2 min-w-0">
                    <span v-tooltip="data.label" class="font-bold text-color truncate w-fit max-w-full">{{ data.label }}</span>
                    <i-mdi:eye-off-outline v-if="data.exposure === 'none'" v-tooltip="t('views.sensors.not_exposed')" class="w-4 h-4 shrink-0 text-muted" />
                    <i-mdi:eye-minus-outline v-else-if="data.exposure === 'some'" v-tooltip="t('views.sensors.partly_exposed')" class="w-4 h-4 shrink-0 text-muted" />
                    <span
                      v-if="data.battery"
                      v-tooltip="batteryLow(data.battery) ? t('components.automation_nodes.sensor_property_low') : sensorTypeLabel(SensorType.Battery)"
                      class="items-center gap-0.5 shrink-0 text-xs"
                      :class="batteryLow(data.battery) ? 'flex text-orange-500' : 'hidden sm:flex text-muted'"
                    >
                      <component :is="sensorIcon(SensorType.Battery, data.battery)" class="w-4 h-4" />
                      <span class="hidden sm:inline">{{ sensorReading(data.battery) }}</span>
                    </span>
                  </div>
                  <Button
                    v-if="data.members.length"
                    v-tooltip="expandedRows[data.key] ? t('views.sensors.hide_sensors') : t('views.sensors.show_sensors')"
                    text
                    rounded
                    severity="secondary"
                    class="cui-icon-sm shrink-0"
                    @click.stop="expandedRows = toggleKey(expandedRows, data.key)"
                  >
                    <template #icon>
                      <i-mdi:chevron-down width="100%" height="100%" class="transition-transform" :class="{ 'rotate-180': expandedRows[data.key] }" />
                    </template>
                  </Button>
                </div>
              </template>
            </Column>
            <Column
              field="nativeLabel"
              :header="t('views.sensors.native_id')"
              sortable
              header-class="p-2 whitespace-nowrap cui-col-center"
              class="p-2 w-[28%] min-w-[160px] max-w-0 text-center"
            >
              <template #body="{ data }">
                <span v-if="data.nativeLabel" v-tooltip="data.nativeLabel" class="text-xs text-muted truncate font-mono block w-fit max-w-full">
                  {{ data.nativeLabel }}
                </span>
                <span v-else class="text-xs text-muted">—</span>
              </template>
            </Column>
            <Column
              field="typeLabel"
              :header="t('views.sensors.type')"
              sortable
              header-class="p-2 whitespace-nowrap cui-col-center"
              class="p-2 whitespace-nowrap text-center"
            >
              <template #body="{ data }">
                <span class="text-xs text-muted whitespace-nowrap">{{ data.typeLabel }}</span>
              </template>
            </Column>
            <Column
              field="roomLabel"
              :header="t('components.form.label.room')"
              sortable
              header-class="p-2 whitespace-nowrap cui-col-center"
              class="p-2 whitespace-nowrap text-center"
            >
              <template #body="{ data }">
                <span v-if="data.roomLabel" class="text-xs text-muted whitespace-nowrap">{{ data.roomLabel }}</span>
              </template>
            </Column>
            <Column
              field="pluginLabel"
              :header="t('views.sensors.plugin')"
              sortable
              header-class="p-2 whitespace-nowrap cui-col-center"
              class="p-2 whitespace-nowrap text-center"
            >
              <template #body="{ data }">
                <CuiLinkChip :label="data.pluginLabel" :to="isAdmin && !data.sensor.virtual ? `/plugins/${data.sensor.pluginName}` : undefined" />
              </template>
            </Column>
            <Column
              field="assignedLabel"
              :header="t('views.sensors.assigned_cameras')"
              sortable
              header-class="p-2 whitespace-nowrap cui-col-center"
              class="p-2 min-w-[140px] text-center"
            >
              <template #body="{ data }">
                <div class="flex items-center justify-center gap-1 min-w-0">
                  <i-mdi:lock-outline
                    v-if="data.sensor.assignmentLocked && !isCameraGroup(data)"
                    v-tooltip="t('views.sensors.assigned_cameras_locked_hint')"
                    class="w-3.5 h-3.5 shrink-0 text-muted"
                  />
                  <span class="text-xs truncate" :class="data.assignedLabel ? 'text-muted' : 'text-muted italic'">
                    {{ data.assignedLabel || t('views.sensors.unassigned') }}
                  </span>
                  <i-fluent:video-off-20-regular
                    v-if="!isCameraGroup(data) && isCameraDisabled(data.sensor)"
                    v-tooltip="t('components.sensor_tile.camera_disabled')"
                    class="w-4 h-4 shrink-0 text-muted"
                  />
                  <i-mdi:video-minus-outline v-if="data.partlyAssigned" v-tooltip="t('views.sensors.partly_assigned')" class="w-4 h-4 shrink-0 text-muted" />
                </div>
              </template>
            </Column>
            <Column header="" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
              <template #body>
                <div class="cui-entry-tools cui-browse-only justify-end">
                  <CuiEntryMore @click="entryMenu.openFrom" />
                </div>
              </template>
            </Column>
            <template #expansion="{ data }">
              <div class="flex flex-col py-1 pl-6">
                <div
                  v-for="member in data.members"
                  :key="member.id"
                  role="button"
                  class="group flex items-center gap-2 min-w-0 py-1.5 pr-2 cursor-pointer text-sm"
                  :data-member="member.id"
                  @click="handleMemberClick(member)"
                >
                  <Badge v-tooltip="{ value: stateLabel(sensorState(member), member) }" :style="{ background: STATE_COLORS[sensorState(member)] }" />
                  <component
                    :is="sensorTypeIcon(member.type, isActive(member))"
                    class="w-4.5 h-4.5 shrink-0 transition-colors"
                    :class="{ 'text-muted': !isActive(member) }"
                    :style="activeStyle(member)"
                  />
                  <span v-tooltip="member.displayName" class="font-bold text-color truncate w-fit max-w-full">{{ memberLabel(data, member) }}</span>
                  <i-fluent:video-off-20-regular
                    v-if="isCameraDisabled(member)"
                    v-tooltip="t('components.sensor_tile.camera_disabled')"
                    class="w-4 h-4 shrink-0 text-muted"
                  />
                  <i-mdi:star v-if="member.primary" v-tooltip="t('views.sensors.main_sensor')" class="w-3.5 h-3.5 shrink-0 text-muted" />
                  <i-mdi:eye-off-outline v-if="!member.exposed" v-tooltip="t('views.sensors.not_exposed')" class="w-4 h-4 shrink-0 text-muted" />
                  <template v-if="data.device && member.assignedCameraIds.length < data.cameraCount">
                    <i-mdi:video-minus-outline
                      v-if="member.assignedCameraIds.length"
                      v-tooltip="t('views.sensors.assigned_only', { cameras: cameraNames(member.assignedCameraIds) })"
                      class="w-4 h-4 shrink-0 text-muted"
                    />
                    <i-mdi:video-off-outline v-else v-tooltip="t('views.sensors.unassigned')" class="w-4 h-4 shrink-0 text-muted" />
                  </template>
                  <span class="ml-auto text-xs text-muted truncate">{{ memberDetail(data, member) }}</span>
                  <div class="cui-entry-tools cui-browse-only">
                    <CuiEntryMore @click="entryMenu.openFrom" />
                  </div>
                </div>
              </div>
            </template>
          </CuiDataTable>
          <div v-else class="flex flex-col items-center justify-center py-6 gap-2">
            <i-mdi:magnify-close v-if="sensors.length" width="32px" height="32px" class="text-muted" />
            <i-material-symbols:home-iot-device-outline v-else width="32px" height="32px" class="text-muted" />
            <span class="text-muted text-sm">{{ sensors.length ? t('views.sensors.no_matches') : t('views.sensors.no_adopted') }}</span>
          </div>
        </template>
      </Card>
    </div>

    <div v-if="isAdmin && !isLoading && hasSensors" class="flex min-h-0 flex-col mt-6 cui-selectable" :class="{ 'cui-selecting': discoveredSelectionMode }">
      <span class="card-title">{{ t('views.sensors.discovered_title') }}</span>
      <Card class="cui-card">
        <template #content>
          <CuiDataTable
            v-if="discoveredRows.length"
            v-model:expanded-rows="discoveredExpandedRows"
            :value="discoveredRows"
            data-key="key"
            striped-rows
            :pt="tablePtOptions"
            class="w-full"
            :class="{ 'opacity-60 pointer-events-none': isAdopting || discoveredBulkBusy }"
            :row-class="discoveredRowClass"
            @row-click="(e: DataTableRowClickEvent) => handleDiscoveredRowClick(e.data, e.originalEvent)"
          >
            <Column header="" header-class="p-2 pl-4 w-12 max-w-12 cui-select-only" class="p-2 pl-4 w-12 max-w-12 cui-select-only">
              <template #body="{ data }">
                <CuiSelectMark :selected="isDiscoveredRowSelected(data)" />
              </template>
            </Column>
            <Column header="" header-class="p-2 pl-4 w-5 max-w-5" class="p-2 pl-4 w-5 max-w-5">
              <template #body>
                <div class="flex items-center justify-center">
                  <Badge v-tooltip="{ value: t('views.sensors.status_discovered') }" :style="{ background: 'orange' }" />
                </div>
              </template>
            </Column>
            <Column field="name" :header="t('views.sensors.name')" sortable header-class="p-2" class="p-2 w-full min-w-[200px] max-w-0">
              <template #body="{ data }">
                <div class="flex items-center gap-2 min-w-0">
                  <component :is="sensorTypeIcon(data.item.type)" class="w-5 h-5 shrink-0 text-muted" :data-discovered-key="data.key" />
                  <div class="flex flex-col min-w-0">
                    <span v-tooltip="data.name" class="font-bold text-color truncate w-fit max-w-full">{{ data.name }}</span>
                    <span v-tooltip="data.detail" class="text-xs text-muted truncate font-mono w-fit max-w-full">{{ data.detail }}</span>
                  </div>
                  <Button
                    v-if="data.items.length > 1"
                    v-tooltip="discoveredExpandedRows[data.key] ? t('views.sensors.hide_sensors') : t('views.sensors.show_sensors')"
                    text
                    rounded
                    severity="secondary"
                    class="cui-icon-sm shrink-0"
                    @click.stop="discoveredExpandedRows = toggleKey(discoveredExpandedRows, data.key)"
                  >
                    <template #icon>
                      <i-mdi:chevron-down width="100%" height="100%" class="transition-transform" :class="{ 'rotate-180': discoveredExpandedRows[data.key] }" />
                    </template>
                  </Button>
                </div>
              </template>
            </Column>
            <Column field="typeLabel" :header="t('views.sensors.type')" sortable header-class="p-2 whitespace-nowrap" class="p-2 whitespace-nowrap">
              <template #body="{ data }">
                <span class="text-xs text-muted whitespace-nowrap">{{ data.typeLabel }}</span>
              </template>
            </Column>
            <Column field="room" :header="t('components.form.label.room')" sortable header-class="p-2 whitespace-nowrap" class="p-2 whitespace-nowrap">
              <template #body="{ data }">
                <Chip v-if="data.room" :label="data.room" class="text-xs whitespace-nowrap" />
              </template>
            </Column>
            <Column field="pluginName" :header="t('views.sensors.plugin')" sortable header-class="p-2 whitespace-nowrap" class="p-2 whitespace-nowrap">
              <template #body="{ data }">
                <CuiLinkChip :label="data.pluginName" :to="`/plugins/${data.pluginName}`" />
              </template>
            </Column>
            <Column header="" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
              <template #body>
                <div class="cui-entry-tools cui-browse-only">
                  <CuiEntryMore @click="entryMenu.openFrom" />
                </div>
              </template>
            </Column>
            <template #expansion="{ data }">
              <div class="flex flex-col py-1 pl-6">
                <div
                  v-for="item in data.items"
                  :key="discoveredKey(item)"
                  role="button"
                  class="flex items-center gap-2 min-w-0 py-1.5 pr-2 cursor-pointer text-sm"
                  :class="{ 'opacity-50': sensorsSocket.isHidden(item) }"
                  @click="handleDiscoveredItemClick(item)"
                >
                  <CuiSelectMark class="cui-select-only" :selected="discoveredSelectedIds.has(discoveredKey(item))" />
                  <component :is="sensorTypeIcon(item.type)" class="w-4.5 h-4.5 shrink-0 text-muted" />
                  <span v-tooltip="item.name" class="font-bold text-color truncate w-fit max-w-full">{{ item.name }}</span>
                  <span class="ml-auto text-xs text-muted whitespace-nowrap">{{ sensorTypeLabel(item.type) }}</span>
                </div>
              </div>
            </template>
          </CuiDataTable>
          <div v-else class="flex flex-col items-center justify-center py-6 gap-2">
            <i-svg-spinners:ring-resize v-if="isScanning" width="24px" height="24px" class="text-muted" />
            <i-mdi:magnify-close v-else-if="discoveredFilteredOut" width="32px" height="32px" class="text-muted" />
            <i-mdi:radar v-else width="32px" height="32px" class="text-muted" />
            <span class="text-muted text-sm">{{ discoveredEmptyText }}</span>
          </div>
          <div class="flex flex-wrap items-center gap-2 mt-4">
            <div class="ml-auto"></div>
            <Button
              v-if="hiddenCount > 0"
              severity="secondary"
              class="cui-button-medium"
              :label="showHidden ? t('views.sensors.hide_hidden') : `${t('views.sensors.show_hidden')} (${hiddenCount})`"
              @click="sensorsSocket.toggleShowHidden()"
            />
            <Button severity="secondary" class="cui-button-medium" :label="t('views.sensors.rescan')" :loading="isScanning" @click="handleRescan" />
          </div>
        </template>
      </Card>
    </div>

    <CuiFloatingButtonGroup v-if="isAdmin" :force-visible="selecting">
      <CuiFabMenu
        v-if="selecting || rows.length || discoveredRows.length"
        :open="selecting"
        :count="selectedItems.length + discoveredSelectedItems.length"
        :label="t('views.sensors.select')"
        :close-label="$t('components.form.tooltip.cancel_selection')"
        @update:open="toggleSelecting"
        @select-all="selectEverything"
        @delete="deletableSelected.length && confirmDeleteSensors(deletableSelected)"
      >
        <CuiFloatingButton
          v-if="selectedItems.length"
          :tooltip-props="{ value: t('views.sensors.delete_selected') }"
          :button-props="{ severity: 'danger', disabled: !deletableSelected.length || bulkBusy }"
          :icon="TrashIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="confirmDeleteSensors(deletableSelected)"
        />
        <CuiFloatingButton
          v-if="selectedItems.length"
          :tooltip-props="{ value: t('views.sensors.group_selected') }"
          :button-props="{ severity: 'secondary', disabled: !groupableSelected.length || bulkBusy }"
          :icon="GroupIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="openGroupDialog"
        />
        <CuiFloatingButton
          v-if="discoveredSelectedItems.length"
          :tooltip-props="{ value: t('views.sensors.hide_selected') }"
          :button-props="{ severity: 'secondary', disabled: discoveredBulkBusy }"
          :icon="EyeOffIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="hideSelected"
        />
        <CuiFloatingButton
          v-if="discoveredSelectedItems.length"
          :tooltip-props="{ value: t('views.sensors.adopt_selected') }"
          :button-props="{ severity: 'secondary', disabled: discoveredBulkBusy }"
          :icon="AdoptIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="confirmBulkAdopt"
        />
        <CuiFloatingButton
          :tooltip-props="{ value: everythingSelected ? $t('components.form.tooltip.deselect_all') : $t('components.form.tooltip.select_all') }"
          :button-props="{ severity: everythingSelected ? 'primary' : 'secondary' }"
          :icon="SelectAllIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="toggleSelectEverything"
        />
      </CuiFabMenu>
      <CuiFloatingButton
        :tooltip-props="{ value: t('views.sensors.create_virtual') }"
        :button-props="{ class: 'text-white' }"
        :icon="PlusIcon"
        :icon-props="{ width: '30px', height: '30px' }"
        @click="openCreateDialog"
      />
    </CuiFloatingButtonGroup>
  </div>
</template>

<script lang="ts" setup>
import { useAllSensors } from '@camera.ui/browser';
import { BatteryProperty, SensorType } from '@camera.ui/sdk';
import SelectAllIcon from '~icons/fluent/select-all-on-20-filled';
import EyeIcon from '~icons/mdi/eye';
import CheckCircleIcon from '~icons/mdi/check-circle-outline';
import EyeOffIcon from '~icons/mdi/eye-off';
import GroupIcon from '~icons/mdi/group';
import HistoryIcon from '~icons/mdi/history';
import PencilIcon from '~icons/mdi/pencil-outline';
import AdoptIcon from '~icons/mdi/playlist-plus';
import PluginIcon from '~icons/mdi/puzzle-outline';
import TrashIcon from '~icons/mdi/delete-outline';
import PlusIcon from '~icons/typcn/plus';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { SensorsQuery } from '@/api/routes/sensors.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { isSelectClick } from '@/common/entryMenu.js';
import { sensorActive, sensorIcon, sensorReading, sensorReadTone, sensorTypeIcon } from '@/common/sensorDisplay.js';
import { keepUnchangedItems } from '@/common/utils.js';
import { CUI_DATA_TABLE_PT } from '@/components/CuiDataTable/types.js';
import { useSensorHistoryDialog } from '@/components/CuiDialog/templates/SensorHistory/useSensorHistoryDialog.js';
import { sensorPreview } from '@/components/CuiSensorPreview/preview.js';
import { useBulkReport } from '@/composables/useBulkReport.js';
import { useCardSelection } from '@/composables/useCardSelection.js';
import { sensorProvidedForCamera } from '@/utils/sensorSlots.js';

import type { SensorAdoptProps } from '@/components/CuiDialog/templates/SensorAdopt/types.js';
import type { SensorDeviceEditResult } from '@/components/CuiDialog/templates/SensorDeviceEdit/types.js';
import type { SensorEditResult } from '@/components/CuiDialog/templates/SensorEdit/types.js';
import type { VirtualSensorCreateResult } from '@/components/CuiDialog/templates/VirtualSensorCreate/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { VirtualDeviceChoice } from '@/components/CuiVirtualDeviceField/types.js';
import type { ReactiveSensor } from '@camera.ui/browser';
import type { PassThrough } from '@openvue/core';
import type { AdoptSensorSettings, DiscoveredSensorListItem, SensorsNamespaceEvents, TransformedSensor, TransformedSensorDevice } from '@shared/types';
import type { DataTablePassThroughOptions, DataTableRowClickEvent } from 'openvue';

type SensorState = 'connected' | 'disconnected' | 'unavailable' | 'removed';
type Exposure = 'all' | 'some' | 'none';

interface SensorRow {
  key: string;
  sensor: TransformedSensor;
  device?: TransformedSensorDevice;
  members: TransformedSensor[];
  battery?: ReactiveSensor;
  label: string;
  exposure: Exposure;
  typeLabel: string;
  nativeLabel: string;
  roomLabel: string;
  pluginLabel: string;
  assignedLabel: string;
  cameraCount: number;
  partlyAssigned: boolean;
  searchText: string;
  state: SensorState;
  stateLabel: string;
  stateColor: string;
}

interface DiscoveredRow {
  key: string;
  item: DiscoveredSensorListItem;
  items: DiscoveredSensorListItem[];
  name: string;
  detail: string;
  typeLabel: string;
  room: string;
  pluginName: string;
  hidden: boolean;
  searchText: string;
}

const SensorEditDialog = asyncComponent(() => import('@/components/CuiDialog/templates/SensorEdit/SensorEdit.vue'));
const SensorAdoptDialog = asyncComponent(() => import('@/components/CuiDialog/templates/SensorAdopt/SensorAdopt.vue'));
const SensorDeviceEditDialog = asyncComponent(() => import('@/components/CuiDialog/templates/SensorDeviceEdit/SensorDeviceEdit.vue'));
const VirtualSensorCreateDialog = asyncComponent(() => import('@/components/CuiDialog/templates/VirtualSensorCreate/VirtualSensorCreate.vue'));
const SensorGroupDialog = asyncComponent(() => import('@/components/CuiDialog/templates/SensorGroup/SensorGroup.vue'));

const sensorsQuery = new SensorsQuery();
const camerasQuery = new CamerasQuery();

const dialog = useCuiDialog();
const openSensorHistory = useSensorHistoryDialog();
const sensorsSocket = useSensorsSocket();
const queryClient = useQueryClient();
const toast = useCuiToast();
const { t } = useI18n();
const reportBulk = useBulkReport('views.sensors.bulk_failed');
const { phoneChrome } = useSharedCuiStates();
const { sensors: liveSensors } = useAllSensors();

const uiStore = useUiStore();
const { uiSettings } = storeToRefs(uiStore);

const { data: sensorsData, isBusy: isFetchingSensors } = sensorsQuery.getSensorsQuery();
const { data: camerasData } = camerasQuery.getCamerasQuery({ page: 1, pageSize: -1 });
const { mutateAsync: createVirtualSensor, isPending: isCreating } = sensorsQuery.createVirtualSensorQuery();
const { mutateAsync: patchSensor } = sensorsQuery.patchSensorQuery();
const { mutateAsync: deleteSensor, isPending: isDeleting } = sensorsQuery.deleteSensorQuery();
const { mutateAsync: bulkDeleteSensors } = sensorsQuery.bulkDeleteSensorsQuery();
const { mutateAsync: patchSensorDevice } = sensorsQuery.patchSensorDeviceQuery();
const { mutateAsync: createSensorDevice } = sensorsQuery.createSensorDeviceQuery();
const { mutateAsync: deleteSensorDevice, isPending: isDeletingDevice } = sensorsQuery.deleteSensorDeviceQuery();

const STATE_COLORS: Record<SensorState, string> = {
  connected: 'green',
  disconnected: 'gray',
  unavailable: 'orange',
  removed: 'red',
};

const STATE_SEVERITY: SensorState[] = ['removed', 'unavailable', 'disconnected'];

const tablePtOptions: PassThrough<DataTablePassThroughOptions> = {
  ...CUI_DATA_TABLE_PT,
  datatable: {
    class: 'z-0',
  },
};

const menuRef = useTemplateRef('menuRef');
const typeMenuRef = useTemplateRef('typeMenuRef');

const searchQuery = ref('');
const isAdopting = ref(false);
const expandedRows = ref<Record<string, boolean>>({});
const discoveredExpandedRows = ref<Record<string, boolean>>({});

let stopSourceChanged: (() => void) | undefined;

const isLoading = computed(() => sensorsData.value === undefined && isFetchingSensors.value);

const isAdmin = computed(() => hasPermission(undefined, 'admin'));

const sensors = computed(() => sensorsData.value ?? []);

const cameraBoundCount = computed(() => sensors.value.filter((sensor) => sensor.assignmentLocked).length);

const inactiveCameraBoundCount = computed(() => sensors.value.filter((sensor) => !isEnabledForItsCamera(sensor)).length);

const menuItems = computed(() => [
  {
    key: 'hideAllCameraBound',
    label: t('views.sensors.hide_all_camera_bound'),
    description: t('views.sensors.hide_all_camera_bound_hint'),
    badge: cameraBoundCount.value ? String(cameraBoundCount.value) : undefined,
    toggle: true,
    toggleState: uiSettings.value.sensors.hideAllCameraBound,
    onClick: () => (uiSettings.value.sensors.hideAllCameraBound = !uiSettings.value.sensors.hideAllCameraBound),
  },
  {
    key: 'onlyEnabledCameraBound',
    label: t('views.sensors.only_enabled_camera_bound'),
    description: t('views.sensors.only_enabled_camera_bound_hint'),
    badge: inactiveCameraBoundCount.value ? String(inactiveCameraBoundCount.value) : undefined,
    toggle: true,
    toggleState: uiSettings.value.sensors.onlyEnabledCameraBound,
    onClick: () => (uiSettings.value.sensors.onlyEnabledCameraBound = !uiSettings.value.sensors.onlyEnabledCameraBound),
  },
]);

const hiddenTypes = computed(() => new Set<string>(uiSettings.value.sensors.hiddenTypes));

const typeCounts = computed(() => {
  const counts = new Map<SensorType, number>();
  for (const sensor of sensors.value) counts.set(sensor.type, (counts.get(sensor.type) ?? 0) + 1);
  return counts;
});

const hidesTypes = computed(() => [...typeCounts.value.keys()].some((type) => hiddenTypes.value.has(type)));

const typeMenuItems = computed<MenuItem[]>(() => [
  {
    key: 'all',
    label: t('views.sensors.filter_all_types'),
    position: 'header',
    active: !hidesTypes.value,
    onClick: () => (uiSettings.value.sensors.hiddenTypes = []),
  },
  ...[...typeCounts.value]
    .map(([type, count]) => ({
      key: type,
      label: sensorTypeLabel(type),
      badge: String(count),
      toggle: true,
      toggleState: !hiddenTypes.value.has(type),
      onClick: () => toggleType(type),
    }))
    .sort((a, b) => a.label.localeCompare(b.label)),
]);

const cameraOptions = computed(() => (camerasData.value?.result ?? []).map((camera) => ({ label: camera.name, value: camera._id })));

const virtualDevices = computed(() => {
  const devices = new Map(
    sensors.value.filter((sensor) => sensor.virtual && sensor.device).map((sensor) => [sensor.device!.id, { label: sensor.device!.name, roomId: sensor.roomId }]),
  );
  return [...devices].map(([value, device]) => ({ value, ...device })).sort((a, b) => a.label.localeCompare(b.label));
});

const cameraById = computed(() => new Map((camerasData.value?.result ?? []).map((camera) => [camera._id, camera])));

const liveSensorById = computed(() => new Map(liveSensors.value.map((sensor) => [sensor.id, sensor])));

const listedSensors = computed(() =>
  sensors.value
    .filter((sensor) => !uiSettings.value.sensors.hideAllCameraBound || !sensor.assignmentLocked)
    .filter((sensor) => !uiSettings.value.sensors.onlyEnabledCameraBound || isEnabledForItsCamera(sensor)),
);

const allRows = computed<SensorRow[]>((previous) => {
  const next = [...groupBy(listedSensors.value, rowGroupKey)].map(([key, members]) => toRow(key, members)).sort((a, b) => a.label.localeCompare(b.label));

  return keepUnchangedItems(previous, next, rowKey);
});

const rows = computed<SensorRow[]>((previous) => {
  const query = searchQuery.value.toLowerCase().trim();

  const next = allRows.value
    .filter((row) => rowSensors(row).some((sensor) => !hiddenTypes.value.has(sensor.type)))
    .filter((row) => !query || row.searchText.includes(query));

  return keepUnchangedItems(previous, next, rowKey);
});

const isScanning = computed(() => sensorsSocket.isScanning.value);
const showHidden = computed(() => sensorsSocket.showHidden.value);
const hiddenCount = computed(() => sensorsSocket.hiddenCount.value);

const hasSensors = computed(() => sensors.value.length > 0 || (isAdmin.value && (sensorsSocket.sortedSensors.value.length > 0 || hiddenCount.value > 0)));

const discoveredRows = computed<DiscoveredRow[]>((previous) => {
  const query = searchQuery.value.toLowerCase().trim();
  const next = [...groupBy(sensorsSocket.sortedSensors.value, (item) => (item.device ? `${item.pluginId}:device:${item.device.id}` : discoveredKey(item)))]
    .map(([key, items]) => discoveredRow(key, items))
    .filter((row) => !query || row.searchText.includes(query));
  return keepUnchangedItems(previous, next, (row) => row.key);
});

const discoveredFilteredOut = computed(() => !discoveredRows.value.length && sensorsSocket.sortedSensors.value.length > 0);
const discoveredEmptyText = computed(() => {
  if (isScanning.value) return t('views.sensors.scanning');
  return discoveredFilteredOut.value ? t('views.sensors.no_matches') : t('views.sensors.no_discovered');
});

const { selectionMode, selectedIds, selectedItems, allSelected, bulkBusy, enterSelectionMode, exitSelectionMode, toggleSelectAll, toggleSelection } = useCardSelection(
  () => rows.value,
  rowKey,
);

const {
  selectionMode: discoveredSelectionMode,
  selectedIds: discoveredSelectedIds,
  selectedItems: discoveredSelectedItems,
  allSelected: discoveredAllSelected,
  bulkBusy: discoveredBulkBusy,
  enterSelectionMode: enterDiscoveredSelectionMode,
  exitSelectionMode: exitDiscoveredSelectionMode,
  toggleSelectAll: toggleDiscoveredSelectAll,
  toggleSelection: toggleDiscoveredSelection,
} = useCardSelection(() => discoveredRows.value.flatMap((row) => row.items), discoveredKey);

const selecting = computed(() => selectionMode.value || discoveredSelectionMode.value);

const pageRef = useTemplateRef<HTMLElement>('pageRef');

const entryMenu = useEntryMenu(pageRef, {
  selector: '[data-member], .p-datatable-tbody > tr:not(.p-datatable-row-expansion)',
  enabled: () => !selecting.value,
  items: sensorMenuItems,
  preview: (entry) => sensorPreview(liveOf(entrySensors(entry))),
  previewAbove: true,
});
const everythingSelected = computed(() => (allSelected.value || !rows.value.length) && (discoveredAllSelected.value || !discoveredRows.value.length));

const deletableSelected = computed(() => selectedItems.value.flatMap(rowSensors).filter(canDelete));
const groupableSelected = computed(() => {
  const members = selectedItems.value.flatMap(rowSensors);
  return members.every((sensor) => sensor.virtual) ? members : [];
});

function rowKey(row: SensorRow): string {
  return row.key;
}

function rowSensors(row: SensorRow): TransformedSensor[] {
  return row.members.length ? row.members : [row.sensor];
}

function rowGroupKey(sensor: TransformedSensor): string {
  if (sensor.device) return `device:${sensor.device.id}`;
  if (sensor.boundCameraId) return `cameras:${sensor.pluginId}:${sensor.type}:${sensor.name}`;
  return sensor.id;
}

function toRow(key: string, members: TransformedSensor[]): SensorRow {
  if (members.length === 1) return sensorRow(members[0]);
  return members[0].device ? deviceRow(key, members) : cameraGroupRow(key, members);
}

function isCameraGroup(row: SensorRow): boolean {
  return !row.device && row.members.length > 0;
}

function iconSensor(row: SensorRow): TransformedSensor {
  return isCameraGroup(row) ? (row.members.find(isActive) ?? row.sensor) : row.sensor;
}

function memberLabel(row: SensorRow, member: TransformedSensor): string {
  return row.device ? member.shortName : cameraNames(member.assignedCameraIds);
}

function memberDetail(row: SensorRow, member: TransformedSensor): string {
  if (member.id === row.battery?.id) return sensorReading(row.battery) ?? sensorTypeLabel(member.type);
  if (row.device) return sensorTypeLabel(member.type);
  return member.displayName === member.name ? '' : member.displayName;
}

function groupBy<T>(list: T[], key: (entry: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const entry of list) {
    const group = groups.get(key(entry));
    if (group) group.push(entry);
    else groups.set(key(entry), [entry]);
  }
  return groups;
}

function toggleType(type: SensorType) {
  const hidden = uiSettings.value.sensors.hiddenTypes;
  uiSettings.value.sensors.hiddenTypes = hidden.includes(type) ? hidden.filter((entry) => entry !== type) : [...hidden, type];
}

function sensorTypeLabel(type: string): string {
  return t(`components.camera_options.sensor_type_${type}`);
}

function cameraNames(cameraIds: string[]): string {
  return cameraIds
    .map((id) => cameraById.value.get(id)?.name)
    .filter(Boolean)
    .join(', ');
}

function searchText(values: string[]): string {
  return values.join('\n').toLowerCase();
}

function sensorRow(sensor: TransformedSensor): SensorRow {
  const state = sensorState(sensor);
  const label = sensor.displayName || sensor.name;
  const typeLabel = sensorTypeLabel(sensor.type);
  const nativeLabel = sensor.address ?? sensor.nativeId ?? '';
  const pluginLabel = pluginLabelOf(sensor);
  const assignedLabel = cameraNames(sensor.assignedCameraIds);
  const roomLabel = roomName(sensor.room);
  return {
    key: sensor.id,
    sensor,
    members: [],
    label,
    exposure: exposureOf([sensor]),
    typeLabel,
    nativeLabel,
    roomLabel,
    pluginLabel,
    assignedLabel,
    cameraCount: sensor.assignedCameraIds.length,
    partlyAssigned: false,
    searchText: searchText([label, typeLabel, nativeLabel, roomLabel, pluginLabel, assignedLabel]),
    state,
    stateLabel: stateLabel(state, sensor),
    stateColor: STATE_COLORS[state],
  };
}

function exposureOf(members: TransformedSensor[]): Exposure {
  const exposed = members.filter((member) => member.exposed).length;
  if (exposed === members.length) return 'all';
  return exposed ? 'some' : 'none';
}

function roomName(room: string | undefined): string {
  if (!room) return '';
  return room === 'Default' ? t('components.form.label.room_default') : room;
}

function pluginLabelOf(sensor: TransformedSensor): string {
  return sensor.virtual ? t('views.sensors.owner_virtual') : sensor.pluginName;
}

function worstState(members: TransformedSensor[]): SensorState {
  const states = members.map(sensorState);
  return STATE_SEVERITY.find((candidate) => states.includes(candidate)) ?? 'connected';
}

function deviceRow(key: string, members: TransformedSensor[]): SensorRow {
  const sensor = members.find((member) => member.primary) ?? members[0];
  const state = worstState(members);
  const label = sensor.device?.name ?? sensor.displayName;
  const typeLabel = t('views.sensors.device_sensors', { count: members.length });
  const cameraIds = [...new Set(members.flatMap((member) => member.assignedCameraIds))];
  const assignedLabel = cameraNames(cameraIds);
  const battery = members.find((member) => member.type === SensorType.Battery);
  return {
    key,
    sensor,
    device: sensor.device,
    members,
    battery: battery && liveSensorById.value.get(battery.id),
    label,
    exposure: exposureOf(members),
    typeLabel,
    nativeLabel: '',
    roomLabel: roomName(sensor.room),
    pluginLabel: pluginLabelOf(sensor),
    assignedLabel,
    cameraCount: cameraIds.length,
    partlyAssigned: members.some((member) => member.assignedCameraIds.length < cameraIds.length),
    searchText: searchText([
      label,
      typeLabel,
      roomName(sensor.room),
      sensor.pluginName,
      assignedLabel,
      ...members.flatMap((member) => [member.shortName, sensorTypeLabel(member.type)]),
    ]),
    state,
    stateLabel: stateLabel(state, sensor),
    stateColor: STATE_COLORS[state],
  };
}

function cameraGroupRow(key: string, members: TransformedSensor[]): SensorRow {
  const sorted = [...members].sort((a, b) => cameraNames(a.assignedCameraIds).localeCompare(cameraNames(b.assignedCameraIds)));
  const sensor = sorted[0];
  const state = worstState(sorted);
  const affected = sorted.filter((member) => sensorState(member) === state).length;
  const typeLabel = sensorTypeLabel(sensor.type);
  const pluginLabel = pluginLabelOf(sensor);
  const rooms = new Set(sorted.map((member) => roomName(member.room)));
  return {
    key,
    sensor,
    members: sorted,
    label: sensor.name,
    exposure: exposureOf(sorted),
    typeLabel,
    nativeLabel: '',
    roomLabel: rooms.size === 1 ? [...rooms][0] : '',
    pluginLabel,
    assignedLabel: t('views.sensors.camera_count', { count: sorted.length }, sorted.length),
    cameraCount: sorted.length,
    partlyAssigned: false,
    searchText: searchText([sensor.name, typeLabel, pluginLabel, ...rooms, ...sorted.flatMap((member) => [member.displayName, cameraNames(member.assignedCameraIds)])]),
    state,
    stateLabel:
      affected < sorted.length ? t('views.sensors.group_state', { state: stateLabel(state, sensor), count: affected, total: sorted.length }) : stateLabel(state, sensor),
    stateColor: STATE_COLORS[state],
  };
}

function discoveredRow(key: string, items: DiscoveredSensorListItem[]): DiscoveredRow {
  const item = items.find((entry) => entry.primary) ?? items[0];
  const device = items.length > 1 ? item.device : undefined;
  const name = device?.name ?? item.name;
  const typeLabel = device ? t('views.sensors.device_sensors', { count: items.length }) : sensorTypeLabel(item.type);
  return {
    key,
    item,
    items,
    name,
    detail: device ? (device.model ?? device.id) : (item.address ?? item.id),
    typeLabel,
    room: item.room ?? '',
    pluginName: item.pluginName,
    hidden: items.every((entry) => sensorsSocket.isHidden(entry)),
    searchText: searchText([name, typeLabel, item.pluginName, item.room ?? '', ...items.flatMap((entry) => [entry.name, entry.id])]),
  };
}

function toggleKey(keys: Record<string, boolean>, key: string): Record<string, boolean> {
  const { [key]: open, ...rest } = keys;
  return open ? rest : { ...rest, [key]: true };
}

function discoveredKey(item: DiscoveredSensorListItem): string {
  return `${item.pluginId}:${item.id}`;
}

function isCameraDisabled(sensor: TransformedSensor): boolean {
  return !!sensor.boundCameraId && cameraById.value.get(sensor.boundCameraId)?.disabled === true;
}

function isEnabledForItsCamera(sensor: TransformedSensor): boolean {
  if (!sensor.boundCameraId) return true;
  const camera = cameraById.value.get(sensor.boundCameraId);
  if (!camera) return false;
  return sensorProvidedForCamera(sensor, camera);
}

function isConnected(sensor: TransformedSensor): boolean {
  return liveSensorById.value.get(sensor.id)?.connected.value ?? sensor.connected;
}

function sensorState(sensor: TransformedSensor): SensorState {
  if (!isConnected(sensor)) return 'disconnected';
  const live = liveSensorById.value.get(sensor.id);
  const sourceState = live ? live.sourceState.value : sensor.sourceState;
  if (sourceState === 'removed') return 'removed';
  if (sourceState === 'unavailable') return 'unavailable';
  return 'connected';
}

function stateLabel(state: SensorState, sensor: TransformedSensor): string {
  switch (state) {
    case 'disconnected':
      return t('views.sensors.disconnected');
    case 'unavailable':
      return t('views.sensors.state_unavailable');
    case 'removed':
      return t('views.sensors.state_removed', { plugin: sensor.pluginName });
    default:
      return t('views.sensors.connected');
  }
}

function toggleSelecting(open: boolean) {
  if (!open) {
    stopSelecting();
    return;
  }
  enterSelectionMode();
  enterDiscoveredSelectionMode();
}

function stopSelecting() {
  exitSelectionMode();
  exitDiscoveredSelectionMode();
}

function selectEverything() {
  if (!everythingSelected.value) toggleSelectEverything();
}

function toggleSelectEverything() {
  if (everythingSelected.value) {
    selectedIds.value = new Set();
    discoveredSelectedIds.value = new Set();
    return;
  }
  if (!allSelected.value) toggleSelectAll();
  if (!discoveredAllSelected.value) toggleDiscoveredSelectAll();
}

function discoveredRowClass(row: DiscoveredRow): string | undefined {
  return row.hidden ? 'opacity-50' : undefined;
}

function isDiscoveredRowSelected(row: DiscoveredRow): boolean {
  return row.items.every((item) => discoveredSelectedIds.value.has(discoveredKey(item)));
}

function toggleDiscoveredRow(row: DiscoveredRow) {
  const selected = isDiscoveredRowSelected(row);
  for (const item of row.items) {
    if (discoveredSelectedIds.value.has(discoveredKey(item)) === selected) toggleDiscoveredSelection(discoveredKey(item));
  }
}

function selectDiscoveredRow(row: DiscoveredRow) {
  toggleSelecting(true);
  toggleDiscoveredRow(row);
}

function handleDiscoveredRowClick(row: DiscoveredRow, event?: Event) {
  if (!discoveredSelectionMode.value && isSelectClick(event)) {
    selectDiscoveredRow(row);
    return;
  }
  if (discoveredSelectionMode.value) {
    toggleDiscoveredRow(row);
    return;
  }
  if (!row.hidden) adoptRow(row);
}

function adoptRow(row: DiscoveredRow) {
  if (row.items.length > 1) confirmAdoptDevice(row);
  else confirmAdopt(row.item);
}

function handleDiscoveredItemClick(item: DiscoveredSensorListItem) {
  if (discoveredSelectionMode.value) {
    toggleDiscoveredSelection(discoveredKey(item));
    return;
  }
  if (sensorsSocket.isHidden(item)) return;
  confirmAdopt(item);
}

async function setHidden(items: DiscoveredSensorListItem[], hidden: boolean) {
  const result = hidden ? await sensorsSocket.unhideSensors(items) : await sensorsSocket.hideSensors(items);
  if (!result.success) {
    toast.add({ severity: 'error', summary: t('views.sensors.hide'), detail: result.error, life: 3000 });
  }
}

async function hideSelected() {
  const targets = [...discoveredSelectedItems.value];
  discoveredBulkBusy.value = true;
  try {
    const result = await sensorsSocket.hideSensors(targets);
    if (!result.success) {
      toast.add({ severity: 'error', summary: t('views.sensors.hide_selected'), detail: result.error, life: 3000 });
      return;
    }
    stopSelecting();
    toast.add({ severity: 'success', detail: t('views.sensors.hide_selected_done', { count: targets.length }), life: 5000 });
  } finally {
    discoveredBulkBusy.value = false;
  }
}

function confirmAdopt(item: DiscoveredSensorListItem) {
  dialog.openComponentDialog<SensorAdoptProps>(SensorAdoptDialog, {
    data: {
      title: t('views.sensors.adopt_title'),
      confirmText: t('components.form.button.add'),
      loading: isAdopting,
      contentProps: { items: [item], name: item.name, pluginName: item.pluginName, cameraOptions: cameraOptions.value },
    },
    onConfirm: async (settings: AdoptSensorSettings) => {
      isAdopting.value = true;
      try {
        const result = await sensorsSocket.adoptSensor(item, settings);
        if (!result.success) {
          toast.add({ severity: 'error', summary: t('views.sensors.adopt_title'), detail: result.error, life: 3000 });
          return;
        }
        await queryClient.refetchQueries({ queryKey: ['sensorsList'] });
        toast.add({ severity: 'success', detail: t('views.sensors.adopted', { name: item.name }), life: 3000 });
      } finally {
        isAdopting.value = false;
      }
    },
  });
}

async function handleRescan() {
  const result = await sensorsSocket.forceRescan();
  if (!result.success) {
    toast.add({ severity: 'error', summary: t('views.sensors.rescan'), detail: result.error, life: 3000 });
  }
}

function isActive(sensor: TransformedSensor): boolean {
  return sensorActive(sensor.type, readerOf(sensor));
}

function activeStyle(sensor: TransformedSensor): Record<string, string> | undefined {
  return isActive(sensor) ? sensorReadTone(sensor.type, readerOf(sensor)) : undefined;
}

function readerOf(sensor: TransformedSensor): (property: string) => unknown {
  const live = liveSensorById.value.get(sensor.id);
  return (property) => (live ? live.getProperty(property) : (sensor.properties as Record<string, unknown> | undefined)?.[property]);
}

function batteryLow(battery: ReactiveSensor): boolean {
  return battery.getProperty(BatteryProperty.Low) === true;
}

function canDelete(sensor: TransformedSensor): boolean {
  return sensor.virtual || !sensor.assignmentLocked || !isConnected(sensor);
}

function canDeleteRow(row: SensorRow): boolean {
  return rowSensors(row).every(canDelete);
}

function deleteTooltip(row: SensorRow): string {
  if (row.device) return t('views.sensors.delete_device');
  if (!canDeleteRow(row)) return t('views.sensors.delete_camera_bound');
  return isCameraGroup(row) ? t('views.sensors.delete_camera_group') : t('views.sensors.delete');
}

function selectRow(row: SensorRow) {
  toggleSelecting(true);
  toggleSelection(row.key);
}

function handleRowClick(row: SensorRow, event?: Event) {
  if (!selectionMode.value && isAdmin.value && isSelectClick(event)) {
    selectRow(row);
    return;
  }
  if (selectionMode.value) {
    toggleSelection(row.key);
    return;
  }
  if (row.members.length) {
    expandedRows.value = toggleKey(expandedRows.value, row.key);
    return;
  }
  if (isAdmin.value) editRow(row);
}

function editRow(row: SensorRow) {
  if (row.device) openDeviceDialog(row.device, row);
  else openSensorDialog(row.sensor, row.sensor.device);
}

function entryMember(entry: HTMLElement): TransformedSensor | undefined {
  return rows.value.flatMap((row) => row.members).find((sensor) => sensor.id === entry.dataset.member);
}

function entryRow(entry: HTMLElement): SensorRow | undefined {
  const key = entry.querySelector<HTMLElement>('[data-row-key]')?.dataset.rowKey;
  return rows.value.find((item) => item.key === key);
}

function entrySensors(entry: HTMLElement): TransformedSensor[] {
  if (entry.dataset.member) return [entryMember(entry)].filter((sensor) => sensor !== undefined);
  const row = entryRow(entry);
  return row ? rowSensors(row) : [];
}

function liveOf(sensors: TransformedSensor[]): ReactiveSensor[] {
  return sensors.flatMap((sensor) => liveSensors.value.find((live) => live.id === sensor.id) ?? []);
}

function sensorMenuItems(entry: HTMLElement): MenuItem[] {
  if (entry.dataset.member) {
    const member = entryMember(entry);
    return member ? memberMenuItems(member) : [];
  }
  const row = entryRow(entry);
  if (row) return rowMenuItems(row);
  const foundKey = entry.querySelector<HTMLElement>('[data-discovered-key]')?.dataset.discoveredKey;
  const found = discoveredRows.value.find((item) => item.key === foundKey);
  return found ? discoveredMenuItems(found) : [];
}

function rowMenuItems(row: SensorRow): MenuItem[] {
  const deletable = canDeleteRow(row);
  return [
    { key: 'history', label: t('views.sensors.history'), icon: HistoryIcon, hide: row.members.length > 0, onClick: () => openHistoryDialog(row.sensor) },
    { key: 'edit', label: t('components.form.button.edit'), icon: PencilIcon, hide: !isAdmin.value || isCameraGroup(row), onClick: () => editRow(row) },
    openPluginItem(row.sensor.virtual ? undefined : row.sensor.pluginName),
    { key: 'select', label: t('components.form.button.select'), icon: CheckCircleIcon, hide: !isAdmin.value, onClick: () => selectRow(row) },
    {
      key: 'delete',
      label: deletable ? deleteTooltip(row) : t('views.sensors.delete'),
      icon: TrashIcon,
      hide: !isAdmin.value,
      disabled: !deletable,
      buttonProps: { severity: 'danger' },
      onClick: () => confirmDeleteRow(row),
    },
  ];
}

function memberMenuItems(sensor: TransformedSensor): MenuItem[] {
  return [
    { key: 'history', label: t('views.sensors.history'), icon: HistoryIcon, onClick: () => openHistoryDialog(sensor) },
    { key: 'edit', label: t('components.form.button.edit'), icon: PencilIcon, hide: !isAdmin.value, onClick: () => openSensorDialog(sensor) },
    {
      key: 'delete',
      label: t('views.sensors.delete'),
      icon: TrashIcon,
      hide: !isAdmin.value,
      disabled: !canDelete(sensor),
      buttonProps: { severity: 'danger' },
      onClick: () => confirmDelete(sensor),
    },
  ];
}

function openPluginItem(pluginName: string | undefined): MenuItem {
  return { key: 'plugin', label: t('components.entry_menu.open_plugin'), icon: PluginIcon, hide: !pluginName || !isAdmin.value, to: `/plugins/${pluginName}` };
}

function discoveredMenuItems(row: DiscoveredRow): MenuItem[] {
  return [
    { key: 'adopt', label: t('components.form.button.add'), icon: AdoptIcon, hide: row.hidden, onClick: () => adoptRow(row) },
    openPluginItem(row.pluginName),
    {
      key: 'hide',
      label: row.hidden ? t('views.sensors.unhide') : t('views.sensors.hide'),
      icon: row.hidden ? EyeIcon : EyeOffIcon,
      onClick: () => setHidden(row.items, row.hidden),
    },
    { key: 'select', label: t('components.form.button.select'), icon: CheckCircleIcon, onClick: () => selectDiscoveredRow(row) },
  ];
}

function handleMemberClick(sensor: TransformedSensor) {
  if (isAdmin.value) openSensorDialog(sensor);
}

function openSensorDialog(sensor: TransformedSensor, device?: TransformedSensorDevice) {
  dialog.openComponentDialog(SensorEditDialog, {
    data: {
      title: sensor.displayName || sensor.name,
      confirmText: t('components.form.button.save'),
      contentProps: {
        sensor,
        device,
        cameraOptions: cameraOptions.value,
        devices: virtualDevices.value,
      },
    },
    onConfirm: async (result: SensorEditResult | null) => {
      if (!result) return;
      const { displayName, newDeviceName, ...rest } = result;
      if (device) await patchSensorDevice({ id: device.id, data: { displayName } });
      await patchSensor({ id: sensor.id, data: device ? rest : { displayName, ...rest } });
      if (newDeviceName) await createSensorDevice({ data: { name: newDeviceName, sensorIds: [sensor.id] } });
    },
  });
}

function openDeviceDialog(device: TransformedSensorDevice, row: SensorRow) {
  dialog.openComponentDialog(SensorDeviceEditDialog, {
    data: {
      title: row.label,
      confirmText: t('components.form.button.save'),
      contentProps: {
        device,
        sensors: row.members,
        pluginName: row.pluginLabel,
      },
    },
    onConfirm: async (result: SensorDeviceEditResult | null) => {
      if (!result) return;
      await patchSensorDevice({ id: device.id, data: result });
    },
  });
}

function openHistoryDialog(sensor: TransformedSensor) {
  openSensorHistory({ id: sensor.id, name: sensor.displayName || sensor.name, type: String(sensor.type), propertySpecs: sensor.propertySpecs });
}

function confirmDeleteSensors(targets: TransformedSensor[]) {
  dialog.openTextDialog({
    data: {
      title: t('components.dialog.title.confirm'),
      contentText: t('views.sensors.delete_selected_confirm', { count: targets.length }),
      confirmText: t('components.form.button.remove'),
      confirmButtonProps: {
        severity: 'danger',
      },
    },
    onConfirm: async () => {
      bulkBusy.value = true;
      try {
        const { skipped } = await bulkDeleteSensors({ ids: targets.map((sensor) => sensor.id) });
        const failed = targets.filter((sensor) => skipped.includes(sensor.id)).map((sensor) => sensor.displayName || sensor.name);
        stopSelecting();
        reportBulk(targets.length - failed.length, failed, 'views.sensors.delete_selected_done');
      } finally {
        bulkBusy.value = false;
      }
    },
  });
}

function confirmBulkAdopt() {
  const targets = [...discoveredSelectedItems.value];
  dialog.openTextDialog({
    data: {
      title: t('views.sensors.adopt_title'),
      contentText: t('views.sensors.adopt_selected_confirm', { count: targets.length }),
      confirmText: t('components.form.button.add'),
    },
    onConfirm: () => adoptItems(targets),
  });
}

function confirmAdoptDevice(row: DiscoveredRow) {
  dialog.openComponentDialog<SensorAdoptProps>(SensorAdoptDialog, {
    data: {
      title: t('views.sensors.adopt_device_title'),
      confirmText: t('components.form.button.add'),
      contentProps: { items: row.items, name: row.name, pluginName: row.pluginName, device: true, cameraOptions: [] },
    },
    onConfirm: (settings: AdoptSensorSettings) => adoptItems(row.items, settings),
  });
}

async function adoptItems(items: DiscoveredSensorListItem[], settings?: AdoptSensorSettings) {
  discoveredBulkBusy.value = true;
  try {
    const failed: string[] = [];
    for (const item of items) {
      const result = await sensorsSocket.adoptSensor(item, settings);
      if (!result.success) failed.push(item.name);
    }
    await queryClient.refetchQueries({ queryKey: ['sensorsList'] });
    stopSelecting();
    reportBulk(items.length - failed.length, failed, 'views.sensors.adopt_selected_done');
  } finally {
    discoveredBulkBusy.value = false;
  }
}

function applySourceChange(event: SensorsNamespaceEvents['sensor:source:changed']) {
  queryClient.setQueryData<TransformedSensor[]>(['sensorsList'], (list) =>
    list?.map((sensor) => (sensor.id === event.sensorId ? { ...sensor, sourceState: event.sourceState, address: event.address } : sensor)),
  );
}

function openCreateDialog() {
  dialog.openComponentDialog(VirtualSensorCreateDialog, {
    data: {
      title: t('views.sensors.create_virtual'),
      confirmText: t('components.form.button.save'),
      loading: isCreating,
      contentProps: { devices: virtualDevices.value },
    },
    onConfirm: async (result: VirtualSensorCreateResult | null) => {
      if (!result) return;
      const { device, ...data } = result;
      const sensor = await createVirtualSensor({ data: { ...data, deviceId: device.deviceId ?? undefined } });
      if (device.newName) await createSensorDevice({ data: { name: device.newName.trim(), sensorIds: [sensor.id] } });
    },
  });
}

function openGroupDialog() {
  const members = groupableSelected.value;
  dialog.openComponentDialog(SensorGroupDialog, {
    data: {
      title: t('views.sensors.group_selected'),
      confirmText: t('components.form.button.save'),
      contentProps: { devices: virtualDevices.value },
    },
    onConfirm: async (choice: VirtualDeviceChoice | null) => {
      if (!choice) return;
      if (choice.newName) await createSensorDevice({ data: { name: choice.newName.trim(), sensorIds: members.map((sensor) => sensor.id) } });
      else for (const sensor of members) await patchSensor({ id: sensor.id, data: { deviceId: choice.deviceId } });
      toast.add({ severity: 'success', detail: t('views.sensors.group_selected_done', { count: members.length }), life: 3000 });
      stopSelecting();
    },
  });
}

function confirmDelete(sensor: TransformedSensor) {
  dialog.openTextDialog({
    data: {
      title: t('views.sensors.delete'),
      contentText: sensor.virtual ? t('views.sensors.delete_virtual_confirm') : t('views.sensors.delete_confirm'),
      confirmText: t('components.form.button.remove'),
      loading: isDeleting,
      confirmButtonProps: {
        severity: 'danger',
      },
    },
    onConfirm: async () => {
      await deleteSensor({ id: sensor.id });
    },
  });
}

function confirmDeleteRow(row: SensorRow) {
  if (row.device) confirmDeleteDevice(row.device, row.members);
  else if (isCameraGroup(row)) confirmDeleteSensors(row.members);
  else confirmDelete(row.sensor);
}

function confirmDeleteDevice(device: TransformedSensorDevice, members: TransformedSensor[]) {
  dialog.openTextDialog({
    data: {
      title: t('views.sensors.delete_device'),
      contentText: t(members.every((member) => member.virtual) ? 'views.sensors.delete_virtual_device_confirm' : 'views.sensors.delete_device_confirm', {
        names: members.map((member) => member.shortName).join(', '),
      }),
      confirmText: t('components.form.button.remove'),
      loading: isDeletingDevice,
      confirmButtonProps: {
        severity: 'danger',
      },
    },
    onConfirm: async () => {
      await deleteSensorDevice({ id: device.id });
    },
  });
}

onMounted(() => {
  if (!isAdmin.value) return;
  sensorsSocket.connect();
  stopSourceChanged = sensorsSocket.onSourceChanged(applySourceChange);
});

onUnmounted(() => {
  stopSourceChanged?.();
  if (isAdmin.value) sensorsSocket.unsubscribe();
});
</script>

<style scoped>
:deep(tr) {
  cursor: pointer !important;
}

:deep(.cui-col-center .p-datatable-column-header-content) {
  justify-content: center;
}
</style>
