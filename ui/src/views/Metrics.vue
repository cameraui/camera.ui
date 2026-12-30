<template>
  <div ref="containerRef">
    <h1 v-if="!phoneChrome" class="page-title">
      {{ $t('navigation.page.metrics') }}
    </h1>

    <CuiTopbarSlot position="left">
      <CuiTopbarBack fallback="/menu" />
    </CuiTopbarSlot>

    <Tabs v-model:value="currentTab" class="metrics-tabs">
      <TabList class="mb-4">
        <Tab value="overview" class="text-sm">{{ $t('common.section.overview') }}</Tab>
        <Tab value="cameras" class="text-sm">{{ $t('common.noun.cameras') }}</Tab>
        <Tab v-if="can('recording_settings:read')" value="storage" class="text-sm">{{ $t('common.field.storage') }}</Tab>
      </TabList>

      <TabPanels class="cui-tab-slide !p-0 !bg-transparent">
        <TabPanel value="overview">
          <div class="flex flex-col gap-6">
            <div>
              <span class="card-title">{{ $t('common.section.general') }}</span>
              <CuiChartTable
                :items="systemItems"
                :headers="headers('system')"
                :chart-data="systemChartData"
                :empty-message="$t('metrics.page.no_system')"
                :menu-items="(item: ProcessInfo) => historyMenu('system', item)"
                @row-click="(item) => openHistory('system', item)"
              />
            </div>

            <div>
              <span class="card-title">{{ $t('metrics.page.core') }}</span>
              <CuiChartTable
                :items="coreItems"
                :headers="headers('core')"
                :chart-data="coreChartData"
                :empty-message="$t('metrics.page.no_core')"
                entry-menu
                :menu-items="(item: ProcessInfo) => historyMenu('core', item)"
                @row-click="(item) => openHistory('core', item)"
              />
            </div>

            <div>
              <span class="card-title">{{ $t('common.noun.plugins') }}</span>
              <CuiChartTable
                :items="pluginItems"
                :headers="headers('plugins')"
                :chart-data="pluginsChartData"
                :loading="pluginsLoading"
                paginator
                :pagination="{ page: tablePages.plugins }"
                :total-records="pluginItems.length"
                :empty-message="$t('plugins.page.empty')"
                entry-menu
                @update:page="onPage($event, 'plugins')"
                :menu-items="(item: ProcessInfo) => historyMenu('plugins', item)"
                @row-click="(item) => openHistory('plugins', item)"
              />
            </div>
          </div>
        </TabPanel>

        <TabPanel value="cameras">
          <div class="flex flex-col gap-6">
            <div>
              <span class="card-title">{{ $t('common.noun.cameras') }}</span>
              <CuiChartTable
                :key="showStreams ? 'streams' : 'processes'"
                :items="showStreams ? streamRows : frameworkerItems"
                :headers="showStreams ? streamHeaders : headers('frameworker')"
                :chart-data="showStreams ? undefined : frameworkerChartData"
                :loading="frameWorkersLoading"
                paginator
                :pagination="{ page: showStreams ? tablePages.streams : tablePages.frameworker }"
                :total-records="showStreams ? streamRows.length : frameworkerItems.length"
                :empty-message="$t('cameras.page.empty')"
                :group-by="showStreams ? 'cameraName' : undefined"
                :row-class="showStreams ? streamRowClass : undefined"
                :entry-menu="!showStreams"
                @update:page="onPage($event, showStreams ? 'streams' : 'frameworker')"
                :on-row-click="showStreams ? undefined : (item: ProcessInfo) => openHistory('frameworker', item)"
                :menu-items="showStreams ? undefined : (item: ProcessInfo) => historyMenu('frameworker', item)"
              >
                <template #actions>
                  <div class="flex items-end gap-2">
                    <Button v-tooltip.top="{ value: $t('common.action.copy') }" severity="secondary" outlined class="cui-button-medium" @click="copyCameras">
                      <template #icon>
                        <i-mdi:content-copy />
                      </template>
                    </Button>
                    <Button
                      v-tooltip.top="{ value: showStreams ? $t('metrics.page.show_processes') : $t('metrics.page.show_streams'), disabled: !xsBreakpoint }"
                      severity="secondary"
                      outlined
                      class="cui-button-medium"
                      :label="xsBreakpoint ? undefined : showStreams ? $t('metrics.page.show_processes') : $t('metrics.page.show_streams')"
                      @click="showStreams = !showStreams"
                    >
                      <template v-if="xsBreakpoint" #icon>
                        <i-mdi:chart-timeline-variant v-if="showStreams" />
                        <i-mdi:transit-connection-variant v-else />
                      </template>
                    </Button>
                  </div>
                </template>
              </CuiChartTable>
            </div>

            <div>
              <span class="card-title">{{ $t('metrics.page.detection') }}</span>
              <CuiChartTable
                :items="analysisItems"
                :headers="analysisHeaders"
                :loading="frameWorkersLoading"
                paginator
                :pagination="{ page: tablePages.frameworker }"
                :total-records="analysisItems.length"
                :empty-message="$t('cameras.page.empty')"
                @update:page="onPage($event, 'frameworker')"
              >
                <template #actions>
                  <div class="flex items-end gap-2">
                    <Button v-tooltip.top="{ value: $t('common.action.copy') }" severity="secondary" outlined class="cui-button-medium" @click="copyAnalysis">
                      <template #icon>
                        <i-mdi:content-copy />
                      </template>
                    </Button>
                    <Button
                      v-tooltip.top="{ value: showInference ? $t('metrics.page.show_performance') : $t('metrics.page.show_inference'), disabled: !xsBreakpoint }"
                      severity="secondary"
                      outlined
                      class="cui-button-medium"
                      :label="xsBreakpoint ? undefined : showInference ? $t('metrics.page.show_performance') : $t('metrics.page.show_inference')"
                      @click="showInference = !showInference"
                    >
                      <template v-if="xsBreakpoint" #icon>
                        <i-mdi:chart-timeline-variant v-if="showInference" />
                        <i-mdi:brain v-else />
                      </template>
                    </Button>
                  </div>

                  <div v-if="can('system:write')" class="flex items-end gap-2">
                    <Button
                      v-tooltip.top="{ value: $t('common.action.reset'), disabled: !xsBreakpoint }"
                      severity="secondary"
                      class="cui-button-medium"
                      :loading="resetPerfLoading"
                      :label="xsBreakpoint ? undefined : $t('common.action.reset')"
                      @click="confirmReset"
                    >
                      <template v-if="xsBreakpoint" #icon>
                        <i-ic:round-restart-alt />
                      </template>
                    </Button>
                    <Button
                      v-tooltip.top="{ value: $t('metrics.benchmark.title'), disabled: !xsBreakpoint }"
                      class="cui-button-medium"
                      :disabled="resetPerfLoading"
                      :label="xsBreakpoint ? undefined : $t('metrics.benchmark.title')"
                      @click="openBenchmark"
                    >
                      <template v-if="xsBreakpoint" #icon>
                        <i-mdi:speedometer />
                      </template>
                    </Button>
                  </div>
                </template>
              </CuiChartTable>
            </div>
          </div>
        </TabPanel>

        <TabPanel value="storage">
          <div class="flex flex-col gap-6">
            <div v-if="stats && stats.paused === true" class="cui-banner cui-banner-error">
              <i-mdi:alert-circle-outline class="shrink-0 w-5 h-5" />
              <span>{{ stats.unreachable ? $t('nvr.storage.unreachable') : $t('nvr.storage.disk_critical') }}</span>
            </div>
            <div v-else-if="stats && stats.diskFreePercent > 0 && stats.diskFreePercent < 8" class="cui-banner cui-banner-warn">
              <i-mdi:alert-outline class="shrink-0 w-5 h-5" />
              <span>{{ $t('nvr.storage.disk_warning') }}</span>
            </div>

            <div v-if="stats && stats.smallVolume" class="cui-banner cui-banner-warn">
              <i-mdi:alert-outline class="shrink-0 w-5 h-5" />
              <span>{{ $t('nvr.storage.small_disk_hint') }}</span>
            </div>

            <div>
              <span class="card-title">{{ $t('nvr.storage.overview') }}</span>
              <Card class="cui-card">
                <template #content>
                  <div v-if="storageStatsLoading && !stats" class="flex items-center justify-center py-8">
                    <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
                  </div>
                  <div v-else-if="!stats" class="text-sm text-muted text-center py-8">
                    {{ $t('nvr.storage.not_available') }}
                  </div>
                  <div v-else class="storage-overview">
                    <div class="storage-sections">
                      <section class="flex flex-col gap-3">
                        <span class="text-sm font-bold text-color">{{ $t('nvr.storage.space') }}</span>
                        <div class="flex flex-wrap items-baseline gap-x-2">
                          <span class="text-3xl font-semibold text-color">{{ formatGB(stats.diskFreeGB) }}</span>
                          <span class="text-sm text-secondary">
                            {{ $t('nvr.storage.free_of', { total: formatGB(stats.diskTotalGB), percent: formatPercent(stats.diskFreePercent / 100, 1) }) }}
                          </span>
                        </div>
                        <div class="-my-2 py-2" v-on="segmentListeners">
                          <div ref="storageBar" class="storage-bar" role="img" :aria-label="storageBarLabel">
                            <span
                              v-for="segment in shownSegments"
                              :key="segment.key"
                              :data-segment="segment.key"
                              :class="{ 'storage-segment-dim': activeSegment && activeSegment !== segment.key }"
                              :style="{ flexGrow: segment.width, background: segment.color }"
                            />
                          </div>
                        </div>
                        <CuiChartTooltip :anchor="segmentAnchor" :title="segmentTip?.title" :rows="segmentTip?.rows" />
                        <dl class="storage-facts">
                          <div v-for="fact in spaceFacts" :key="fact.label" class="storage-row">
                            <dt class="flex items-center gap-2" :class="fact.segment && fact.segment === activeSegment ? 'text-color' : 'text-secondary'">
                              <i-tabler:corner-down-right v-if="fact.segment === 'locked'" class="w-4 h-4 -mr-0.5 text-muted" />
                              <span v-if="fact.swatch" class="storage-swatch" :style="{ background: fact.swatch }" />
                              {{ fact.label }}
                            </dt>
                            <dd class="font-medium text-color">{{ fact.value }}</dd>
                          </div>
                        </dl>
                      </section>
                      <section class="flex flex-col gap-3">
                        <span class="text-sm font-bold text-color">{{ $t('nvr.storage.retention') }}</span>
                        <dl class="storage-facts">
                          <div v-for="fact in retentionFacts" :key="fact.label" class="storage-row">
                            <dt class="text-secondary">{{ fact.label }}</dt>
                            <dd class="font-medium text-color">{{ fact.value }}</dd>
                          </div>
                        </dl>
                      </section>
                      <section v-if="overallHealth" class="flex flex-col gap-3">
                        <CuiToggleRow plain :label="$t('nvr.health.title')" :hint="overallHealth.tip">
                          <Tag :severity="overallHealth.severity" :value="overallHealth.label" />
                        </CuiToggleRow>
                        <div>
                          <div v-for="meter in healthMeters" :key="meter.label" class="storage-row flex flex-col">
                            <div class="flex justify-between gap-3 text-sm">
                              <span class="text-secondary">{{ meter.label }}</span>
                              <span class="font-medium text-color">{{ meter.value }}</span>
                            </div>
                            <div class="health-meter mt-2.5" :class="{ 'health-meter-over': meter.over }" role="img" :aria-label="`${meter.value}, ${meter.hint}`">
                              <span class="health-meter-fill" :style="{ width: meter.fill }" />
                              <span v-tooltip.top="meter.hint" class="health-meter-mark" :style="{ left: `${meter.mark}%` }" />
                            </div>
                          </div>
                          <dl class="storage-facts">
                            <div v-for="fact in healthFacts" :key="fact.label" class="storage-row">
                              <dt class="text-secondary">{{ fact.label }}</dt>
                              <dd class="font-medium text-color">{{ fact.value }}</dd>
                            </div>
                          </dl>
                        </div>
                      </section>
                    </div>
                  </div>
                </template>
              </Card>
            </div>

            <div>
              <span class="card-title">{{ $t('nvr.storage.cameras_title') }}</span>
              <Card class="cui-card">
                <template #content>
                  <div v-if="storageStatsLoading && !stats" class="flex items-center justify-center py-8">
                    <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
                  </div>
                  <div v-else-if="!stats" class="text-sm text-muted text-center py-8">
                    {{ $t('nvr.storage.not_available') }}
                  </div>
                  <CuiDataTable v-else ref="storageTableRef" :value="cameraRows" :pt="tablePtOptions" striped-rows scrollable>
                    <Column field="status" :header="''" header-class="p-2! w-5 max-w-5" class="p-2! w-5 max-w-5">
                      <template #body="{ data }">
                        <div class="flex items-center">
                          <Badge
                            v-tooltip="{ value: $t(`nvr.status.${data.status}`) }"
                            :style="{ background: RECORDING_STATUS_COLORS[data.status as RecordingStatus] }"
                          />
                        </div>
                      </template>
                    </Column>
                    <Column field="name" sortable :header="$t('common.noun.camera')" header-class="w-56 min-w-56 max-w-56" class="w-56 min-w-56 max-w-56">
                      <template #body="{ data }">
                        <span v-if="data.removed" :data-storage-id="data.id" class="font-bold block whitespace-normal break-all hyphens-auto text-muted">{{
                          data.name
                        }}</span>
                        <RouterLink
                          v-else
                          :to="cameraPath(data.name)"
                          :data-storage-id="data.id"
                          class="cui-row-link font-bold text-color block whitespace-normal break-all hyphens-auto"
                          >{{ data.name }}</RouterLink
                        >
                      </template>
                    </Column>
                    <Column field="health" sortable sort-field="healthRank" :header="$t('nvr.health.title')">
                      <template #body="{ data }">
                        <Tag v-if="data.health" v-tooltip="data.health.tip" :severity="data.health.severity" :value="data.health.label" />
                        <span v-else class="text-muted">-</span>
                      </template>
                    </Column>
                    <Column field="size" sortable sort-field="usedBytes" :header="$t('common.field.file_size')">
                      <template #body="{ data }">
                        {{ formatStorageSize(data.usedBytes) }}
                      </template>
                    </Column>
                    <Column v-if="lockedGB > 0" field="locked" sortable sort-field="lockedBytes" :header="$t('recordings.lock.locked')">
                      <template #body="{ data }">
                        <button v-if="data.lockedBytes > 0 && !data.removed" type="button" class="locked-size" @click="showLocks(data)">
                          {{ formatStorageSize(data.lockedBytes) }}
                        </button>
                        <template v-else>{{ data.lockedBytes > 0 ? formatStorageSize(data.lockedBytes) : '-' }}</template>
                      </template>
                    </Column>
                    <Column field="daysCount" sortable :header="$t('nvr.storage.days')" />
                    <Column field="rate" sortable sort-field="bandwidthMBh" :header="$t('nvr.storage.rate')">
                      <template #body="{ data }">
                        {{ data.bandwidthMBh > 0 ? formatRate(data.bandwidthMBh) : '-' }}
                      </template>
                    </Column>
                    <Column field="recordingMode" sortable :sort-field="modeLabel" :header="$t('common.field.mode')">
                      <template #body="{ data }">
                        <Chip :label="modeLabel(data)" class="text-xs" />
                      </template>
                    </Column>
                    <Column field="limits" sortable :header="$t('nvr.storage.limits')">
                      <template #body="{ data }">
                        <span :class="{ 'text-muted': !data.ownLimits }">{{ data.limits }}</span>
                      </template>
                    </Column>
                    <Column v-if="canDeleteRecordings" header="" header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
                      <template #body="{ data }">
                        <div class="flex items-center justify-end">
                          <ProgressSpinner v-if="data.deleting" v-tooltip.left="$t('nvr.delete.running')" class="w-6 h-6 m-0 p-1" stroke-width="6" />
                          <div v-else class="cui-entry-tools">
                            <CuiEntryMore @click="storageMenu.openFrom" />
                          </div>
                        </div>
                      </template>
                    </Column>
                    <template #empty>
                      <span class="text-muted text-sm">{{ $t('cameras.page.empty') }}</span>
                    </template>
                  </CuiDataTable>
                </template>
              </Card>
            </div>
          </div>
        </TabPanel>
      </TabPanels>
    </Tabs>
  </div>
