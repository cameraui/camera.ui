<template>
  <div class="flex flex-col">
    <h1 v-if="!phoneChrome" class="page-title">
      {{ $t('common.noun.plugins') }}
    </h1>

    <Message v-if="updatesRunActive" severity="warn" class="mb-4" :closable="false">
      {{ t('plugins.page.updates_run_active') }}
    </Message>

    <CuiTopbarSlot position="left">
      <CuiTopbarBack fallback="/menu" />
    </CuiTopbarSlot>

    <CuiEditGate :editable="edits || mayUpdate" />

    <div class="flex gap-2 mb-4">
      <IconField class="flex-1">
        <InputIcon>
          <i-carbon:search class="w-4 h-4" />
        </InputIcon>
        <InputText v-model="searchQuery" :placeholder="t('plugins.page.search')" class="w-full" />
      </IconField>

      <template v-if="installs || mayUpdate">
        <Button
          v-if="installs"
          v-tooltip.left="{ value: t('plugins.install.from_file') }"
          severity="secondary"
          outlined
          class="cui-button cui-button-field shrink-0"
          :loading="installingLocal"
          @click="openFileDialog()"
        >
          <template #icon>
            <i-carbon:download class="w-4.5 h-4.5" />
          </template>
        </Button>

        <Button
          v-if="mayUpdate && updatablePlugins.length"
          v-tooltip.left="{ value: t('plugins.update.all_hint') }"
          class="cui-button shrink-0 whitespace-nowrap"
          :loading="updateAllRunning"
          :disabled="updatesRunActive"
          :label="smBreakpoint ? String(updatablePlugins.length) : t('plugins.update.all', { count: updatablePlugins.length })"
          @click="handleUpdateAll"
        >
          <template #icon>
            <UpdateIcon class="w-4.5 h-4.5" />
          </template>
        </Button>
      </template>

      <Button
        v-if="plugins?.result.length"
        v-tooltip.left="{ value: viewMode === 'cards' ? t('plugins.page.view_table') : t('plugins.page.view_cards') }"
        severity="secondary"
        outlined
        class="cui-button cui-button-field shrink-0"
        @click="toggleViewMode"
      >
        <template #icon>
          <component :is="viewMode === 'cards' ? TableIcon : GridIcon" class="w-4.5 h-4.5" />
        </template>
      </Button>

      <template v-if="can('config:write')">
        <Button
          v-tooltip.left="{ value: t('plugins.page.settings') }"
          severity="secondary"
          outlined
          class="cui-button cui-button-field shrink-0"
          @click="menuRef?.toggleMenu($event)"
        >
          <template #icon>
            <i-carbon:settings class="w-4.5 h-4.5" />
          </template>
        </Button>

        <CuiMenu
          ref="menuRef"
          :items="menuItems"
          :popover="{
            pt: {
              root: { class: 'w-[22rem]' },
            },
          }"
        />
      </template>
    </div>

    <Transition name="fade-2" mode="out-in">
      <div
        v-if="isLoading"
        key="loading"
        class="grid w-full gap-2"
        :style="{
          gridTemplateColumns: `repeat(auto-fill, minmax(${smBreakpoint ? '100%' : '450px'}, 1fr))`,
        }"
      >
        <Skeleton v-for="i in skeletonCount" :key="i" :height="`${PLUGIN_CARD_SIZE.HEIGHT}px`" class="cui-card" />
      </div>

      <CuiEmptyState
        v-else-if="!entries.length || !can('plugins:read')"
        :title="$t('plugins.page.empty')"
        :hint="searchQuery.trim() ? $t('plugins.page.no_matches_hint') : installs ? $t('plugins.page.empty_hint') : undefined"
      >
        <template #icon>
          <i-tabler:puzzle-filled />
        </template>
      </CuiEmptyState>

      <Card
        v-else-if="viewMode === 'table'"
        key="table"
        class="cui-card h-auto! self-start cui-selectable"
        :class="{ 'cui-selecting': selectionMode }"
        @click.capture="onTableClick"
      >
        <template #content>
          <CuiDataTable
            :value="entries"
            paginator
            striped-rows
            class="w-full"
            @row-click="(e: DataTableRowClickEvent) => !e.data.install && onRowClick(e.data.pluginName, e.originalEvent)"
          >
            <Column header="" header-class="p-2 pl-4 w-12 max-w-12 cui-select-only" class="p-2 pl-4 w-12 max-w-12 cui-select-only">
              <template #body="{ data }">
                <CuiSelectMark v-if="!data.install" :selected="selectedIds.has(data.pluginName)" />
              </template>
            </Column>

            <Column header="" header-class="p-2 pl-4 w-5 max-w-5" class="p-2 pl-4 w-5 max-w-5">
              <template #body="{ data }">
                <div class="flex items-center justify-center">
                  <CuiPluginInstallStatus v-if="progressFor(data)" :install="progressFor(data)!" />
                  <CuiPluginStatusBadge v-else :plugin-name="data.pluginName" />
                </div>
              </template>
            </Column>

            <Column field="displayName" sortable :sort-field="pluginSortName" :header="t('common.noun.plugin')" header-class="p-2 min-w-48" class="p-2 min-w-48">
              <template #body="{ data }">
                <div v-if="data.install" class="flex flex-col min-w-0 opacity-60">
                  <span class="font-bold text-color text-sm truncate">{{ data.displayName }}</span>
                  <span class="text-xs text-muted truncate">{{ data.pluginName }}</span>
                </div>
                <RouterLink
                  v-else
                  :to="`/plugins/${data.pluginName}`"
                  :data-plugin="data.pluginName"
                  class="flex flex-col min-w-0"
                  :class="{ 'opacity-60': progressFor(data) }"
                >
                  <div class="flex items-center gap-3 min-w-0">
                    <span class="font-bold text-color text-sm truncate">{{ data.displayName || data.pluginName }}</span>
                    <i-icon-park-solid:up-c
                      v-if="updates[data.pluginName]?.updateAvailable"
                      v-tooltip="{ value: $t('updates.app.available') }"
                      class="text-green-500 shrink-0"
                    />
                  </div>
                  <span class="text-xs text-muted truncate">{{ data.pluginName }}</span>
                </RouterLink>
              </template>
            </Column>

            <Column field="installedVersion" sortable :header="t('common.field.version')" header-class="p-2" class="p-2">
              <template #body="{ data }">
                <CuiPluginInstallLabel v-if="progressFor(data)" :install="progressFor(data)!" />
                <div v-else class="flex flex-col">
                  <span class="text-sm">v{{ data.installedVersion || data.latestVersion }}</span>
                  <span v-if="updates[data.pluginName]?.updateAvailable" class="text-xs text-green-500">v{{ updates[data.pluginName]?.latestVersion }}</span>
                </div>
              </template>
            </Column>

            <Column header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
              <template #body="{ data }">
                <CuiPluginInstallActions v-if="data.install" :install="data.install" class="justify-end" />
                <CuiPluginTableActions v-else :plugin="data" :selection-mode @start-selection="selectPlugin(data.pluginName)" />
              </template>
            </Column>
          </CuiDataTable>
        </template>
      </Card>

      <div
        v-else
        key="content"
        class="grid w-full gap-2"
        :style="{
          gridTemplateColumns: `repeat(auto-fill, minmax(${smBreakpoint ? '100%' : '450px'}, 1fr))`,
        }"
      >
        <template v-for="entry in entries" :key="entry.pluginName">
          <CuiPluginInstallCard v-if="entry.install" :install="entry.install" />
          <CuiPluginCard
            v-else
            :plugin="entry as CameraUiPlugin"
            :selection-mode="selectionMode"
            :selected="selectedIds.has(entry.pluginName)"
            @select="toggleSelection(entry.pluginName)"
            @start-selection="selectPlugin(entry.pluginName)"
          />
        </template>
      </div>
    </Transition>

    <CuiFloatingButtonGroup :force-visible="selectionMode">
      <CuiFabMenu
        v-if="edits && (selectionMode || filteredPlugins.length)"
        v-model:open="selectionMode"
        :count="selectedIds.size"
        :label="t('plugins.page.select')"
        :close-label="$t('common.action.cancel_selection')"
        @select-all="!allSelected && toggleSelectAll()"
        @delete="installs && selectedIds.size && !bulkBusy && !updatesRunActive && bulkUninstallSelected()"
      >
        <CuiFloatingButton
          v-if="installs && selectedIds.size"
          :tooltip-props="{ value: t('plugins.uninstall.selected') }"
          :button-props="{ severity: 'danger', disabled: bulkBusy || updatesRunActive }"
          :icon="TrashIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="bulkUninstallSelected"
        />
        <CuiFloatingButton
          v-if="selectedIds.size"
          :tooltip-props="{ value: t('common.action.disable_selected') }"
          :button-props="{ severity: 'secondary', disabled: bulkBusy || updatesRunActive }"
          :icon="StopIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="bulkDisableSelected"
        />
        <CuiFloatingButton
          v-if="selectedIds.size"
          :tooltip-props="{ value: t('common.action.enable_selected') }"
          :button-props="{ severity: 'secondary', disabled: bulkBusy || updatesRunActive }"
          :icon="PlayIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="bulkEnableSelected"
        />
        <CuiFloatingButton
          v-if="mayUpdate && selectedWithUpdates.length"
          :tooltip-props="{ value: t('plugins.update.selected') }"
          :button-props="{ severity: 'secondary', disabled: bulkBusy || updatesRunActive }"
          :icon="UpdateIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="bulkUpdateSelected"
        />
        <CuiFloatingButton
          :tooltip-props="{ value: allSelected ? $t('common.action.deselect_all') : $t('common.action.select_all') }"
          :button-props="{ severity: allSelected ? 'primary' : 'secondary' }"
          :icon="SelectAllIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="toggleSelectAll"
        />
      </CuiFabMenu>
      <CuiFloatingButton
        v-if="installs"
        :tooltip-props="{ value: $t('plugins.page.search_store') }"
        :button-props="{ class: 'text-white' }"
        :icon="PlusIcon"
        :icon-props="{ width: '30px', height: '30px' }"
        @click="openPluginDialog"
      />
    </CuiFloatingButtonGroup>
  </div>
