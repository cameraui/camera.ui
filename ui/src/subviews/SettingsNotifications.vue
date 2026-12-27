<template>
  <div>
    <div class="flex flex-col w-full gap-6">
      <div>
        <span class="card-title">{{ $t('views.settings.notifications.general') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.notifications.general_info') }}</span>

              <Message v-if="browserPermission === 'prompt'" severity="warn" size="small">
                {{ $t('views.settings.notifications.browser_permission_prompt') }}
                <button type="button" class="underline cursor-pointer" @click="onToggleWebPush(true)">
                  {{ $t('views.settings.notifications.browser_permission_allow') }}
                </button>
              </Message>
              <Message v-else-if="browserPermission === 'denied'" severity="warn" size="small">
                {{ $t('views.settings.notifications.browser_permission_denied') }}
              </Message>
              <Message v-else-if="permissionStates.notifications === 'denied' && (isCapacitor || isElectronApp)" severity="warn" size="small">
                {{ $t('views.settings.notifications.os_permission_denied') }}
                <RouterLink to="/settings/permissions" class="underline">{{ $t('views.settings.notifications.os_permission_link') }}</RouterLink>
              </Message>

              <div v-if="settingsLoading && !draft" class="flex items-center justify-center py-8">
                <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
              </div>

              <div v-else-if="draft" class="flex flex-col gap-2">
                <CuiToggleRow :label="$t('views.settings.notifications.enable')" :hint="$t('views.settings.notifications.enable_info')">
                  <ToggleSwitch :model-value="draft.enabled" :loading="enabling" @update:model-value="onToggleEnabled" />
                </CuiToggleRow>

                <CuiToggleRow
                  v-if="isCapacitor && draft.enabled && isDirectServer"
                  :label="$t('views.settings.notifications.this_device')"
                  :hint="$t('views.settings.notifications.this_device_direct')"
                >
                  <Button class="cui-button-small" :label="$t('views.settings.notifications.cloud_sign_in')" @click="bounceToCloudFrontend" />
                </CuiToggleRow>

                <CuiToggleRow v-else-if="isCapacitor && draft.enabled && instanceStore.isHomeActive" :label="$t('views.settings.notifications.this_device')">
                  <template #hint>
                    <Message :severity="deviceSynced ? 'secondary' : 'warn'" variant="simple" size="small" class="cui-input-switch-hint">
                      {{ thisDeviceText }}
                    </Message>
                  </template>
                  <Button
                    :severity="deviceSynced ? 'secondary' : undefined"
                    :loading="syncing"
                    class="cui-button-small"
                    :label="deviceSynced ? $t('views.settings.notifications.resync') : $t('views.settings.notifications.sync')"
                    @click="onSyncDevice"
                  />
                </CuiToggleRow>

                <CuiToggleRow
                  v-else-if="isElectronApp && draft.enabled"
                  :label="$t('views.settings.notifications.this_device')"
                  :hint="$t('views.settings.notifications.this_device_desktop')"
                >
                  <ToggleSwitch :model-value="desktopEnabled" :loading="desktopLoading" @update:model-value="onToggleDesktop" />
                </CuiToggleRow>

                <CuiToggleRow
                  v-else-if="!isCapacitor && draft.enabled && instanceStore.isHomeActive"
                  :label="$t('views.settings.notifications.this_device')"
                  :hint="webPushHint"
                >
                  <ToggleSwitch
                    v-if="!webPushSupport || webPushSupport === 'supported'"
                    :model-value="webPushOn"
                    :loading="webPushLoading || !webPushSupport"
                    :disabled="permissionStates.notifications === 'denied'"
                    @update:model-value="onToggleWebPush"
                  />
                </CuiToggleRow>

                <CuiToggleRow
                  v-if="isCapacitor && draft.enabled && muteActions !== undefined"
                  :label="$t('views.settings.notifications.mute_actions')"
                  :hint="$t('views.settings.notifications.mute_actions_info')"
                >
                  <ToggleSwitch :model-value="muteActions" :loading="patchingThisDevice" @update:model-value="onToggleMuteActions" />
                </CuiToggleRow>

                <div v-if="draft.enabled" class="flex flex-col gap-2">
                  <CuiToggleRow :label="$t('views.settings.notifications.quiet_hours')" :hint="$t('views.settings.notifications.quiet_hours_info')">
                    <ToggleSwitch :model-value="!!draft.quietHours" @update:model-value="toggleQuietHours" />
                  </CuiToggleRow>

                  <div v-if="draft.quietHours" class="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-2">
                    <div class="flex flex-col field-gap">
                      <label for="qh-from" class="cui-label">{{ $t('views.settings.notifications.from') }}</label>
                      <DatePicker
                        input-id="qh-from"
                        :model-value="quietHoursFrom"
                        time-only
                        show-icon
                        icon-display="input"
                        class="w-full"
                        @update:model-value="(v) => setQuietHoursTime('from', v as Date | null)"
                      />
                    </div>
                    <div class="flex flex-col field-gap">
                      <label for="qh-to" class="cui-label">{{ $t('views.settings.notifications.to') }}</label>
                      <DatePicker
                        input-id="qh-to"
                        :model-value="quietHoursTo"
                        time-only
                        show-icon
                        icon-display="input"
                        class="w-full"
                        @update:model-value="(v) => setQuietHoursTime('to', v as Date | null)"
                      />
                    </div>
                    <div class="flex flex-col field-gap">
                      <label for="qh-tz" class="cui-label">{{ $t('views.settings.notifications.timezone') }}</label>
                      <InputText id="qh-tz" v-model="draft.quietHours.timezone" :placeholder="browserTz" />
                    </div>
                  </div>
                </div>
              </div>

              <div v-if="draft?.enabled" class="flex">
                <Button
                  type="button"
                  :loading="saving === 'general'"
                  :disabled="!dirty.general || !!saving"
                  class="cui-button-medium ml-auto"
                  :label="$t('components.form.button.save')"
                  @click="saveCard('general')"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <CuiEventPopupSettings v-if="showRest && isElectronApp" />

      <div v-if="showRest">
        <span class="card-title">{{ $t('views.settings.notifications.bell') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.notifications.bell_info') }}</span>

              <div class="flex flex-col gap-2">
                <CuiToggleRow
                  v-for="group in NOTIFICATION_BELL_GROUPS"
                  :key="group"
                  :label="$t(`views.notifications.filter_${group}`)"
                  :hint="$t(`views.settings.notifications.bell_groups.${group}`)"
                >
                  <ToggleSwitch :model-value="isSwitchedOn('bell', group)" @update:model-value="(v) => setSwitch('bell', group, v as boolean)" />
                </CuiToggleRow>
              </div>

              <div class="flex">
                <Button
                  type="button"
                  :loading="saving === 'bell'"
                  :disabled="!dirty.bell || !!saving"
                  class="cui-button-medium ml-auto"
                  :label="$t('components.form.button.save')"
                  @click="saveCard('bell')"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="showRest && isAdmin">
        <span class="card-title">{{ $t('views.settings.notifications.system_notifications') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.notifications.system_notifications_info') }}</span>

              <div v-if="sourcesLoading && !sources" class="flex items-center justify-center py-8">
                <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
              </div>

              <div v-else-if="!sources?.system?.length" class="text-sm text-muted text-center py-8">
                {{ $t('views.settings.notifications.no_system_types') }}
              </div>

              <CuiDataTable v-else :value="systemRows" data-key="type" striped-rows :pt="CUI_DATA_TABLE_PT">
                <Column
                  field="label"
                  :header="$t('views.settings.notifications.col_name')"
                  sortable
                  header-class="p-2 pl-4"
                  class="p-2 pl-4 w-full min-w-[180px] max-w-0"
                >
                  <template #body="{ data }">
                    <div class="flex flex-col min-w-0">
                      <span v-tooltip="data.label" class="font-bold text-color truncate w-fit max-w-full">{{ data.label }}</span>
                      <span v-if="data.description" class="text-xs text-muted truncate">{{ data.description }}</span>
                    </div>
                  </template>
                </Column>
                <Column header="" header-class="p-2 pr-4" class="p-2 pr-4 w-px whitespace-nowrap">
                  <template #body="{ data }">
                    <ToggleSwitch
                      :model-value="isSwitchedOn('systemTypes', data.type)"
                      :aria-label="data.label"
                      @update:model-value="(v) => setSwitch('systemTypes', data.type, v as boolean)"
                    />
                  </template>
                </Column>
              </CuiDataTable>

              <div class="flex">
                <Button
                  type="button"
                  :loading="saving === 'system'"
                  :disabled="!dirty.system || !!saving"
                  class="cui-button-medium ml-auto"
                  :label="$t('components.form.button.save')"
                  @click="saveCard('system')"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="showRest">
        <span class="card-title">{{ $t('views.settings.notifications.plugin_notifications') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.notifications.plugin_notifications_info') }}</span>

              <div v-if="sourcesLoading && !sources" class="flex items-center justify-center py-8">
                <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
              </div>

              <div v-else-if="!sources?.plugins?.length" class="text-sm text-muted text-center py-8">
                {{ $t('views.settings.notifications.no_plugin_sources') }}
              </div>

              <template v-else>
                <IconField v-if="pluginRows.length > uiSettings.interface.tableRows">
                  <InputIcon>
                    <i-carbon:search class="w-4 h-4" />
                  </InputIcon>
                  <InputText v-model="pluginSearch" :placeholder="$t('views.settings.notifications.plugin_search')" class="w-full" />
                </IconField>

                <CuiDataTable ref="pluginTableRef" :value="shownPluginRows" data-key="id" striped-rows :pt="CUI_DATA_TABLE_PT">
                  <template #empty>{{ $t('views.settings.notifications.no_plugin_matches') }}</template>
                  <Column
                    field="displayName"
                    :header="$t('views.settings.notifications.col_name')"
                    sortable
                    header-class="p-2 pl-4"
                    class="p-2 pl-4 w-[50%] min-w-[180px] max-w-0"
                  >
                    <template #body="{ data }">
                      <RouterLink
                        v-tooltip="data.displayName"
                        :to="`/plugins/${data.name}`"
                        :data-row-id="data.id"
                        class="cui-row-link font-bold text-color truncate block w-fit max-w-full"
                        >{{ data.displayName }}</RouterLink
                      >
                    </template>
                  </Column>
                  <Column
                    field="name"
                    :header="$t('views.settings.notifications.col_package')"
                    sortable
                    header-class="p-2 whitespace-nowrap"
                    class="p-2 w-[50%] min-w-[160px] max-w-0"
                  >
                    <template #body="{ data }">
                      <span v-tooltip="data.name" class="text-xs text-muted truncate font-mono block w-fit max-w-full">{{ data.name }}</span>
                    </template>
                  </Column>
                  <Column header="" header-class="p-2 pr-4" class="p-2 pr-4 w-px whitespace-nowrap">
                    <template #body="{ data }">
                      <ToggleSwitch
                        :model-value="isSwitchedOn('sources', data.id)"
                        :aria-label="data.displayName"
                        @update:model-value="(v) => setSwitch('sources', data.id, v as boolean)"
                      />
                    </template>
                  </Column>
                </CuiDataTable>
              </template>

              <div class="flex">
                <Button
                  type="button"
                  :loading="saving === 'plugins'"
                  :disabled="!dirty.plugins || !!saving"
                  class="cui-button-medium ml-auto"
                  :label="$t('components.form.button.save')"
                  @click="saveCard('plugins')"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="showRest" ref="sensorCardRef">
        <span class="card-title">{{ $t('views.settings.notifications.sensor_notifications') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.notifications.sensor_notifications_info') }}</span>

              <div v-if="sourcesLoading && !sources" class="flex items-center justify-center py-8">
                <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
              </div>

              <div v-else-if="!sensorRows.length" class="text-sm text-muted text-center py-8">
                {{ $t('views.settings.notifications.no_sensor_sources') }}
              </div>

              <template v-else>
                <IconField v-if="sensorRows.length > uiSettings.interface.tableRows">
                  <InputIcon>
                    <i-carbon:search class="w-4 h-4" />
                  </InputIcon>
                  <InputText v-model="sensorSearch" :placeholder="$t('views.settings.notifications.sensor_search')" class="w-full" />
                </IconField>

                <CuiDataTable ref="sensorTableRef" :value="shownSensorRows" data-key="id" striped-rows :pt="CUI_DATA_TABLE_PT">
                  <template #empty>{{ $t('views.settings.notifications.no_sensor_matches') }}</template>
                  <Column
                    field="name"
                    :header="$t('views.settings.notifications.col_name')"
                    sortable
                    header-class="p-2 pl-4"
                    class="p-2 pl-4 w-[40%] min-w-[180px] max-w-0"
                  >
                    <template #body="{ data }">
                      <div class="flex items-center gap-2 min-w-0">
                        <component :is="sensorTypeIcon(data.type)" class="w-5 h-5 shrink-0 text-muted" />
                        <span v-tooltip="data.name" :data-row-id="data.id" class="font-bold text-color truncate w-fit max-w-full">{{ data.name }}</span>
                      </div>
                    </template>
                  </Column>
                  <Column field="address" :header="$t('views.sensors.native_id')" sortable header-class="p-2 whitespace-nowrap" class="p-2 w-[28%] min-w-[160px] max-w-0">
                    <template #body="{ data }">
                      <span v-if="data.address" v-tooltip="data.address" class="text-xs text-muted truncate font-mono block w-fit max-w-full">{{ data.address }}</span>
                      <span v-else class="text-xs text-muted">—</span>
                    </template>
                  </Column>
                  <Column field="typeLabel" :header="$t('views.sensors.type')" sortable header-class="p-2 whitespace-nowrap" class="p-2 whitespace-nowrap">
                    <template #body="{ data }">
                      <span class="text-xs text-muted whitespace-nowrap">{{ data.typeLabel }}</span>
                    </template>
                  </Column>
                  <Column field="roomName" :header="$t('components.form.label.room')" sortable header-class="p-2 whitespace-nowrap" class="p-2 whitespace-nowrap">
                    <template #body="{ data }">
                      <Chip v-if="data.roomName" :label="data.roomName" class="text-xs whitespace-nowrap" />
                    </template>
                  </Column>
                  <Column header="" header-class="p-2 pr-4" class="p-2 pr-4 w-px whitespace-nowrap">
                    <template #body="{ data }">
                      <RouterLink v-if="data.camera" :to="cameraPath(data.camera.name)" class="cui-row-link text-xs text-muted whitespace-nowrap">{{
                        $t('views.settings.notifications.sensor_via_camera', { camera: data.camera.name })
                      }}</RouterLink>
                      <ToggleSwitch v-else :model-value="isSensorOn(data)" :aria-label="data.name" @update:model-value="(v) => setSensor(data, v as boolean)" />
                    </template>
                  </Column>
                </CuiDataTable>
              </template>

              <div class="flex">
                <Button
                  type="button"
                  :loading="saving === 'sensors'"
                  :disabled="!dirty.sensors || !!saving"
                  class="cui-button-medium ml-auto"
                  :label="$t('components.form.button.save')"
                  @click="saveCard('sensors')"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="showRest">
        <span class="card-title">{{ $t('views.settings.notifications.devices') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.notifications.devices_info') }}</span>

              <div v-if="devicesLoading && !devices" class="flex items-center justify-center py-8">
                <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
              </div>

              <div v-else-if="!devices?.length" class="text-sm text-muted text-center py-8">
                {{ $t('views.settings.notifications.no_devices') }}
              </div>

              <CuiDataTable v-else ref="devicesTableRef" :value="devices" striped-rows :pt="CUI_DATA_TABLE_PT">
                <Column field="name" sortable :header="$t('views.settings.notifications.col_name')" header-class="p-2 pl-4" class="p-2 pl-4">
                  <template #body="{ data }">
                    <InputText
                      :model-value="deviceEdits[data.id]?.name ?? data.name"
                      class="w-full max-w-xs min-w-[150px]"
                      @update:model-value="(v) => editDevice(data.id, { name: v ?? '' })"
                      @blur="dropEmptyName(data.id)"
                      @pointerdown="claimPress"
                      @contextmenu.stop
                    />
                  </template>
                </Column>
                <Column
                  field="pluginName"
                  sortable
                  :header="$t('views.settings.notifications.col_plugin')"
                  header-class="p-2 whitespace-nowrap"
                  class="p-2 whitespace-nowrap"
                >
                  <template #body="{ data }">
                    <CuiLinkChip v-if="data.pluginName === WEB_PUSH_NOTIFIER" :label="$t('views.settings.notifications.web_push')" />
                    <CuiLinkChip v-else :label="data.pluginName" :to="`/plugins/${data.pluginName}`" />
                  </template>
                </Column>
                <Column field="active" header-class="p-2" class="p-2 w-px whitespace-nowrap">
                  <template #body="{ data }">
                    <ToggleSwitch
                      :model-value="deviceEdits[data.id]?.active ?? data.active"
                      :aria-label="$t('views.settings.notifications.col_active')"
                      @update:model-value="(v) => editDevice(data.id, { active: v as boolean })"
                    />
                  </template>
                </Column>
                <Column field="actions" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                  <template #body="{ data }">
                    <div class="cui-entry-tools justify-end" :data-row-id="data.id">
                      <CuiEntryMore :disabled="revokingId === data.id" @click="deviceMenu.openFrom" />
                    </div>
                  </template>
                </Column>
              </CuiDataTable>

              <div v-if="devices?.length" class="flex">
                <Button
                  type="button"
                  :loading="saving === 'devices'"
                  :disabled="!dirty.devices || !!saving"
                  class="cui-button-medium ml-auto"
                  :label="$t('components.form.button.save')"
                  @click="saveDevices"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { isEqual } from '@camera.ui/common/utils';
import { NOTIFICATION_BELL_GROUPS, WEB_PUSH_NOTIFIER } from '@shared/types';
import CameraIcon from '~icons/mdi/cctv';
import TrashIcon from '~icons/mdi/delete-outline';
import SensorIcon from '~icons/mdi/motion-sensor';
import PluginIcon from '~icons/mdi/puzzle-outline';

import { NotificationsQuery } from '@/api/routes/notifications.js';
import { cameraPath, entryRowId } from '@/common/entryMenu.js';
import { sensorTypeIcon } from '@/common/sensorDisplay.js';
import { CUI_DATA_TABLE_PT } from '@/components/CuiDataTable/types.js';
import { factsPreview } from '@/components/CuiEntryFacts/preview.js';
import { bounceToCloudFrontend, getCurrentServerId, getDirectServer } from '@/connection/index.js';
import { claimPress } from '@/utils/longPress.js';

import type { UpdateNotifierDevicePatch } from '@/api/routes/notifications.js';
import type { EntryMenuPreview } from '@/components/CuiEntryMenu/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { DBNotificationSettings, SensorNotificationSource, SystemNotificationType } from '@shared/types';

type Card = 'general' | 'bell' | 'system' | 'plugins' | 'sensors';
type SwitchField = 'bell' | 'systemTypes' | 'sources';

const CARD_FIELDS = {
  general: 'quietHours',
  bell: 'bell',
  system: 'systemTypes',
  plugins: 'sources',
  sensors: 'sensors',
} as const satisfies Record<Card, keyof DBNotificationSettings>;

const notificationsQuery = new NotificationsQuery();

const { t, te } = useI18n();
const toast = useCuiToast();
const route = useRoute();
const instanceStore = useInstanceStore();
const { uiSettings } = storeToRefs(useUiStore());
const isAdmin = hasPermission(undefined, 'admin');
const isDirectServer = getDirectServer() !== null;
const { registerForPush, forgetIfThisDevice, getSyncState, restoreMarker } = usePushRegistration();
const { isElectronApp, electron } = useElectron();
const { states: permissionStates, refresh: refreshPermissions } = usePermissions();
const {
  support: webPushSupport,
  deviceId: webPushDeviceId,
  refresh: refreshWebPush,
  enable: enableWebPush,
  disable: disableWebPush,
  dropSubscription: dropWebPushSubscription,
} = useWebPush();
const authStore = useAuthStore();

const { data: settings, isLoading: settingsLoading } = notificationsQuery.getSettingsQuery();
const { data: devices, isLoading: devicesLoading } = notificationsQuery.listDevicesQuery(() => true);
const { data: sources, isLoading: sourcesLoading } = notificationsQuery.listSourcesQuery();
const { mutate: saveSettings } = notificationsQuery.setSettingsQuery();
const { mutateAsync: saveSettingsSilent } = notificationsQuery.setSettingsQuerySilent();
const { mutate: revokeDevice } = notificationsQuery.revokeDeviceQuery();
const { mutateAsync: updateDevice } = notificationsQuery.updateDeviceQuery();
const { mutate: patchThisDevice, isPending: patchingThisDevice } = notificationsQuery.updateDeviceQuery();

const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

const draft = ref<DBNotificationSettings | null>(null);
const saving = ref<Card | 'devices' | null>(null);
const enabling = ref(false);
const deviceSynced = ref(false);
const thisDeviceId = ref<string>();
const noticesOnly = ref(false);
const syncing = ref(false);
const desktopEnabled = ref(true);
const desktopLoading = ref(false);
const webPushLoading = ref(false);
const revokingId = ref<string | null>(null);
const deviceEdits = reactive<Record<string, UpdateNotifierDevicePatch>>({});
const devicesTableRef = useTemplateRef('devicesTableRef');
const sensorCardRef = useTemplateRef<HTMLElement>('sensorCardRef');

const deviceMenu = useEntryMenu(devicesTableRef, { selector: '.p-datatable-tbody > tr', items: deviceMenuItems });
const pluginTableRef = useTemplateRef('pluginTableRef');
useEntryMenu(pluginTableRef, { selector: '.p-datatable-tbody > tr', items: pluginMenuItems, preview: pluginPreview, previewAbove: true });
const sensorTableRef = useTemplateRef('sensorTableRef');
useEntryMenu(sensorTableRef, { selector: '.p-datatable-tbody > tr', items: sensorMenuItems, preview: sensorPreview, previewAbove: true });

const muteActions = computed(() => {
  const value = devices.value?.find((device) => device.id === thisDeviceId.value)?.metadata?.muteActions;
  return typeof value === 'boolean' ? value : undefined;
});
const webPushOn = computed(
  () => !!webPushDeviceId.value && !!devices.value?.some((device) => device.id === webPushDeviceId.value && device.ownerUserId === authStore.user?._id),
);
const webPushReady = computed(() => webPushSupport.value === 'supported' && instanceStore.isHomeActive);
const browserPermission = computed(() =>
  draft.value?.enabled && webPushReady.value && permissionStates.notifications !== 'granted' ? permissionStates.notifications : undefined,
);
const thisDeviceText = computed(() => {
  if (!deviceSynced.value) return t('views.settings.notifications.this_device_unsynced');
  return t(noticesOnly.value ? 'views.settings.notifications.this_device_notices' : 'views.settings.notifications.this_device_synced');
});
const webPushHint = computed(() => {
  if (webPushSupport.value === 'home-screen') return t('views.settings.notifications.this_device_home_screen');
  if (webPushSupport.value === 'unsupported') return t('views.settings.notifications.this_device_no_push');
  return t('views.settings.notifications.this_device_browser');
});

const dirty = computed(() => {
  const changed = (card: Card) => !!draft.value && !!settings.value && !isEqual(cardValue(draft.value, card), cardValue(settings.value, card));
  return {
    general: changed('general'),
    bell: changed('bell'),
    system: changed('system'),
    plugins: changed('plugins'),
    sensors: changed('sensors'),
    devices: devicePatches.value.length > 0,
  };
});
const devicePatches = computed(() =>
  (devices.value ?? []).flatMap((device) => {
    const edit = deviceEdits[device.id];
    const patch: UpdateNotifierDevicePatch = {};
    const name = edit?.name?.trim();
    if (name && name !== device.name) patch.name = name;
    if (edit?.active !== undefined && edit.active !== device.active) patch.active = edit.active;
    return Object.keys(patch).length ? [{ deviceId: device.id, patch }] : [];
  }),
);
const sensorSearch = ref('');
const pluginSearch = ref('');

const showRest = computed(() => !!draft.value?.enabled);
const sensorRows = computed(() =>
  (sources.value?.sensors ?? [])
    .map((sensor) => ({ ...sensor, typeLabel: t(`components.camera_options.sensor_type_${sensor.type}`), roomName: sensor.room?.name ?? '' }))
    // sensors without a room come last
    .sort((a, b) => Number(!a.roomName) - Number(!b.roomName) || a.roomName.localeCompare(b.roomName) || a.name.localeCompare(b.name)),
);
const shownSensorRows = computed(() => filterRows(sensorRows.value, sensorSearch.value, (row) => [row.name, row.address, row.typeLabel, row.roomName]));
const systemRows = computed(() => (sources.value?.system ?? []).map((info) => ({ ...info, label: systemLabel(info) })));
const pluginRows = computed(() => [...(sources.value?.plugins ?? [])].sort((a, b) => a.displayName.localeCompare(b.displayName)));
const shownPluginRows = computed(() => filterRows(pluginRows.value, pluginSearch.value, (row) => [row.displayName, row.name]));
const quietHoursFrom = computed(() => parseTime(draft.value?.quietHours?.from));
const quietHoursTo = computed(() => parseTime(draft.value?.quietHours?.to));

function syncDraft(saved: DBNotificationSettings | undefined, previous: DBNotificationSettings | undefined) {
  if (!saved) return;
  const next: DBNotificationSettings = JSON.parse(JSON.stringify(saved));
  const current = draft.value;
  if (current && previous) {
    for (const card of Object.keys(CARD_FIELDS) as Card[]) {
      const field = CARD_FIELDS[card];
      if (!isEqual(cardValue(current, card), cardValue(previous, card))) Object.assign(next, { [field]: current[field] });
    }
  }
  draft.value = next;
}

function cardValue(values: DBNotificationSettings, card: Card) {
  const value = values[CARD_FIELDS[card]];
  return value && Object.keys(value).length ? value : null;
}

function saveCard(card: Card) {
  if (!draft.value || !settings.value) return;
  const field = CARD_FIELDS[card];
  saving.value = card;
  saveSettings({ settings: { ...settings.value, [field]: draft.value[field] } }, { onSettled: () => (saving.value = null) });
}

function toggleQuietHours(enabled: boolean) {
  if (!draft.value) return;
  if (enabled) {
    draft.value.quietHours = { from: '22:00', to: '07:00', timezone: browserTz };
  } else {
    delete draft.value.quietHours;
  }
}

function parseTime(value: string | undefined): Date | null {
  if (!value) return null;
  const [h, m] = value.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

function formatTime(d: Date | null): string {
  if (!d) return '00:00';
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function setQuietHoursTime(field: 'from' | 'to', value: Date | null) {
  if (!draft.value?.quietHours) return;
  draft.value.quietHours[field] = formatTime(value);
}

function isSwitchedOn(field: SwitchField, key: string): boolean {
  const switches: Record<string, boolean | undefined> | undefined = draft.value?.[field];
  return switches?.[key] !== false;
}

function setSwitch(field: SwitchField, key: string, on: boolean) {
  if (!draft.value) return;
  const switches: Record<string, boolean | undefined> = (draft.value[field] ??= {});
  if (on) {
    delete switches[key];
  } else {
    switches[key] = false;
  }
}

function filterRows<T>(rows: T[], search: string, texts: (row: T) => (string | undefined)[]): T[] {
  const query = search.trim().toLowerCase();
  if (!query) return rows;
  return rows.filter((row) => texts(row).some((text) => text?.toLowerCase().includes(query)));
}

function isSensorOn(sensor: SensorNotificationSource): boolean {
  return draft.value?.sensors?.[sensor.id] ?? sensor.defaultOn;
}

function setSensor(sensor: SensorNotificationSource, on: boolean) {
  if (!draft.value) return;
  const switches = (draft.value.sensors ??= {});
  if (on === sensor.defaultOn) {
    delete switches[sensor.id];
  } else {
    switches[sensor.id] = on;
  }
}

function systemLabel(info: SystemNotificationType): string {
  const key = `views.settings.notifications.system_types.${info.type.replaceAll('.', '_')}`;
  return te(key) ? t(key) : info.label;
}

async function onToggleEnabled(next: boolean) {
  if (!draft.value || !settings.value) return;
  enabling.value = true;
  const browserPush = next && webPushReady.value ? enableWebPush(!webPushOn.value) : undefined;
  try {
    await Promise.all([saveSettingsSilent({ settings: { ...settings.value, enabled: next } }), browserPush]);
    if (browserPush) await notificationsQuery.queryClient.invalidateQueries({ queryKey: ['notifications', 'devices'] });
  } catch (err: any) {
    toastWebPushError(err);
  } finally {
    enabling.value = false;
    if (browserPush) refreshPermissions();
  }
}

async function refreshDeviceSync() {
  const serverId = instanceStore.isHomeActive ? getCurrentServerId() : null;
  const state = serverId ? await getSyncState(serverId, devices.value) : { status: 'unknown' as const };
  deviceSynced.value = state.status === 'registered';
  thisDeviceId.value = state.status === 'registered' ? state.device?.id : undefined;
  noticesOnly.value = state.device?.metadata?.noticesOnly === true;
  if (state.status === 'registered' && state.device && serverId) await restoreMarker(serverId, state.device.id);
}

async function refreshDesktopEnabled() {
  if (!isElectronApp || !electron) return;
  try {
    desktopEnabled.value = await electron.invoke('get-desktop-notifications');
  } catch {
    // keep the optimistic default
  }
}

async function onToggleDesktop(next: boolean) {
  if (!electron) return;
  desktopLoading.value = true;
  try {
    desktopEnabled.value = await electron.invoke('set-desktop-notifications', next);
  } catch (err: any) {
    toast.add({ severity: 'error', detail: err, life: 3000 });
  } finally {
    desktopLoading.value = false;
  }
}

function toastWebPushError(err: unknown) {
  if (err instanceof WebPushBlockedError) toast.add({ severity: 'warn', detail: t('views.settings.notifications.brave_push_off'), life: 10_000 });
  else toast.add({ severity: 'error', detail: err, life: 3000 });
}

async function onToggleWebPush(next: boolean) {
  webPushLoading.value = true;
  try {
    if (next) await enableWebPush(!webPushOn.value);
    else await disableWebPush();
    await notificationsQuery.queryClient.invalidateQueries({ queryKey: ['notifications', 'devices'] });
  } catch (err: any) {
    toastWebPushError(err);
  } finally {
    webPushLoading.value = false;
    refreshPermissions();
  }
}

function onToggleMuteActions(next: boolean) {
  if (thisDeviceId.value) patchThisDevice({ deviceId: thisDeviceId.value, patch: { muteActions: next } });
}

async function onSyncDevice() {
  syncing.value = true;
  try {
    await registerForPush();
    await refreshDeviceSync();
    await notificationsQuery.queryClient.invalidateQueries({ queryKey: ['notifications', 'devices'] });
  } catch (err: any) {
    toast.add({ severity: 'error', detail: err, life: 3000 });
  } finally {
    syncing.value = false;
  }
}

function pluginRowOf(entry: HTMLElement) {
  const id = entryRowId(entry);
  return pluginRows.value.find((row) => row.id === id);
}

function pluginMenuItems(entry: HTMLElement): MenuItem[] {
  const row = pluginRowOf(entry);
  if (!row) return [];
  return [{ key: 'plugin', label: t('components.entry_menu.open_plugin'), icon: PluginIcon, to: `/plugins/${row.name}` }];
}

function pluginPreview(entry: HTMLElement): EntryMenuPreview | undefined {
  const row = pluginRowOf(entry);
  return row && factsPreview(row.displayName, [{ label: t('views.settings.notifications.col_package'), value: row.name }]);
}

function sensorRowOf(entry: HTMLElement) {
  const id = entryRowId(entry);
  return sensorRows.value.find((row) => row.id === id);
}

function sensorMenuItems(entry: HTMLElement): MenuItem[] {
  const row = sensorRowOf(entry);
  if (!row) return [];
  return [
    { key: 'sensors', label: t('components.entry_menu.open_sensors'), icon: SensorIcon, to: '/sensors' },
    { key: 'camera', label: t('components.entry_menu.open_camera'), icon: CameraIcon, hide: !row.camera, to: row.camera && cameraPath(row.camera.name) },
  ];
}

function sensorPreview(entry: HTMLElement): EntryMenuPreview | undefined {
  const row = sensorRowOf(entry);
  return (
    row &&
    factsPreview(row.name, [
      { label: t('views.sensors.native_id'), value: row.address ?? '' },
      { label: t('views.sensors.type'), value: row.typeLabel },
      { label: t('components.form.label.room'), value: row.roomName },
      { label: t('components.entry_menu.camera'), value: row.camera?.name ?? '' },
    ])
  );
}

function deviceMenuItems(entry: HTMLElement): MenuItem[] {
  const id = entryRowId(entry);
  const device = devices.value?.find((item) => item.id === id);
  if (!id || !device) return [];
  return [
    ...(device.pluginName === WEB_PUSH_NOTIFIER
      ? []
      : [{ key: 'plugin', label: t('components.entry_menu.open_plugin'), icon: PluginIcon, to: `/plugins/${device.pluginName}` }]),
    {
      key: 'revoke',
      label: t('views.settings.notifications.revoke'),
      icon: TrashIcon,
      disabled: revokingId.value === id,
      buttonProps: { severity: 'danger' },
      onClick: () => onRevoke(id),
    },
  ];
}

function onRevoke(deviceId: string) {
  revokingId.value = deviceId;
  const serverId = getCurrentServerId();
  revokeDevice(
    { deviceId },
    {
      onSuccess: async () => {
        delete deviceEdits[deviceId];
        if (serverId) await forgetIfThisDevice(serverId, deviceId);
        if (deviceId === webPushDeviceId.value) await dropWebPushSubscription();
        refreshDeviceSync();
      },
      onSettled: () => (revokingId.value = null),
    },
  );
}

function editDevice(deviceId: string, change: UpdateNotifierDevicePatch) {
  deviceEdits[deviceId] = { ...deviceEdits[deviceId], ...change };
}

function dropEmptyName(deviceId: string) {
  if (deviceEdits[deviceId]?.name?.trim() === '') delete deviceEdits[deviceId].name;
}

async function saveDevices() {
  saving.value = 'devices';
  try {
    await Promise.all(devicePatches.value.map(({ deviceId, patch }) => updateDevice({ deviceId, patch }).then(() => delete deviceEdits[deviceId])));
    toast.add({ severity: 'success', detail: t('views.settings.notifications.saved'), life: 3000 });
  } catch {
    // the mutation shows the error
  } finally {
    saving.value = null;
  }
}

watch(settings, (saved, previous) => syncDraft(saved, previous), { immediate: true });

watch(devices, () => __CAPACITOR__ && refreshDeviceSync(), { immediate: true });

watch(webPushDeviceId, () => notificationsQuery.queryClient.invalidateQueries({ queryKey: ['notifications', 'devices'] }));

watch(sensorCardRef, (card) => {
  if (card && route.hash === '#sensors') card.scrollIntoView({ block: 'start' });
});

onMounted(() => {
  if (isElectronApp) refreshDesktopEnabled();
  else if (!__CAPACITOR__) refreshWebPush();
  refreshPermissions();
});
</script>

<style scoped></style>