</template>

<script setup lang="ts">
import { useRecordingLocks, useStorageStats } from '@camera.ui/nvr';
import { PLUGIN_STATUS, RUNTIME_STATUS } from '@shared/types';
import RestartIcon from '~icons/ic/round-restart-alt';
import CameraIcon from '~icons/mdi/cctv';
import TrashIcon from '~icons/mdi/delete-outline';
import HistoryIcon from '~icons/mdi/history';
import LockIcon from '~icons/tabler/lock';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { FrameWorkerQuery } from '@/api/routes/frameWorkers.js';
import { PluginsQuery } from '@/api/routes/plugins.js';
import { ServerQuery } from '@/api/routes/server.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { bitrateLabel } from '@/common/codecs.js';
import { cameraPath } from '@/common/entryMenu.js';
import { slideTab } from '@/common/tabSlide.js';
import { formatDuration, formatNumber, formatPercent, formatStorageSize, formatUnit } from '@/common/format.js';
import { isHeaderChart } from '@/components/CuiChartTable/types.js';
import { factsPreview } from '@/components/CuiEntryFacts/preview.js';
import { DEFAULT_PROCESS_LOAD, MAX_METRICS_DATA_POINTS } from '@/composables/sockets/useMetricsSocket.js';
import { storageForecast } from '@/utils/storageForecast.js';