</template>

<script lang="ts" setup>
import StopIcon from '~icons/carbon/stop-filled';
import SelectAllIcon from '~icons/fluent/select-all-on-20-filled';
import UpdateIcon from '~icons/material-symbols/deployed-code-update';
import TrashIcon from '~icons/mdi/delete-outline';
import GridIcon from '~icons/mingcute/grid-fill';
import TableIcon from '~icons/mingcute/table-2-line';
import PlayIcon from '~icons/solar/play-bold';
import PlusIcon from '~icons/typcn/plus';

import type { PluginEntry } from '@/components/CuiPluginCard/types.js';
import type { CameraUiPlugin, IConfig, INpmPluginState, PluginsProgress } from '@shared/types';
import type { DataTableRowClickEvent } from 'openvue';

import { orderBy } from '@camera.ui/common/utils';

import { ConfigQuery } from '@/api/routes/config.js';
import { bulkDisablePluginsFn, bulkEnablePluginsFn, bulkInstallPluginsFn, bulkUninstallPluginsFn, getPluginUpdateFn, PluginsQuery } from '@/api/routes/plugins.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { isSelectClick } from '@/common/entryMenu.js';
import { PLUGIN_CARD_SIZE } from '@/components/CuiPluginCard/types.js';
import { useBulkReport } from '@/composables/useBulkReport.js';
import { useCardSelection } from '@/composables/useCardSelection.js';
import { usePluginUpdates } from '@/composables/usePluginUpdates.js';

