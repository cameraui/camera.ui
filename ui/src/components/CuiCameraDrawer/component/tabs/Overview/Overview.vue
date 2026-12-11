<template>
  <div v-if="!cameraObject" class="flex items-center justify-center h-full">
    <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
  </div>

  <div v-else class="overview-container">
    <div class="relative bg-black" :style="{ aspectRatio: cameraAspectRatio(camera) }">
      <div v-if="cameraObject?.disabled" class="absolute top-2 left-2 z-3 flex items-center gap-1 px-2 py-1 bg-black/60 rounded-full pointer-events-none">
        <i-fluent:video-off-32-filled class="w-3.5 h-3.5 text-red-400" />
        <span class="text-xs text-white/80">{{ $t('views.camera.camera_disabled') }}</span>
      </div>
      <div v-else-if="isPrivate" class="absolute top-2 left-2 z-2 flex items-center gap-1 px-2 py-1 bg-black/60 rounded-full pointer-events-none">
        <i-mdi:eye-off class="w-3.5 h-3.5 text-violet-400" />
        <span class="text-xs text-white/80">{{ privacyLabel }}</span>
      </div>
      <div
        v-else-if="cameraObject?.detectionSettings?.snooze"
        class="absolute top-2 left-2 z-2 flex items-center gap-1 px-2 py-1 bg-black/60 rounded-full pointer-events-none"
      >
        <i-solar:moon-sleep-bold class="w-3.5 h-3.5 text-amber-400" />
        <span class="text-xs text-white/80">{{ snoozedLabel }}</span>
      </div>
      <CuiCameraCard
        v-if="live"
        source-role="low-resolution"
        activity-mode="always-on"
        streaming-mode="auto"
        :camera-info="camera"
        :toolbar="false"
        :control="false"
        :subcontrol="false"
        :isolated-stream="true"
        :double-click-zoom="false"
        :bounding-box-overlay="false"
        card-click-action="none"
        live-indicator-overlay
        flat-card
        class="w-full"
      />
      <CuiCameraSnapshot v-else :camera="cameraObject as unknown as DBCamera" :src="latestSnapshotSrc" width="100%" height="100%" />
      <CuiTileCornerButton
        v-if="!cameraObject.disabled"
        :label="live ? $t('components.sensor_tile.show_snapshot') : $t('components.sensor_tile.show_live')"
        class="!absolute top-2 right-2 z-21"
        @click="live = !live"
      >
        <i-mdi:stop v-if="live" />
        <i-mdi:play v-else />
      </CuiTileCornerButton>
    </div>

    <div class="overview-section">
      <h3 class="overview-section-title">{{ $t('components.camera_options.overview') }}</h3>

      <CuiDataTable :value="overviewRows" striped-rows :show-headers="false" table-style="table-layout: fixed" class="card-border rounded-lg overflow-hidden">
        <Column field="label" class="p-2 font-medium text-sm w-2/5" />
        <Column field="value" class="p-2 text-muted text-sm text-right wrap-anywhere">
          <template #body="{ data: row }">
            <Tag v-if="row.tag" :severity="row.tagSeverity" :value="row.value" />
            <a
              v-else-if="row.href"
              :href="row.href"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex max-w-full items-center gap-1 text-color hover:underline underline-offset-2"
            >
              <span class="truncate">{{ row.value }}</span>
              <i-fluent:open-16-filled class="w-3.5 h-3.5 shrink-0" />
            </a>
            <span v-else>{{ row.value }}</span>
          </template>
        </Column>
      </CuiDataTable>

      <Button v-if="!onCameraPage" class="w-full mt-4" :label="$t('components.entry_menu.open_camera')" @click="router.push(cameraPath(camera.name))" />
    </div>

    <div v-if="detectionSensors.length" class="overview-section">
      <h3 class="overview-section-title">{{ $t('components.camera_options.detection') }}</h3>
      <div class="flex flex-col gap-2">
        <CuiSensorTile v-for="sensor in detectionSensors" :key="sensor.id" :sensor size="small" :disabled="!canControl">
          <template v-if="isSource(sensor)" #corner>
            <Tag
              v-tooltip.top="$t('components.camera_options.sensor_source_hint')"
              severity="secondary"
              :value="$t('components.camera_options.sensor_source')"
              class="text-[10px]"
            />
          </template>
        </CuiSensorTile>
      </div>
    </div>

    <div v-for="section in sensorSections" :key="section.type" class="overview-section">
      <h3 class="overview-section-title">{{ $t(`components.camera_options.sensor_type_${section.type}`) }}</h3>
      <div class="flex flex-col gap-2">
        <CuiSensorTile v-for="sensor in section.sensors" :key="sensor.id" :sensor size="small" :disabled="!canControl" />
      </div>
    </div>

    <div v-if="!sensorSections.length && !detectionSensors.length" class="overview-section">
      <div class="no-sensors">
        {{ $t('components.camera_options.no_sensors') }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { isReactiveMotionSensor, useSensors } from '@camera.ui/browser';
import { MotionProperty } from '@camera.ui/sdk';
import { chosenSensorId, isSingleProviderType } from '@shared/types';

import { usePrivacyActive, usePrivacyLabel } from '@/common/cameraPrivacy.js';
import { cameraPath } from '@/common/entryMenu.js';
import { cameraAspectRatio, formatDayTime } from '@/common/utils.js';
import CuiSensorTile from '@/components/CuiSensorTile/CuiSensorTile.vue';
import { DETECTION_TYPES, HELPER_TYPES } from '@/components/CuiSensorTile/detection/groups.js';
import CuiTileCornerButton from '@/components/CuiSensorTile/frame/CuiTileCornerButton.vue';
import { compareSensorTypes } from '@/components/CuiSensorTile/order.js';
import { hasSensorTile } from '@/components/CuiSensorTile/tiles.js';
import { sensorProvidedForCamera } from '@/utils/sensorSlots.js';

import type { StreamStatus } from '@/composables/sockets/useStreamStatus.js';
import type { ReactiveSensor } from '@camera.ui/browser';
import type { Camera } from '@camera.ui/sdk';
import type { DBCamera } from '@shared/types';
import type { CameraOptionsTabProps, OverviewRow } from '../../types.js';

const props = defineProps<CameraOptionsTabProps>();

const { t, locale } = useI18n();
const router = useRouter();
const { getCameraStatus, connect: connectStreamStatus } = useStreamStatus();
const { camera, cameraDevice, latestSnapshotSrc } = toRefs(props);
const { sensors: allSensors } = useSensors(cameraDevice);

const canControl = canControlSensors();

const live = ref(false);

const onCameraPage = computed(() => router.currentRoute.value.path === cameraPath(camera.value.name));

connectStreamStatus();

const cameraObject = computed<Camera>(() => cameraDevice.value?.camera.value);
const isPrivate = usePrivacyActive(cameraObject);
const privacyLabel = usePrivacyLabel(cameraObject);

const cameraStatus = computed<StreamStatus>(() => getCameraStatus(cameraObject.value?._id));
const snoozedLabel = computed(() => {
  const until = cameraObject.value?.detectionSettings?.snoozeUntil;
  return until ? t('views.camera.camera_snoozed_until', { time: formatDayTime(until, locale.value) }) : t('views.camera.camera_snoozed');
});

const statusSeverity = computed<'success' | 'warn' | 'danger' | 'secondary' | 'contrast'>(() => {
  switch (cameraStatus.value) {
    case 'connected':
      return 'success';
    case 'connecting':
      return 'warn';
    case 'error':
      return 'danger';
    case 'partial':
      return 'contrast';
    default:
      return 'secondary';
  }
});

const statusLabel = computed(() => {
  switch (cameraStatus.value) {
    case 'connected':
      return t('components.camera_table.online');
    case 'connecting':
      return t('components.camera_table.connecting');
    case 'error':
      return t('components.camera_table.error');
    case 'partial':
      return t('components.camera_table.partial');
    default:
      return t('components.camera_table.idle');
  }
});

const cameraSensors = computed(() => allSensors.value.filter((sensor) => sensorProvidedForCamera(sensor, cameraObject.value)));
const motionSensors = computed(() => cameraSensors.value.filter(isReactiveMotionSensor));
const detectionSensors = computed(() => cameraSensors.value.filter((sensor) => DETECTION_TYPES.includes(sensor.type)));
const sensorSections = computed(() => {
  const sections = new Map<string, ReactiveSensor[]>();
  for (const sensor of cameraSensors.value) {
    if (!hasSensorTile(sensor.type) || DETECTION_TYPES.includes(sensor.type) || HELPER_TYPES.includes(sensor.type)) continue;
    sections.set(sensor.type, [...(sections.get(sensor.type) ?? []), sensor]);
  }
  return [...sections].map(([type, sensors]) => ({ type, sensors })).sort((a, b) => compareSensorTypes(a.type, b.type));
});

function isSource(sensor: ReactiveSensor): boolean {
  return isSingleProviderType(sensor.type) && chosenSensorId(cameraObject.value?.assignments, sensor.type) === sensor.id;
}

const isMotionActive = computed(() => motionSensors.value.some((s) => s.getProperty(MotionProperty.Detected)));

const lastMotionTriggered = computed<number | undefined>(() => {
  let latest: number | undefined;
  for (const sensor of motionSensors.value) {
    const ts = sensor.getProperty(MotionProperty.LastTriggered) as number | undefined;
    if (ts && (!latest || ts > latest)) latest = ts;
  }
  return latest;
});

const lastMotionTimestamp = computed(() => new Date(lastMotionTriggered.value ?? 0));
const lastMotionAgo = useTimeAgo(lastMotionTimestamp);

const overviewRows = computed<OverviewRow[]>(() => {
  const rows: OverviewRow[] = [
    { label: t('components.camera_options.overview_status'), value: statusLabel.value, tag: true, tagSeverity: statusSeverity.value },
    { label: t('components.camera_options.overview_sources'), value: String(cameraObject.value?.sources.length ?? 0) },
  ];

  const info = cameraObject.value?.info;
  if (info?.manufacturer) rows.push({ label: t('components.form.label.manufacturer'), value: info.manufacturer });
  if (info?.model) rows.push({ label: t('components.camera_options.model'), value: info.model });
  if (info?.hardware) rows.push({ label: t('components.form.label.hardware_version'), value: info.hardware });
  if (info?.serialNumber) rows.push({ label: t('components.form.label.serial_number'), value: info.serialNumber });
  if (info?.firmwareVersion) rows.push({ label: t('components.form.label.firmware_version'), value: info.firmwareVersion });
  if (info?.supportUrl) rows.push({ label: t('components.form.label.support_url'), ...linkValue(info.supportUrl) });

  if (motionSensors.value.length > 0) {
    if (isMotionActive.value) {
      rows.push({
        label: t('components.camera_options.overview_last_motion'),
        value: t('components.camera_options.overview_motion_active'),
        tag: true,
        tagSeverity: 'danger',
      });
    } else if (lastMotionTriggered.value) {
      rows.push({ label: t('components.camera_options.overview_last_motion'), value: lastMotionAgo.value });
    } else {
      rows.push({ label: t('components.camera_options.overview_last_motion'), value: t('components.camera_options.overview_no_motion') });
    }
  }

  return rows;
});

function linkValue(url: string): Pick<OverviewRow, 'value' | 'href'> {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol === 'http:' || protocol === 'https:') return { value: hostname.replace(/^www\./, ''), href: url };
  } catch {}
  return { value: url };
}
</script>

<style scoped>
.overview-container {
  display: flex;
  flex-direction: column;
}

.overview-section {
  padding: 1rem;
  border-bottom: 1px solid var(--surface-border);
}

.overview-section:last-child {
  border-bottom: none;
}

.overview-section-title {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  color: var(--text-secondary-color);
  margin-bottom: 0.75rem;
  letter-spacing: 0.05em;
}

:deep(.p-datatable-tbody > tr > td) {
  height: 50px;
}

.no-sensors {
  text-align: center;
  padding: 1.5rem;
  color: var(--text-secondary-color);
  font-size: 0.875rem;
}
</style>