import type { TableHeader, TableHeaderChart } from '@/components/CuiChartTable/types.js';
import type { DeleteCameraRecordingsProps } from '@/components/CuiDialog/templates/DeleteCameraRecordings/types.js';
import type { ProcessHistoryKind, ProcessHistoryProps } from '@/components/CuiDialog/templates/ProcessHistory/types.js';
import type { EntryMenuPreview } from '@/components/CuiEntryMenu/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { PointerTooltipHit } from '@/composables/usePointerTooltip.js';
import type { DiskHealth, RecordingLock } from '@camera.ui/nvr';
import type { PaginationQuery, PlacementInfo, ProcessInfo, StreamStatsRow } from '@shared/types';
import type { ChartData } from 'chart.js';
import type { DataTablePassThroughOptions } from 'openvue';

const DeleteCameraRecordingsDialog = asyncComponent(() => import('@/components/CuiDialog/templates/DeleteCameraRecordings/DeleteCameraRecordings.vue'));
const BenchmarkDialog = asyncComponent(() => import('@/components/CuiDialog/templates/DetectionBenchmark/DetectionBenchmark.vue'));
const ProcessHistoryDialog = asyncComponent(() => import('@/components/CuiDialog/templates/ProcessHistory/ProcessHistory.vue'));

type RecordingStatus = 'recording' | 'idle' | 'no_slot' | 'off' | 'stopped' | 'paused';
type StreamState = 'running' | 'dropping' | 'stopped';

interface HealthTag {
  severity: 'success' | 'warn' | 'danger';
  label: string;
  tip: string;
}

interface CameraStorageRow {
  id: string;
  name: string;
  usedBytes: number;
  lockedBytes: number;
  daysCount: number;
  bandwidthMBh: number;
  recordingMode: string;
  recordingEnabled: boolean;
  status: RecordingStatus;
  ownLimits: boolean;
  limits: string;
  deleting: boolean;
  removed: boolean;
  health?: HealthTag;
  healthRank: number;
}

interface StorageFact {
  label: string;
  value: string;
  segment?: string;
  swatch?: string;
}

interface HealthMeter {
  label: string;
  value: string;
  hint: string;
  fill: string;
  mark: number;
  over: boolean;
}

const camerasQuery = new CamerasQuery();
const pluginsQuery = new PluginsQuery();
const frameWorkerQuery = new FrameWorkerQuery();
const serverQuery = new ServerQuery();

const { t } = useI18n();
const dialog = useCuiDialog();
const toast = useCuiToast();
const { copy } = useClipboard();
const metricsSocket = useMetricsSocket();
const { mdBreakpoint, xsBreakpoint } = useSharedCuiBreakpoint();
const { phoneChrome } = useSharedCuiStates();
const { beginServerRestart } = useServerRestart();
const { statusWithPlacement } = usePlacementLabel();

const METRICS_TABS = ['overview', 'cameras', 'storage'];
const ONE_DIGIT: Intl.NumberFormatOptions = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
const STORAGE_POLL_SHOWN = 10_000;
const STORAGE_POLL_HIDDEN = 60_000;
const HEALTH_SEVERITY: Record<DiskHealth['status'], HealthTag['severity']> = { healthy: 'success', warning: 'warn', critical: 'danger' };
const HEALTH_RANK: Record<DiskHealth['status'], number> = { healthy: 0, warning: 1, critical: 2 };
const STREAM_STATE_COLORS: Record<StreamState, string> = { running: 'green', dropping: 'orange', stopped: 'gray' };
const RECORDING_STATUS_COLORS: Record<RecordingStatus, string> = {
  recording: 'green',
  idle: 'steelblue',
  no_slot: 'orange',
  off: 'gray',
  stopped: 'red',
  paused: 'goldenrod',
};

const tablePtOptions: DataTablePassThroughOptions = {
  bodyRow: {
    class: 'text-sm text-secondary',
  },
  column: {
    columnTitle: {
      class: 'text-sm',
    },
  },
};

const containerRef = useTemplateRef('containerRef');
const storageTableRef = useTemplateRef('storageTableRef');
const storageBar = useTemplateRef('storageBar');
const route = useRoute();
const router = useRouter();
const shownTab = ref(METRICS_TABS.find((tab) => tab === route.query.tab && (tab !== 'storage' || can('recording_settings:read'))) ?? 'overview');
// the poll reads shownTab as soon as it starts
const {
  stats,
  isLoading: storageStatsLoading,
  canDeleteRecordings,
  refresh: refreshStorageStats,
  deleteCameraRecordings,
} = useStorageStats({ interval: () => (shownTab.value === 'storage' ? STORAGE_POLL_SHOWN : STORAGE_POLL_HIDDEN) });
const { active: activeSegment, anchor: segmentAnchor, listeners: segmentListeners } = usePointerTooltip(locateSegment, (a, b) => a === b);
const locksCameraId = ref<string>();
const recordingLocks = useRecordingLocks(locksCameraId, ref(false));
const { openRecordingLocks } = useRecordingLocksDialog({ ...recordingLocks, unlock: unlockRecordings }, openLockedCamera);
const showInference = ref(false);
const showStreams = ref(false);
const tablePages = ref({ frameworker: 1, plugins: 1, streams: 1 });
const frameworkersPagination = ref<PaginationQuery>({ page: 1, pageSize: -1 });
const pluginsPagination = ref<PaginationQuery>({ page: 1, pageSize: -1 });
const frameWorkersRestarting = ref<string[]>([]);
const pluginsRestarting = ref<string[]>([]);

const storageMenu = useEntryMenu(storageTableRef, {
  selector: '.p-datatable-tbody > tr',
  items: storageMenuItems,
  preview: storagePreview,
  previewAbove: true,
});

const { data: camerasData } = camerasQuery.getCamerasQuery({ page: 1, pageSize: -1 });
const { data: plugins, isBusy: pluginsLoading } = pluginsQuery.getPluginsQuery(pluginsPagination);
const { data: frameWorkers, isBusy: frameWorkersLoading } = frameWorkerQuery.getFrameWorkersQuery(frameworkersPagination);
const { mutateAsync: restartPlugin } = pluginsQuery.restartPluginQuery();
const { mutateAsync: restartFrameWorker } = frameWorkerQuery.restartFrameWorkerQuery();
const { mutateAsync: resetFrameWorkerPerf, isPending: resetPerfLoading } = frameWorkerQuery.resetFrameWorkerPerfQuery();
const { mutate: restartGo2Rtc, isPending: restartGo2RtcLoading } = serverQuery.restartGo2RtcQuery();
const { mutate: restartServer, isPending: restartSystemLoading } = serverQuery.restartServerQuery();

useTabSwipe(containerRef, (swipeDirection) => {
  const index = METRICS_TABS.indexOf(currentTab.value);
  const nextTab = METRICS_TABS[swipeDirection === 'right' ? index - 1 : index + 1];
  if (nextTab) {
    currentTab.value = nextTab;
  }
});

const systemProcess = metricsSocket.systemProcess;
const systemProcessInfo = metricsSocket.systemProcessInfo;
const serverStatus = metricsSocket.serverStatus;
const go2rtcStatus = metricsSocket.go2rtcStatus;
const natsStatus = metricsSocket.natsStatus;
const coreProcesses = metricsSocket.coreProcesses;
const coreProcessInfos = metricsSocket.coreProcessInfos;
const frameWorkerStatus = metricsSocket.frameWorkerStatus;
const frameWorkersProcess = metricsSocket.frameWorkersProcess;
const frameWorkersProcessInfos = metricsSocket.frameWorkersProcessInfos;
const pluginsStatus = metricsSocket.pluginsStatus;
const pluginsProcesses = metricsSocket.pluginsProcesses;
const pluginsProcessInfos = metricsSocket.pluginsProcessInfos;
const streamStats = metricsSocket.streamStats;

const workerBadge = {
  badge: (item: ProcessInfo) => item.worker,
  badgeTo: (item: ProcessInfo) => (item.worker ? '/workers' : undefined),
  badgeTooltip: (item: ProcessInfo) => (item.worker ? t('metrics.tooltip.worker', { name: item.worker }) : undefined),
};

const currentTab = computed({
  get: () => shownTab.value,
  set: (tab: string) =>
    slideTab(METRICS_TABS, shownTab.value, tab, () => {
      shownTab.value = tab;
    }),
});