const PluginSearchDialog = asyncComponent(() => import('@/components/CuiDialog/templates/PluginSearch/PluginSearch.vue'));

const FINISHING_MS = 5_000;

const pluginsQuery = new PluginsQuery();
const configQuery = new ConfigQuery();

const dialog = useCuiDialog();
const toast = useCuiToast();
const { t } = useI18n();
const reportBulk = useBulkReport('plugins.message.selected_failed');
const { smBreakpoint } = useSharedCuiBreakpoint();
const { phoneChrome } = useSharedCuiStates();
const { width: windowWidth, height: windowHeight } = useSharedWindowSize();
const { progressOf, startUpdate } = usePluginUpdates();
const updatesSocket = useUpdatesSocket();
const { queue, installs: allInstalls } = usePluginInstalls();

const uiStore = useUiStore();
const { uiSettings } = storeToRefs(uiStore);

const { data: plugins, isBusy: pluginsLoading } = pluginsQuery.getPluginsQuery({ page: 1, pageSize: -1 });
const { data: config } = configQuery.getConfigQuery(true);
const { mutateAsync: patchConfig } = configQuery.patchConfigQuery();
const { mutate: installLocalPlugin, isPending: installingLocal } = pluginsQuery.installLocalPluginQuery();
const { open: openFileDialog, onChange: onFileChosen } = useFileDialog({ accept: '.tgz,.tar.gz', multiple: false, reset: true });