const headers = computed<(type: 'system' | 'core' | 'frameworker' | 'plugins') => TableHeader[]>(() => {
  return (type) => {
    const sortable = type !== 'system';
    let headersObj: TableHeader[] = [
      {
        type: 'indicator',
        field: 'status',
        columnProps: {
          alignFrozen: 'left',
          frozen: !mdBreakpoint.value,
          headerClass: 'w-5 max-w-5',
          class: 'w-5 max-w-5',
        },
        color(item: ProcessInfo) {
          return getPlacement(type, item.name)?.phase === 'waiting-for-worker' ? 'gray' : getStatusColor(getStatus(type, item.name));
        },
        tooltip(item: ProcessInfo) {
          return statusWithPlacement(t(`metrics.process_status.${getStatus(type, item.name)}`), getPlacement(type, item.name));
        },
      },
      {
        type: 'category',
        field: type === 'plugins' ? (item: ProcessInfo) => pluginLabel(item.name) : 'name',
        altName: type === 'system' ? t('common.noun.system') : undefined,
        name: t('common.field.name'),
        sortable,
        columnProps: {
          alignFrozen: 'left',
          frozen: !mdBreakpoint.value,
          headerClass: 'w-56 min-w-56 max-w-56',
          class: 'w-56 min-w-56 max-w-56',
        },
        props: {
          class: 'font-bold text-color',
        },
        ...workerBadge,
      },
      {
        type: 'category',
        field: 'pid',
        name: t('common.field.process_id'),
        sortable,
        columnProps: {
          headerClass: 'min-w-20',
          class: 'min-w-20',
        },
      },
      {
        type: 'category',
        field: (item: ProcessInfo) => formatPercent(Number(item.cpuLoad) / 100, 2),
        name: t('common.field.cpu'),
        asChip: true,
        sortable,
        sortValue: (item: ProcessInfo) => Number(item.cpuLoad),
        columnProps: {
          headerClass: 'min-w-30',
          class: 'min-w-30',
        },
      },
      {
        type: 'chart',
        field: 'cpu_chart',
        for: 'cpuLoad',
        columnProps: {
          headerClass: 'min-w-[250px]',
          class: 'min-w-[250px]',
        },
      },
      {
        type: 'category',
        field: (item: ProcessInfo) => formatPercent(Number(item.memLoad) / 100, 2),
        name: t('common.field.memory'),
        asChip: true,
        sortable,
        sortValue: (item: ProcessInfo) => Number(item.memLoad),
        columnProps: {
          headerClass: 'min-w-30',
          class: 'min-w-30',
        },
      },
      {
        type: 'chart',
        field: 'memory_chart',
        for: 'memLoad',
        columnProps: {
          headerClass: 'min-w-[250px]',
          class: 'min-w-[250px]',
        },
      },
      {
        type: 'action',
        field: 'restart',
        icon: RestartIcon,
        tooltip: () => t('common.action.restart'),
        columnProps: {
          class: 'text-right',
        },
        loading(item: ProcessInfo) {
          if (type === 'core') {
            return item.name === 'camera.ui' ? restartSystemLoading.value : restartGo2RtcLoading.value;
          }

          if (type === 'frameworker') {
            return frameWorkerRestarting.value(item.name);
          }

          if (type === 'plugins') {
            return pluginRestarting.value(item.name);
          }

          return false;
        },
        disabled(item: ProcessInfo) {
          return !canRestart(item);
        },
        action(item: ProcessInfo) {
          if (item.type === 'core') {
            coreRestart(item.name as 'camera.ui' | 'go2rtc');
          }

          if (item.type === 'frameworker') {
            frameWorkerRestart(item.name);
          }

          if (item.type === 'plugin') {
            pluginRestart(item.name);
          }
        },
      },
    ];

    if (type === 'system') {
      headersObj = headersObj.filter((header) => header.field !== 'pid' && header.field !== 'restart' && header.field !== 'status');
    }

    return headersObj;
  };
});

const cameraIds = computed(() => new Map((camerasData.value?.result ?? []).map(({ _id, name }) => [name, _id])));

const analysisItems = computed(() => frameworkerItems.value);

const analysisColumnProps = { headerClass: 'min-w-24', class: 'min-w-24 tabular-nums' };
const analysisFirstColumnProps = { headerClass: 'min-w-24 pl-4', class: 'min-w-24 pl-4 tabular-nums' };

const analysisCameraColumn = computed<TableHeader>(() => ({
  type: 'category',
  field: 'name',
  name: t('common.noun.camera'),
  sortable: true,
  columnProps: {
    alignFrozen: 'left',
    frozen: !mdBreakpoint.value,
    headerClass: 'w-56 min-w-56 max-w-56',
    class: 'w-56 min-w-56 max-w-56',
  },
  props: { class: 'font-bold text-color' },
  ...workerBadge,
}));

const analysisInferenceHeaders = computed<TableHeader[]>(() => {
  const inferenceColumn = (type: string, name: string, info: string, first = false): TableHeader => ({
    type: 'category',
    field: (item: ProcessInfo) => ms(detector(item, type)?.inferenceMs),
    name,
    headerTooltip: info,
    sortable: true,
    sortValue: (item: ProcessInfo) => positive(detector(item, type)?.inferenceMs),
    columnProps: first ? analysisFirstColumnProps : analysisColumnProps,
    tooltip: (item: ProcessInfo) => detectorTooltip(item, type),
  });

  return [
    inferenceColumn('motion', t('metrics.column.motion'), t('metrics.column_hint.motion'), true),
    inferenceColumn('object', t('metrics.column.object'), t('metrics.column_hint.object')),
    inferenceColumn('face', t('metrics.column.face'), t('metrics.column_hint.extra_step')),
    inferenceColumn('faceEmbedder', t('metrics.column.face_recognition'), t('metrics.column_hint.face_recognition')),
    inferenceColumn('personEmbedder', t('metrics.column.person_reid'), t('metrics.column_hint.person_reid')),
    inferenceColumn('licensePlate', t('metrics.column.license_plate'), t('metrics.column_hint.extra_step')),
    inferenceColumn('classifier', t('metrics.column.classifier'), t('metrics.column_hint.extra_step')),
    inferenceColumn('clip', t('metrics.column.clip'), t('metrics.column_hint.extra_step')),
  ];
});

const analysisPerformanceHeaders = computed<TableHeader[]>(() => {
  return [
    {
      type: 'category',
      field: (item: ProcessInfo) => `${ms(item.perf?.decodeMs)} / ${ms(item.perf?.mainDecodeMs)}`,
      name: t('metrics.column.decoding'),
      sortable: true,
      sortValue: (item: ProcessInfo) => positive(item.perf?.decodeMs),
      headerTooltip: t('metrics.column_hint.decoding'),
      columnProps: analysisFirstColumnProps,
      tooltip: () => `${t('metrics.tooltip.analysis_stream')} / ${t('metrics.tooltip.high_resolution_stream')}`,
    },
    {
      type: 'category',
      field: (item: ProcessInfo) => ms(item.perf?.processingMs),
      name: t('metrics.column.processing'),
      sortable: true,
      sortValue: (item: ProcessInfo) => positive(item.perf?.processingMs),
      headerTooltip: t('metrics.column_hint.processing'),
      columnProps: analysisColumnProps,
      tooltip: (item: ProcessInfo) =>
        [
          `${t('metrics.tooltip.scaling')}: ${ms(item.perf?.scaleMs)}`,
          `${t('metrics.tooltip.boxes_and_zones')}: ${ms(item.perf?.postMs)}`,
          `${t('metrics.tooltip.motion_scaling')}: ${ms(item.perf?.motionScaleMs)}`,
        ].join(' · '),
    },
    {
      type: 'category',
      field: (item: ProcessInfo) => ms(item.perf?.transportMs),
      name: t('metrics.column.transport'),
      sortable: true,
      sortValue: (item: ProcessInfo) => positive(item.perf?.transportMs),
      headerTooltip: t('metrics.column_hint.transport'),
      columnProps: analysisColumnProps,
    },
    {
      type: 'category',
      field: (item: ProcessInfo) => bitrate((item.perf?.crossHostBytesPerSec ?? 0) * 8),
      name: t('metrics.column.network'),
      sortable: true,
      sortValue: (item: ProcessInfo) => positive(item.perf?.crossHostBytesPerSec),
      headerTooltip: t('metrics.column_hint.network'),
      columnProps: analysisColumnProps,
      tooltip: (item: ProcessInfo) => (item.perf?.crossHostPlugins?.length ? item.perf.crossHostPlugins.join(' · ') : undefined),
    },
    {
      type: 'category',
      field: (item: ProcessInfo) => `${fps(item.perf?.analysedFps)} / ${fps(item.perf?.mainFps)}`,
      name: t('metrics.column.analyzed'),
      sortable: true,
      sortValue: (item: ProcessInfo) => positive(item.perf?.analysedFps),
      headerTooltip: t('metrics.column_hint.analyzed'),
      columnProps: analysisColumnProps,
      tooltip: () => `${t('metrics.tooltip.analysis_stream')} / ${t('metrics.tooltip.high_resolution_stream')}`,
    },
    {
      type: 'category',
      field: (item: ProcessInfo) => (item.perf ? formatNumber(item.perf.objectsPerFrame, ONE_DIGIT) : '-'),
      name: t('metrics.column.detections'),
      sortable: true,
      sortValue: (item: ProcessInfo) => item.perf?.objectsPerFrame,
      headerTooltip: t('metrics.column_hint.detections'),
      columnProps: analysisColumnProps,
      tooltip: (item: ProcessInfo) => `${t('metrics.tooltip.hit_rate')}: ${item.perf ? formatPercent(item.perf.hitPercent / 100, 1) : '-'}`,
    },
    {
      type: 'category',
      field: (item: ProcessInfo) => (item.perf ? formatPercent(item.perf.zoomPercent / 100, 1) : '-'),
      name: t('metrics.column.zoom'),
      sortable: true,
      sortValue: (item: ProcessInfo) => item.perf?.zoomPercent,
      headerTooltip: t('metrics.column_hint.zoom'),
      columnProps: analysisColumnProps,
      tooltip: (item: ProcessInfo) =>
        `${t('metrics.tooltip.zoom_windows')}: ${item.perf && item.perf.zoomWindows > 0 ? formatNumber(item.perf.zoomWindows, ONE_DIGIT) : '-'}`,
    },
    {
      type: 'category',
      field: (item: ProcessInfo) => (item.perf ? formatPercent(item.perf.activePercent / 100, 1) : '-'),
      name: t('metrics.column.active'),
      sortable: true,
      sortValue: (item: ProcessInfo) => item.perf?.activePercent,
      headerTooltip: t('metrics.column_hint.active'),
      columnProps: analysisColumnProps,
    },
  ];
});