const menuRef = useTemplateRef('menuRef');

const searchQuery = ref('');
const updates = ref<Record<string, INpmPluginState | undefined>>({});
const finishing = shallowRef<PluginsProgress[]>([]);
const updateAllRunning = ref(false);

const { selectionMode, selectedIds, selectedItems, allSelected, bulkBusy, exitSelectionMode, toggleSelectAll, toggleSelection } = useCardSelection(
  () => filteredPlugins.value,
  (plugin) => plugin.pluginName,
);

const edits = computed(() => can('plugins:write'));
const installs = computed(() => can('plugins_install:write'));
const mayUpdate = computed(() => canOneOf(['updates:write', 'plugins_install:write']));

const updatesRunActive = computed(() => updatesSocket.status.value?.runActive === true);

const menuItems = computed(() => [
  {
    key: 'betaVersions',
    label: t('plugins.install.beta_versions'),
    description: t('plugins.install.beta_versions_hint'),
    toggle: true,
    toggleState: (config.value as IConfig | undefined)?.plugins?.betaVersions ?? false,
    onClick: toggleBetaVersions,
  },
  {
    key: 'allowBuildScripts',
    label: t('plugins.install.allow_build_scripts'),
    description: t('plugins.install.allow_build_scripts_hint'),
    toggle: true,
    toggleState: (config.value as IConfig | undefined)?.plugins?.allowBuildScripts ?? false,
    onClick: toggleAllowBuildScripts,
  },
]);

const isLoading = computed(() => pluginsLoading.value && !plugins.value);

const viewMode = computed(() => uiSettings.value.plugins.view);

const filteredPlugins = computed(() => {
  return (plugins.value?.result ?? []).filter(matchesSearch);
});

const entries = computed<PluginEntry[]>(() => {
  const installing: PluginEntry[] = [
    ...allInstalls.value,
    ...finishing.value.filter((entry) => !allInstalls.value.some((other) => other.pluginName === entry.pluginName)),
  ]
    .filter((entry) => !plugins.value?.result.some((plugin) => plugin.pluginName === entry.pluginName))
    .map((install) => ({ pluginName: install.pluginName, displayName: install.info?.displayName ?? install.pluginName, install }))
    .filter(matchesSearch);

  return installing.length ? orderBy([...filteredPlugins.value, ...installing], ['displayName'], ['asc']) : filteredPlugins.value;
});

const updatablePlugins = computed(() => (plugins.value?.result ?? []).filter((p) => updates.value[p.pluginName]?.updateAvailable));

const selectedWithUpdates = computed(() => selectedItems.value.filter((p) => updates.value[p.pluginName]?.updateAvailable));

const skeletonCount = computed(() => {
  const cols = smBreakpoint.value ? 1 : Math.max(1, Math.floor(windowWidth.value / 450));
  const rows = Math.max(1, Math.ceil(windowHeight.value / (PLUGIN_CARD_SIZE.HEIGHT + 8)));
  return cols * rows;
});

watch(queue, (now, before) => {
  const gone = before.filter((entry) => entry.action === 'install' && entry.status === 'running' && !now.some((other) => other.pluginName === entry.pluginName));
  if (gone.length) {
    finishing.value = [...finishing.value, ...gone];
    setTimeout(() => {
      finishing.value = finishing.value.filter((entry) => !gone.includes(entry));
    }, FINISHING_MS);
  }

  pluginsQuery.queryClient.refetchQueries({ queryKey: ['pluginsList'] });
});