const streamHeaders = computed<TableHeader[]>(() => [
  {
    type: 'category',
    field: 'cameraName',
    name: t('common.noun.camera'),
    sortable: true,
    columnProps: {
      alignFrozen: 'left',
      frozen: !mdBreakpoint.value,
      headerClass: 'w-56 min-w-56 max-w-56',
      class: 'w-56 min-w-56 max-w-56',
    },
    props: { class: 'font-bold text-color' },
  },
  {
    type: 'indicator',
    field: 'status',
    columnProps: { headerClass: 'w-5 max-w-5 pl-4', class: 'w-5 max-w-5 pl-4' },
    color: (item: StreamStatsRow) => STREAM_STATE_COLORS[streamState(item)],
    tooltip: (item: StreamStatsRow) => t(`metrics.stream_state.${streamState(item)}`),
  },
  {
    type: 'category',
    field: 'sourceName',
    name: t('metrics.stream.source'),
    sortable: true,
    columnProps: analysisColumnProps,
    props: { class: 'whitespace-nowrap' },
  },
  {
    type: 'category',
    field: (item: StreamStatsRow) => (item.connections > 0 ? String(item.connections) : '-'),
    sortValue: (item: StreamStatsRow) => item.connections,
    name: t('common.field.connections'),
    sortable: true,
    headerTooltip: t('metrics.stream.connections_hint'),
    columnProps: analysisColumnProps,
  },
  {
    type: 'category',
    field: (item: StreamStatsRow) => bitrate(item.bitrateIn),
    name: t('metrics.stream.received'),
    sortable: true,
    sortValue: (item: StreamStatsRow) => positive(item.bitrateIn),
    headerTooltip: t('metrics.stream.received_hint'),
    columnProps: analysisColumnProps,
  },
  {
    type: 'category',
    field: (item: StreamStatsRow) => bitrate(item.bitrateOut),
    name: t('metrics.stream.sent'),
    sortable: true,
    sortValue: (item: StreamStatsRow) => positive(item.bitrateOut),
    headerTooltip: t('metrics.stream.sent_hint'),
    columnProps: analysisColumnProps,
  },
  {
    type: 'category',
    field: (item: StreamStatsRow) => (item.connections > 0 ? String(item.drops) : '-'),
    sortValue: (item: StreamStatsRow) => item.drops,
    name: t('metrics.stream.dropped'),
    sortable: true,
    headerTooltip: t('metrics.stream.dropped_hint'),
    columnProps: analysisColumnProps,
  },
]);

// cameras with a running stream first, the order within stays the server's
const streamRows = computed(() => {
  const running = new Set(streamStats.value.filter((row) => row.connections > 0).map((row) => row.cameraId));
  return [...streamStats.value].sort((a, b) => Number(running.has(b.cameraId)) - Number(running.has(a.cameraId)));
});

const analysisHeaders = computed<TableHeader[]>(() => [
  analysisCameraColumn.value,
  ...(showInference.value ? analysisInferenceHeaders.value : analysisPerformanceHeaders.value),
]);

function streamState(row: StreamStatsRow): StreamState {
  if (row.connections === 0) return 'stopped';
  return row.drops > 0 ? 'dropping' : 'running';
}

function streamRowClass(row: StreamStatsRow): string | undefined {
  return row.connections === 0 ? 'stream-stopped' : undefined;
}

function positive(value?: number): number | undefined {
  return value && value > 0 ? value : undefined;
}

function ms(value?: number): string {
  return value && value > 0 ? formatUnit(value, 'millisecond') : '-';
}

function bitrate(bitsPerSecond: number): string {
  return bitsPerSecond > 0 ? bitrateLabel(bitsPerSecond) : '-';
}

function fps(value?: number): string {
  return value && value > 0 ? formatNumber(value, ONE_DIGIT) : '-';
}

function detector(item: ProcessInfo, type: string) {
  return item.perf?.detectors?.[type];
}

function detectorTooltip(item: ProcessInfo, type: string): string {
  const info = detector(item, type);
  if (!info) return t('metrics.tooltip.no_plugin');

  const models = (info.models ?? []).map((model) => [model.name, model.role, model.device].filter(Boolean).join(' '));
  const parts = [info.plugin, info.input, info.runtime, ...models];
  if (!info.stamped) parts.push(t('metrics.tooltip.round_trip'));
  return parts.filter(Boolean).join(' · ');
}

async function copyCameras() {
  const processHeaders = headers.value('frameworker').filter((header) => header.type === 'category' && header.field !== 'name');
  const sourceHeaders = streamHeaders.value.filter((header) => header.type === 'category' && header.field !== 'cameraName' && header.field !== 'sourceName');

  const names = [...new Set([...frameworkerItems.value.map((item) => item.name), ...streamStats.value.map((row) => row.cameraName)])];

  const text = names
    .map((name) => {
      const item = frameworkerItems.value.find((process) => process.name === name);
      const title = item?.worker ? `${name} (${item.worker})` : name;
      const processLines = item ? processHeaders.map((header) => `  ${header.name}: ${cellValue(header, item)}`) : [];
      const sourceLines = streamStats.value
        .filter((row) => row.cameraName === name)
        .flatMap((row) => [`  ${row.sourceName}:`, ...sourceHeaders.map((header) => `    ${header.name}: ${cellValue(header, row)}`)]);
      return [title, ...processLines, ...sourceLines].join('\n');
    })
    .join('\n\n');

  await copy(text);
  toast.add({ severity: 'success', detail: t('common.message.copied'), life: 3000 });
}

function cellValue(header: TableHeader, item: object): string {
  const value = typeof header.field === 'function' ? header.field(item) : (item as Record<string, unknown>)[header.field];
  return String(value ?? '-');
}

async function copyAnalysis() {
  const sections = [
    { title: t('metrics.page.performance'), headers: analysisPerformanceHeaders.value },
    { title: t('metrics.page.inference'), headers: analysisInferenceHeaders.value },
  ];

  const text = analysisItems.value
    .map((item) => {
      const name = item.worker ? `${item.name} (${item.worker})` : item.name;
      const lines = sections.flatMap(({ title, headers }) => [
        `${title}:`,
        ...headers.map((header) => `  ${header.name}: ${typeof header.field === 'function' ? header.field(item) : ((item as any)[header.field] ?? '-')}`),
      ]);
      return [name, ...lines].join('\n');
    })
    .join('\n\n');

  await copy(text);
  toast.add({ severity: 'success', detail: t('common.message.copied'), life: 3000 });
}

function confirmReset() {
  dialog.openTextDialog({
    data: {
      title: t('common.action.reset'),
      contentText: t('metrics.page.reset_confirm'),
      confirmText: t('common.action.reset'),
      confirmButtonProps: { severity: 'danger' },
      awaitConfirm: true,
    },
    onConfirm: async () => {
      await resetFrameWorkerPerf();
    },
  });
}

function openBenchmark() {
  dialog.openComponentDialog(BenchmarkDialog, {
    data: {
      title: t('metrics.benchmark.title'),
      confirmText: t('metrics.benchmark.start'),
      cancelText: t('common.action.close'),
      contentProps: { cameras: analysisItems.value.filter((item) => item.perf?.detectors?.object).map((item) => item.name) },
    },
  });
}

const systemItems = computed(() => systemProcess.value);
const coreItems = computed(() => Object.values(coreProcesses.value).filter(Boolean));
const frameworkerItems = computed(() => Object.values(frameWorkersProcess.value).filter(Boolean));
const pluginItems = computed(() =>
  Object.values(pluginsProcesses.value)
    .filter((item) => {
      const plugin = plugins.value?.result.find((p) => p.pluginName === item.name);
      return plugin && !plugin.disabled;
    })
    .filter(Boolean),
);

const systemChartData = computed(() => buildChartData('system', { system: systemProcessInfo.value }, { system: systemProcess.value[0] }));
const coreChartData = computed(() => buildChartData('core', coreProcessInfos.value as unknown as Record<string, ProcessInfo[]>, coreProcesses.value));
const frameworkerChartData = computed(() => buildChartData('frameworker', frameWorkersProcessInfos.value, frameWorkersProcess.value));
const pluginsChartData = computed(() => buildChartData('plugins', pluginsProcessInfos.value, pluginsProcesses.value));

const pluginRestarting = computed<(pluginName: string) => boolean>(() => {
  return (pluginName: string) => {
    return pluginsRestarting.value.includes(pluginName);
  };
});

const frameWorkerRestarting = computed<(frameWorkerName: string) => boolean>(() => {
  return (frameWorkerName: string) => {
    return frameWorkersRestarting.value.includes(frameWorkerName);
  };
});

const cameraNameMap = computed(() => {
  const map = new Map<string, string>();
  for (const cam of camerasData.value?.result ?? []) {
    map.set(cam._id, cam.name);
  }
  return map;
});

const cameraRows = computed<CameraStorageRow[]>(() => {
  if (!stats.value?.cameras) return [];
  return Object.entries(stats.value.cameras)
    .map(([id, cam]) => {
      const health = shownHealth(cam.health, cam.released === true || cam.recordingEnabled === false);
      return {
        id,
        name: cameraNameMap.value.get(id) || (cam.released ? t('nvr.storage.removed_camera') : id),
        usedBytes: cam.usedBytes,
        lockedBytes: cam.lockedBytes ?? 0,
        daysCount: cam.daysCount,
        bandwidthMBh: cam.bandwidthMBh,
        recordingMode: cam.recordingMode,
        recordingEnabled: cam.recordingEnabled !== false,
        status: cam.recordingStatus ?? statusFromFlags(cam.isRecording, cam.recordingEnabled !== false, cam.recordingMode),
        ownLimits: cam.ownLimits === true,
        limits: cam.ownLimits ? cameraLimits(cam.retentionDays ?? 0, cam.maxStorageGB ?? 0) : t('nvr.storage.limits_global'),
        deleting: cam.deleting === true,
        removed: cam.released === true && !cameraNameMap.value.has(id),
        health: cameraHealthTag(health),
        healthRank: health ? HEALTH_RANK[health.status] : -1,
      };
    })
    .sort((a, b) => b.usedBytes - a.usedBytes || a.name.localeCompare(b.name));
});

const lockedGB = computed(() => cameraRows.value.reduce((sum, row) => sum + row.lockedBytes, 0) / 1e9);

const storageSegments = computed(() => {
  const nvrUsed = stats.value?.nvrUsedGB ?? 0;
  const otherUsed = Math.max(0, (stats.value?.diskUsedGB ?? 0) - nvrUsed);
  const free = stats.value?.diskFreeGB ?? 0;
  return [
    { key: 'nvr', label: t('nvr.storage.usage'), value: nvrUsed, width: Math.max(0, nvrUsed - lockedGB.value), color: 'var(--p-primary-color)' },
    { key: 'locked', label: t('recordings.lock.locked'), value: lockedGB.value, width: lockedGB.value, color: 'var(--timeline-lock-marker)' },
    {
      key: 'other',
      label: t('nvr.storage.other'),
      value: otherUsed,
      width: otherUsed,
      color: 'var(--text-secondary-color)',
    },
    { key: 'free', label: t('nvr.storage.free'), value: free, width: free, color: 'var(--border-color-inner)' },
  ];
});

const shownSegments = computed(() => storageSegments.value.filter((segment) => segment.value > 0));

const storageBarLabel = computed(() => shownSegments.value.map((segment) => `${segment.label}: ${formatGB(segment.value)}`).join(', '));

const forecastFacts = computed<StorageFact[]>(() => {
  const forecast = stats.value && storageForecast(stats.value);
  if (!forecast) return [];
  const facts = [{ label: t('nvr.forecast.per_day'), value: formatRoughGB(forecast.perDayGB) }];
  if (forecast.neededGB !== undefined) facts.push({ label: t('nvr.forecast.needed'), value: formatRoughGB(forecast.neededGB) });
  if (forecast.lastsDays !== undefined) facts.push({ label: t('nvr.forecast.lasts'), value: roughDays(forecast.lastsDays) });
  return facts;
});

const spaceFacts = computed<StorageFact[]>(() => {
  if (!stats.value) return [];
  return shownSegments.value
    .filter((segment) => segment.key !== 'free')
    .map((segment) => ({ label: segment.label, value: formatGB(segment.value), segment: segment.key, swatch: segment.color }));
});

const retentionFacts = computed<StorageFact[]>(() => {
  if (!stats.value) return [];
  return [
    { label: t('nvr.storage.quota'), value: stats.value.nvrQuotaGB > 0 ? formatGB(stats.value.nvrQuotaGB) : t('nvr.storage.unlimited') },
    {
      label: t('nvr.storage.retention'),
      value: stats.value.retentionDays > 0 ? formatUnit(stats.value.retentionDays, 'day', 'long') : t('nvr.storage.unlimited'),
    },
    ...forecastFacts.value,
  ];
});

const segmentTip = computed(() => {
  const segment = storageSegments.value.find((entry) => entry.key === activeSegment.value);
  const total = stats.value?.diskTotalGB ?? 0;
  if (!segment || total <= 0) return undefined;
  return {
    title: segment.label,
    rows: [{ text: `${formatGB(segment.value)} · ${formatPercent(segment.value / total, 1)}`, color: segment.color }],
  };
});

const overallHealth = computed(() => healthTag(stats.value?.health));

const healthMeters = computed<HealthMeter[]>(() => {
  const { health, waitWarnSec, bufferPeakMB = 0, bufferLimitMB, bufferWarnMB } = stats.value ?? {};
  if (!health || !waitWarnSec || !bufferLimitMB || !bufferWarnMB) return [];
  return [
    healthMeter({
      label: t('nvr.health.longest_wait'),
      value: health.waitMaxSec,
      max: waitWarnSec * 2,
      warnAt: waitWarnSec,
      shown: formatDuration(health.waitMaxSec * 1000),
      limit: formatDuration(waitWarnSec * 1000),
    }),
    healthMeter({
      label: t('nvr.health.buffer_peak'),
      value: bufferPeakMB,
      max: bufferLimitMB,
      warnAt: bufferWarnMB,
      shown: t('nvr.health.buffer_share', { percent: formatPercent(bufferPeakMB / bufferLimitMB), limit: formatGB(bufferLimitMB / 1000) }),
      limit: formatPercent(bufferWarnMB / bufferLimitMB),
    }),
  ];
});

const healthFacts = computed<StorageFact[]>(() => {
  const health = stats.value?.health;
  if (!health) return [];
  return [
    { label: t('nvr.health.write_rate'), value: formatUnit(stats.value?.writeMBs ?? 0, 'megabyte-per-second') },
    { label: t('nvr.health.lost_week'), value: lostLabel(health) },
  ];
});

function buildChartData(
  type: 'system' | 'core' | 'frameworker' | 'plugins',
  processMap: Record<string, ProcessInfo[]>,
  live: Partial<Record<string, ProcessInfo | null>>,
): Record<string, ChartData<'bar'>> {
  return Object.keys(processMap).reduce((acc: Record<string, ChartData<'bar'>>, key) => {
    const chartsToProcess = headers.value(type).filter(isHeaderChart) as TableHeaderChart[];
    const points = withLivePoint(processMap[key], live[key]);

    chartsToProcess.forEach((chart) => {
      const valueKey = chart.for as keyof ProcessInfo;
      const processData = points.filter((info) => info[valueKey] !== undefined).map((info) => parseFloat(info[valueKey] as string));
      const timestamps = points.map((info) => info.timestamp);
      const data = [...processData, ...Array(MAX_METRICS_DATA_POINTS - processData.length).fill(0)];
      const labels = [...timestamps, ...Array(MAX_METRICS_DATA_POINTS - timestamps.length).fill(null)];

      acc[`${key}_${valueKey}`] = {
        labels,
        datasets: [
          {
            data,
            backgroundColor: (context) => {
              const value = context.raw as number;
              if (value >= 90) return '#FA5252';
              if (value >= 70) return '#FF9966';
              return '#df2a4c';
            },
            borderWidth: 0,
            borderRadius: 3,
            barPercentage: 0.8,
            categoryPercentage: 0.8,
            maxBarThickness: 4,
            barThickness: 4,
          },
        ],
      };
    });

    return acc;
  }, {});
}