onFileChosen((files) => {
  const file = files?.[0];
  if (file) installLocalPlugin({ file });
});

function matchesSearch(entry: PluginEntry): boolean {
  const q = searchQuery.value.toLowerCase().trim();
  return !q || entry.pluginName.toLowerCase().includes(q) || Boolean(entry.displayName?.toLowerCase().includes(q));
}

function progressFor(entry: PluginEntry): PluginsProgress | undefined {
  return entry.install ?? progressOf(entry.pluginName);
}

function onTableClick(event: MouseEvent) {
  const link = (event.target as HTMLElement).closest<HTMLElement>('a[data-plugin]');
  if (!link || !(selectionMode.value || (edits.value && isSelectClick(event)))) return;
  event.preventDefault();
  event.stopPropagation();
  onRowClick(link.dataset.plugin!, event);
}

function onRowClick(pluginName: string, event?: Event) {
  if (selectionMode.value) toggleSelection(pluginName);
  else if (isSelectClick(event)) selectPlugin(pluginName);
}

function selectPlugin(name: string) {
  if (!edits.value) return;
  selectionMode.value = true;
  if (!selectedIds.value.has(name)) toggleSelection(name);
}

function toggleViewMode() {
  uiSettings.value.plugins.view = viewMode.value === 'cards' ? 'table' : 'cards';
}

async function loadUpdates() {
  const list = plugins.value?.result ?? [];
  await Promise.all(
    list.map(async (plugin) => {
      updates.value[plugin.pluginName] = await pluginsQuery.queryClient
        .fetchQuery({
          queryKey: ['plugins', plugin.pluginName, 'update'],
          queryFn: ({ signal }) => getPluginUpdateFn({ pluginName: plugin.pluginName, signal }),
          staleTime: 60_000,
        })
        .catch(() => undefined);
    }),
  );
}

async function refreshAfterUpdates() {
  await pluginsQuery.queryClient.refetchQueries({ queryKey: ['pluginsList'] });
  await pluginsQuery.queryClient.refetchQueries({ queryKey: ['plugins'] });
  await loadUpdates();
}

function pluginSortName(plugin: CameraUiPlugin): string {
  return plugin.displayName || plugin.pluginName;
}

async function runBulkUpdate(targets: CameraUiPlugin[]): Promise<{ done: number; failed: string[] }> {
  const entries = targets
    .map((plugin) => ({ plugin, version: updates.value[plugin.pluginName]?.latestVersion }))
    .filter((entry): entry is { plugin: CameraUiPlugin; version: string } => Boolean(entry.version));
  if (!entries.length) return { done: 0, failed: [] };

  const bulk = bulkInstallPluginsFn({ plugins: entries.map((entry) => ({ pluginname: entry.plugin.pluginName, pluginversion: entry.version })) });

  const failed: string[] = [];
  let done = 0;

  await Promise.all(
    entries.map(async ({ plugin, version }) => {
      const ok = await startUpdate(plugin.pluginName, version, async () => {
        const result = await bulk;
        const failure = result.failed.find((entry) => entry.id === plugin.pluginName);
        if (failure) throw new Error(failure.error);
      });
      if (ok) done++;
      else failed.push(plugin.displayName || plugin.pluginName);
    }),
  );

  return { done, failed };
}

async function handleUpdateAll() {
  if (updateAllRunning.value) return;
  updateAllRunning.value = true;

  let done = 0;
  let failed: string[] = [];

  try {
    ({ done, failed } = await runBulkUpdate([...updatablePlugins.value]));
  } finally {
    updateAllRunning.value = false;
  }

  await refreshAfterUpdates();

  if (failed.length) {
    toast.add({
      severity: 'error',
      summary: t('plugins.update.failed', { count: failed.length }),
      detail: failed.join(', '),
      life: 8000,
    });
  }
  if (done) {
    toast.add({ severity: 'success', detail: t('plugins.update.done', { count: done }), life: 5000 });
  }
}

function failedLabels(targets: CameraUiPlugin[], failed: { id: string; error: string }[]): string[] {
  return targets.filter((plugin) => failed.some((entry) => entry.id === plugin.pluginName)).map((plugin) => plugin.displayName || plugin.pluginName);
}