function pluginLabel(pluginName: string): string {
  return plugins.value?.result.find((plugin) => plugin.pluginName === pluginName)?.displayName || pluginName;
}

function processPath(kind: ProcessHistoryKind, name: string): string | undefined {
  if (kind === 'plugins') return `/plugins/${name}`;
  if (kind === 'frameworker') return cameraPath(name);
  return undefined;
}

function canRestart({ type, name }: ProcessInfo): boolean {
  if (type === 'plugin') return can('plugins:write');
  if (type === 'frameworker') return can('settings:write', cameraIds.value.get(name));
  if (name === 'camera.ui') return can('system:write');
  return name === 'go2rtc' && can('streaming:write');
}

function historyMenu(kind: ProcessHistoryKind, item: ProcessInfo): MenuItem[] {
  return [{ key: 'history', label: t('common.section.history'), icon: HistoryIcon, onClick: () => openHistory(kind, item) }];
}

function openHistory(kind: ProcessHistoryKind, item: ProcessInfo): void {
  dialog.openComponentDialog<ProcessHistoryProps>(ProcessHistoryDialog, {
    data: {
      title: kind === 'system' ? t('common.noun.system') : kind === 'plugins' ? pluginLabel(item.name) : item.name,
      hideConfirmButton: true,
      cancelText: t('common.action.close'),
      goTo: processPath(kind, item.name),
      contentProps: { kind, name: item.name },
    },
    dialogSize: { desktop: { width: '720px', maxWidth: '90vw', maxHeight: '90vh' } },
  });
}

function onPage(e: { page: number; rows: number; first: number }, type: 'frameworker' | 'plugins' | 'streams') {
  tablePages.value[type] = e.page + 1;
}

function getStatus(type: 'system' | 'core' | 'frameworker' | 'plugins', name: string): RUNTIME_STATUS | PLUGIN_STATUS {
  if (type === 'core') {
    switch (name) {
      case 'camera.ui':
        return serverStatus.value;
      case 'go2rtc':
        return go2rtcStatus.value;
      case 'nats':
        return natsStatus.value;
      default:
        return RUNTIME_STATUS.UNKNOWN;
    }
  } else if (type === 'frameworker') {
    return frameWorkerStatus.value[name]?.status ?? PLUGIN_STATUS.UNKNOWN;
  } else if (type === 'plugins') {
    return pluginsStatus.value[name]?.status ?? PLUGIN_STATUS.UNKNOWN;
  }

  return RUNTIME_STATUS.UNKNOWN;
}

function getPlacement(type: 'system' | 'core' | 'frameworker' | 'plugins', name: string): PlacementInfo | undefined {
  if (type === 'frameworker') return frameWorkerStatus.value[name]?.placement;
  if (type === 'plugins') return pluginsStatus.value[name]?.placement;
  return undefined;
}

function getStatusColor(status: RUNTIME_STATUS | PLUGIN_STATUS): string {
  switch (status) {
    case PLUGIN_STATUS.ERROR:
    case PLUGIN_STATUS.INCOMPATIBLE:
    case RUNTIME_STATUS.ERROR:
      return '#9d5752';
    case PLUGIN_STATUS.UPDATE_REQUIRED:
    case PLUGIN_STATUS.SERVER_UPDATE_REQUIRED:
      return 'orange';
    case RUNTIME_STATUS.STOPPED:
    case PLUGIN_STATUS.STOPPED:
    case PLUGIN_STATUS.STOPPING:
      return 'red';
    case PLUGIN_STATUS.READY:
    case RUNTIME_STATUS.READY:
      return 'yellow';
    case PLUGIN_STATUS.STARTING:
    case RUNTIME_STATUS.STARTING:
      return 'orange';
    case PLUGIN_STATUS.STARTED:
    case RUNTIME_STATUS.STARTED:
      return 'green';
    case PLUGIN_STATUS.UNKNOWN:
    case PLUGIN_STATUS.DISABLED:
    case RUNTIME_STATUS.UNKNOWN:
      return 'gray';
    default:
      return 'gray';
  }
}

async function coreRestart(target: 'camera.ui' | 'go2rtc'): Promise<void> {
  if (target === 'camera.ui') {
    beginServerRestart();
    restartServer();
  } else if (target === 'go2rtc') {
    restartGo2Rtc();
  }
}

async function frameWorkerRestart(frameWorkerName: string): Promise<void> {
  frameWorkersRestarting.value.push(frameWorkerName);
  try {
    await restartFrameWorker({ frameWorkerName });
  } catch {
    // the mutation's handlers show the error
  } finally {
    frameWorkersRestarting.value = frameWorkersRestarting.value.filter((frameWorker) => frameWorker !== frameWorkerName);
  }
}

async function pluginRestart(pluginName: string): Promise<void> {
  pluginsRestarting.value.push(pluginName);
  try {
    await restartPlugin({ pluginName });
  } catch {
    // the mutation's handlers show the error
  } finally {
    pluginsRestarting.value = pluginsRestarting.value.filter((plugin) => plugin !== pluginName);
  }
}

function statusFromFlags(isRecording: boolean, enabled: boolean, mode: string): RecordingStatus {
  if (isRecording) return 'recording';
  if (!enabled) return 'off';
  return mode === 'continuous' ? 'stopped' : 'idle';
}

function modeLabel(row: CameraStorageRow): string {
  return row.recordingEnabled ? t(`camera_settings.recording_mode.${row.recordingMode}`) : t('nvr.storage.mode_off');
}

function storagePreview(entry: HTMLElement): EntryMenuPreview | undefined {
  const row = storageRowOf(entry);
  return (
    row &&
    factsPreview(row.name, [
      { label: t('nvr.health.title'), value: row.health?.label ?? '' },
      { label: t('common.field.file_size'), value: formatStorageSize(row.usedBytes) },
      { label: t('recordings.lock.locked'), value: row.lockedBytes > 0 ? formatStorageSize(row.lockedBytes) : '' },
      { label: t('nvr.storage.days'), value: String(row.daysCount) },
      { label: t('nvr.storage.rate'), value: row.bandwidthMBh > 0 ? formatRate(row.bandwidthMBh) : '' },
      { label: t('common.field.mode'), value: modeLabel(row) },
      { label: t('nvr.storage.limits'), value: row.limits },
    ])
  );
}

function storageRowOf(entry: HTMLElement): CameraStorageRow | undefined {
  const id = entry.querySelector<HTMLElement>('[data-storage-id]')?.dataset.storageId;
  return cameraRows.value.find((item) => item.id === id);
}

function storageMenuItems(entry: HTMLElement): MenuItem[] {
  const row = storageRowOf(entry);
  if (!row) return [];
  return [
    { key: 'camera', label: t('cameras.page.open'), icon: CameraIcon, hide: row.removed, to: cameraPath(row.name) },
    {
      key: 'locks',
      label: t('recordings.lock.title'),
      icon: LockIcon,
      hide: row.removed || row.lockedBytes <= 0,
      onClick: () => showLocks(row),
    },
    {
      key: 'delete',
      label: t('recordings.delete.action'),
      tooltip: row.recordingEnabled ? t('nvr.delete.still_recording') : undefined,
      icon: TrashIcon,
      hide: !canDeleteRecordings.value || row.deleting,
      disabled: row.recordingEnabled || row.usedBytes <= 0,
      buttonProps: { severity: 'danger' },
      onClick: () => confirmDeleteRecordings(row),
    },
  ];
}

function showLocks(row: CameraStorageRow) {
  locksCameraId.value = row.id;
  openRecordingLocks();
}

function openLockedCamera(lock: RecordingLock) {
  const name = cameraNameMap.value.get(lock.cameraId);
  if (name) router.push({ path: cameraPath(name), query: { startTs: String(lock.startMs) } });
}

async function unlockRecordings(lockId: string): Promise<void> {
  await recordingLocks.unlock(lockId);
  refreshStorageStats();
}

function confirmDeleteRecordings(row: CameraStorageRow) {
  dialog.openComponentDialog<DeleteCameraRecordingsProps>(DeleteCameraRecordingsDialog, {
    data: {
      title: t('recordings.delete.action'),
      confirmText: t('common.action.remove'),
      confirmButtonProps: { severity: 'danger' },
      awaitConfirm: true,
      contentProps: { cameraName: row.removed ? undefined : row.name },
    },
    onConfirm: (withEvents: boolean) => deleteCameraRecordings(row.id, withEvents),
  });
}

function withLivePoint(history: ProcessInfo[], live: ProcessInfo | null | undefined): ProcessInfo[] {
  if (!live || live.timestamp <= (history.at(-1)?.timestamp ?? 0)) return history.slice(-MAX_METRICS_DATA_POINTS);
  return [...history.slice(1 - MAX_METRICS_DATA_POINTS), live];
}

function locateSegment(event: PointerEvent): PointerTooltipHit<string> | undefined {
  const segments = Array.from(storageBar.value?.children ?? []) as HTMLElement[];
  const segment = segments.find((element) => event.clientX <= element.getBoundingClientRect().right + 2) ?? segments.at(-1);
  if (!segment?.dataset.segment) return undefined;
  const box = segment.getBoundingClientRect();
  return { target: segment.dataset.segment, anchor: { x: box.left + box.width / 2, top: box.top, bottom: box.bottom } };
}

function formatGB(gb: number): string {
  return formatStorageSize(gb * 1e9);
}

function formatRoughGB(gb: number): string {
  if (gb >= 1000) return `≈ ${formatUnit(gb / 1000, 'terabyte')}`;
  return `≈ ${gb >= 1 ? formatUnit(gb, 'gigabyte', 'short', 0) : formatUnit(gb * 1000, 'megabyte', 'short', 0)}`;
}

function roughDays(days: number): string {
  return days > 0 ? `≈ ${formatUnit(days, 'day', 'long')}` : t('nvr.forecast.less_than_day');
}

function cameraLimits(retentionDays: number, maxStorageGB: number): string {
  const days = retentionDays > 0 ? formatUnit(retentionDays, 'day', 'long') : t('nvr.storage.unlimited');
  return maxStorageGB > 0 ? `${days} · ${formatGB(maxStorageGB)}` : days;
}

function healthTag(health: DiskHealth | undefined): HealthTag | undefined {
  if (!health) return undefined;
  return {
    severity: HEALTH_SEVERITY[health.status],
    label: t(`nvr.health.status_${health.status}`),
    tip: health.reason ? t(`nvr.health.reason_${health.reason}`) : t('nvr.health.healthy_hint'),
  };
}

function healthMeter(meter: { label: string; value: number; max: number; warnAt: number; shown: string; limit: string }): HealthMeter {
  const share = Math.min(meter.value / meter.max, 1) * 100;
  return {
    label: meter.label,
    value: meter.shown,
    hint: t('nvr.health.warn_above', { limit: meter.limit }),
    fill: share > 0 ? `max(4px, ${share}%)` : '0',
    mark: (meter.warnAt / meter.max) * 100,
    over: meter.value > meter.warnAt,
  };
}

function shownHealth(health: DiskHealth | undefined, idle: boolean): DiskHealth | undefined {
  if (!health || (idle && health.status === 'healthy' && health.lostWeekSec <= 0)) return undefined;
  return health;
}

function cameraHealthTag(health: DiskHealth | undefined): HealthTag | undefined {
  const tag = healthTag(health);
  if (tag && health && health.lostWeekSec > 0) tag.tip += `\n${t('nvr.health.lost_week_hint', { duration: lostLabel(health) })}`;
  return tag;
}

function lostLabel(health: DiskHealth): string {
  if (health.lostWeekSec <= 0) return t('nvr.health.lost_nothing');
  const lost = formatDuration(health.lostWeekSec * 1000);
  return health.lostHighOnly ? t('nvr.health.lost_high_only', { duration: lost }) : lost;
}

function formatRate(mbPerHour: number): string {
  const gbPerDay = (mbPerHour * 24) / 1000;
  if (gbPerDay >= 1) return formatUnit(gbPerDay, 'gigabyte-per-day');
  return formatUnit(gbPerDay * 1000, 'megabyte-per-day', 'short', 0);
}

watch(shownTab, (tab) => {
  router.replace({ query: { ...route.query, tab: tab === 'overview' ? undefined : tab } });
  if (tab === 'storage') refreshStorageStats();
});

watch(
  frameWorkersProcessInfos,
  (newValues) => {
    for (const [name, processInfo] of Object.entries(newValues)) {
      frameWorkersProcess.value[name] = processInfo[processInfo.length - 1] ?? {
        ...DEFAULT_PROCESS_LOAD,
        name,
        type: 'frameworker',
      };
    }
  },
  { deep: true, immediate: true },
);

watch(
  pluginsProcessInfos,
  (newValues) => {
    for (const [name, processInfo] of Object.entries(newValues)) {
      pluginsProcesses.value[name] = processInfo[processInfo.length - 1] ?? {
        ...DEFAULT_PROCESS_LOAD,
        name,
        type: 'plugin',
      };
    }
  },
  { deep: true, immediate: true },
);

watch(
  frameWorkers,
  (workers) => {
    if (workers) {
      for (const frameWorker of workers.result) {
        if (!frameWorkersProcessInfos.value[frameWorker.name]) {
          frameWorkersProcessInfos.value[frameWorker.name] = [];
        }
        if (!frameWorkerStatus.value[frameWorker.name]) {
          frameWorkerStatus.value[frameWorker.name] = {
            name: frameWorker.name,
            status: PLUGIN_STATUS.UNKNOWN,
          };
        }
      }
    }
  },
  { deep: true, immediate: true },
);

watch(
  plugins,
  (workers) => {
    if (workers) {
      for (const plugin of workers.result) {
        if (plugin.disabled) continue;
        if (!pluginsProcessInfos.value[plugin.pluginName]) {
          pluginsProcessInfos.value[plugin.pluginName] = [];
        }
        if (!pluginsStatus.value[plugin.pluginName]) {
          pluginsStatus.value[plugin.pluginName] = {
            name: plugin.pluginName,
            status: PLUGIN_STATUS.UNKNOWN,
          };
        }
      }
    }
  },
  { deep: true, immediate: true },
);

onBeforeMount(() => {
  metricsSocket.connect();
});

onUnmounted(() => {
  metricsSocket.disconnect();
});
</script>

<style scoped>
.metrics-tabs :deep(.p-tablist),
.metrics-tabs :deep(.p-tablist-content) {
  background: transparent;
}

.metrics-tabs :deep(.p-tablist-tab-list) {
  background: var(--p-card-background);
  border: 1px solid var(--border-color);
  border-radius: 0.75rem;
  padding: 0.375rem;
  gap: 0.25rem;
}

.metrics-tabs :deep(.p-tab) {
  padding: 0.5rem 1rem;
  margin: 0;
  border-width: 0;
  border-radius: 0.5rem;
}

@media (max-width: 639px) {
  .metrics-tabs :deep(.p-tab) {
    flex: 1;
  }
}

.metrics-tabs :deep(.p-tab-active) {
  background: var(--p-content-hover-background);
}

.metrics-tabs :deep(.p-tablist-active-bar) {
  display: none;
}

.storage-bar {
  display: flex;
  gap: 2px;
  height: 0.5rem;
}

.storage-bar > span {
  flex-basis: 0;
  min-width: 4px;
  border-radius: 4px;
  transition: opacity 0.15s;
}

.storage-bar > .storage-segment-dim {
  opacity: 0.35;
}

.storage-swatch {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 2px;
}

.storage-row {
  padding: 0.625rem 0;
  border-top: 1px solid var(--border-color);
}

.storage-facts {
  margin: 0;
  font-size: 0.875rem;
}

.storage-facts > div {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
}

.storage-facts dd {
  margin: 0;
  text-align: right;
}

.storage-overview {
  container: storage-overview / inline-size;
}

.storage-sections > section + section {
  margin-top: 1.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border-color);
}

@container storage-overview (width >= 36rem) {
  .storage-sections {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 1.75rem;
  }

  .storage-sections > section:nth-child(2) {
    margin-top: 0;
    padding-top: 0;
    padding-left: 1.75rem;
    border-top: 0;
    border-left: 1px solid var(--border-color);
  }

  .storage-sections > section:nth-child(3) {
    grid-column: 1 / -1;
  }
}

@container storage-overview (width >= 60rem) {
  .storage-sections {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .storage-sections > section:nth-child(3) {
    grid-column: auto;
    margin-top: 0;
    padding-top: 0;
    padding-left: 1.75rem;
    border-top: 0;
    border-left: 1px solid var(--border-color);
  }
}

.locked-size {
  cursor: pointer;
}

.locked-size:hover {
  text-decoration: underline;
}

:deep(.stream-stopped > td:not([rowspan])) {
  color: var(--text-muted-color);
}

.health-meter {
  position: relative;
  height: 6px;
  border-radius: 3px;
  background: var(--p-tag-success-background);
}

.health-meter-fill {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: var(--p-tag-success-color);
}

.health-meter-over {
  background: var(--p-tag-warn-background);
}

.health-meter-over .health-meter-fill {
  background: var(--p-tag-warn-color);
}

.health-meter-mark::before {
  content: '';
  position: absolute;
  inset: -8px -12px;
}

.health-meter-mark {
  position: absolute;
  top: -3px;
  width: 2px;
  height: 12px;
  margin-left: -1px;
  border-radius: 1px;
  background: var(--text-secondary-color);
}
</style>