async function bulkUpdateSelected() {
  bulkBusy.value = true;
  let done = 0;
  let failed: string[] = [];
  try {
    ({ done, failed } = await runBulkUpdate([...selectedWithUpdates.value]));
  } finally {
    bulkBusy.value = false;
  }
  await refreshAfterUpdates();
  exitSelectionMode();
  reportBulk(done, failed, 'plugins.update.done');
}

async function bulkEnableSelected() {
  const targets = [...selectedItems.value];
  bulkBusy.value = true;
  try {
    const result = await bulkEnablePluginsFn({ pluginNames: targets.map((plugin) => plugin.pluginName) });
    await refreshAfterUpdates();
    exitSelectionMode();
    reportBulk(result.succeeded.length, failedLabels(targets, result.failed), 'plugins.message.selected_enabled');
  } catch (error: any) {
    toast.add({ severity: 'error', detail: error?.response?.data?.message ?? error?.message ?? String(error), life: 5000 });
  } finally {
    bulkBusy.value = false;
  }
}

async function bulkDisableSelected() {
  const targets = [...selectedItems.value];
  bulkBusy.value = true;
  try {
    const result = await bulkDisablePluginsFn({ pluginNames: targets.map((plugin) => plugin.pluginName) });
    await refreshAfterUpdates();
    exitSelectionMode();
    reportBulk(result.succeeded.length, failedLabels(targets, result.failed), 'plugins.message.selected_disabled');
  } catch (error: any) {
    toast.add({ severity: 'error', detail: error?.response?.data?.message ?? error?.message ?? String(error), life: 5000 });
  } finally {
    bulkBusy.value = false;
  }
}

function bulkUninstallSelected() {
  const targets = [...selectedItems.value];
  dialog.openTextDialog({
    data: {
      title: t('common.message.confirm'),
      contentText: t('plugins.uninstall.selected_confirm', { count: targets.length }),
      confirmText: t('common.action.uninstall'),
      confirmButtonProps: {
        severity: 'danger',
      },
    },
    onConfirm: async () => {
      bulkBusy.value = true;
      try {
        const result = await bulkUninstallPluginsFn({ pluginNames: targets.map((plugin) => plugin.pluginName) });
        await refreshAfterUpdates();
        exitSelectionMode();
        reportBulk(result.succeeded.length, failedLabels(targets, result.failed), 'plugins.message.selected_uninstalled');
      } catch (error: any) {
        toast.add({ severity: 'error', detail: error?.response?.data?.message ?? error?.message ?? String(error), life: 5000 });
      } finally {
        bulkBusy.value = false;
      }
    },
  });
}

async function toggleAllowBuildScripts() {
  const current = config.value;
  if (!current || typeof current === 'string') return;

  const next: IConfig = {
    ...current,
    plugins: { ...current.plugins, allowBuildScripts: !current.plugins?.allowBuildScripts },
  };

  await patchConfig({ configData: JSON.stringify(next) });
}

async function toggleBetaVersions() {
  const current = config.value;
  if (!current || typeof current === 'string') return;

  const next: IConfig = {
    ...current,
    plugins: { ...current.plugins, betaVersions: !current.plugins?.betaVersions },
  };

  await patchConfig({ configData: JSON.stringify(next) });
}

function openPluginDialog() {
  dialog.openComponentDialog(PluginSearchDialog, {
    data: {
      title: t('plugins.install.search_title'),
      contentProps: {},
      hideConfirmButton: true,
      fullscreen: true,
    },
  });
}

watch(
  () => plugins.value?.result,
  (list) => {
    if (list?.length) loadUpdates();
  },
  { immediate: true },
);

const unsubscribeUpdatesSync = pluginsQuery.queryClient.getQueryCache().subscribe((event) => {
  const [root, name, kind] = event.query.queryKey;
  if (root !== 'plugins' || kind !== 'update' || typeof name !== 'string') return;
  const data = event.query.state.data as INpmPluginState | undefined;
  if (data) updates.value[name] = data;
});

onUnmounted(unsubscribeUpdatesSync);
</script>

<style scoped></style>
