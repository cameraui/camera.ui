<template>
  <div class="flex flex-col">
    <h1 v-if="!phoneChrome" class="page-title">{{ $t('views.instances.title') }}</h1>

    <CuiTopbarSlot position="left">
      <CuiTopbarBack fallback="/menu" />
    </CuiTopbarSlot>

    <div class="flex gap-2 mb-4">
      <IconField class="flex-1">
        <InputIcon>
          <i-carbon:search class="w-4 h-4" />
        </InputIcon>
        <InputText v-model="searchQuery" :placeholder="t('views.instances.search')" class="w-full" />
      </IconField>
      <Button
        v-if="identity?.certificateFingerprint"
        v-tooltip.left="{ value: t('views.instances.own_fingerprint') }"
        :aria-label="t('views.instances.own_fingerprint')"
        severity="secondary"
        outlined
        class="cui-button cui-button-field shrink-0"
        @click="openFingerprint(identity.certificateFingerprint)"
      >
        <template #icon>
          <i-mdi:fingerprint class="w-4.5 h-4.5" />
        </template>
      </Button>
    </div>

    <Transition name="fade-2" mode="out-in">
      <div
        v-if="instancesPending"
        key="loading"
        class="grid w-full gap-2 p-px"
        :style="{
          gridTemplateColumns: `repeat(auto-fill, minmax(${smBreakpoint ? '100%' : `${CARD_MIN_WIDTH}px`}, 1fr))`,
        }"
      >
        <Skeleton v-for="i in skeletonCount" :key="i" :height="`${INSTANCE_CARD_HEIGHT}px`" class="cui-card" />
      </div>

      <div
        v-else-if="filteredInstances.length"
        key="content"
        ref="gridRef"
        class="grid w-full gap-2 p-px"
        :style="{
          gridTemplateColumns: `repeat(auto-fill, minmax(${smBreakpoint ? '100%' : `${CARD_MIN_WIDTH}px`}, 1fr))`,
        }"
      >
        <CuiInstanceCard
          v-for="instance in filteredInstances"
          :key="instance.id"
          :instance="instance"
          :selection-mode="selectionMode"
          :selected="selectedIds.has(instance.id)"
          :data-instance-id="instance.id"
          @click="onCardClick(instance, $event)"
          @toggle-favorite="toggleFavorite(instance.id)"
          @open-menu="entryMenu.openFrom"
        />
      </div>

      <CuiEmptyState v-else key="empty" :title="$t('views.instances.no_instances')" :hint="$t('views.instances.no_instances_hint')">
        <template #icon>
          <i-bxs:server />
        </template>
      </CuiEmptyState>
    </Transition>

    <CuiFloatingButtonGroup :force-visible="selectionMode">
      <CuiFabMenu
        v-if="selectionMode || allInstances.length"
        v-model:open="selectionMode"
        :count="selectedIds.size"
        :label="t('views.instances.select')"
        :close-label="t('components.form.tooltip.cancel_selection')"
        @select-all="!allSelected && toggleSelectAll()"
        @delete="selectedIds.size && confirmBulkRemove()"
      >
        <CuiFloatingButton
          v-if="selectedIds.size"
          :tooltip-props="{ value: t('views.instances.remove_selected') }"
          :button-props="{ severity: 'danger', disabled: bulkBusy }"
          :icon="TrashIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="confirmBulkRemove"
        />
        <CuiFloatingButton
          :tooltip-props="{ value: allSelected ? t('views.instances.deselect_all') : t('views.instances.select_all') }"
          :button-props="{ severity: allSelected ? 'primary' : 'secondary' }"
          :icon="SelectAllIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="toggleSelectAll"
        />
      </CuiFabMenu>
      <CuiFloatingButton
        :tooltip-props="{ value: $t('views.instances.add') }"
        :button-props="{ class: 'text-white' }"
        :icon="PlusIcon"
        :icon-props="{ width: '30px', height: '30px' }"
        @click="openAddDialog"
      />
    </CuiFloatingButtonGroup>
  </div>
</template>

<script setup lang="ts">
import { isEqual } from '@camera.ui/common/utils';
import SelectAllIcon from '~icons/fluent/select-all-on-20-filled';
import CheckCircleIcon from '~icons/mdi/check-circle-outline';
import TrashIcon from '~icons/mdi/delete-outline';
import EditIcon from '~icons/mdi/pencil-outline';
import TwoFactorIcon from '~icons/mdi/two-factor-authentication';
import PlusIcon from '~icons/typcn/plus';

import { certificateToConfirm, InstancesQuery, isUntrustedCertificate } from '@/api/routes/instances.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { isSelectClick } from '@/common/entryMenu.js';
import { useCardSelection } from '@/composables/useCardSelection.js';

import type { CreateInstancePayload, ServerStatus, UpdateInstancePayload } from '@/api/routes/instances.js';
import type { ServerFingerprintProps } from '@/components/CuiDialog/templates/ServerFingerprint/types.js';
import type { InstanceInfo } from '@/components/CuiInstanceCard/types.js';
import type { InstanceEntry, InstanceReachability } from '@/components/CuiInstanceSwitcher/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';

const EditInstanceDialog = asyncComponent(() => import('@/components/CuiDialog/templates/EditInstanceDialog/EditInstanceDialog.vue'));
const ServerFingerprintDialog = asyncComponent(() => import('@/components/CuiDialog/templates/ServerFingerprint/ServerFingerprint.vue'));

const instancesQuery = new InstancesQuery();

const { t } = useI18n();
const { smBreakpoint } = useSharedCuiBreakpoint();
const { phoneChrome } = useSharedCuiStates();
const { width: windowWidth, height: windowHeight } = useSharedWindowSize();
const dialog = useCuiDialog();
const toast = useCuiToast();

const instanceStore = useInstanceStore();

const instancesWithCredentials = computed(() => instanceStore.serverInstances.filter((si) => !!si.credentials));

const { data: instancesData, isPending: instancesPending } = instancesQuery.listQuery();
const { data: identity } = instancesQuery.identityQuery();
const { mutateAsync: createInstance } = instancesQuery.createMutation();
const { mutateAsync: updateInstance } = instancesQuery.updateMutation();
const { mutateAsync: deleteInstance } = instancesQuery.deleteMutation();
const { mutateAsync: bulkDeleteInstances } = instancesQuery.bulkDeleteMutation();
const { mutateAsync: toggleFavorite } = instancesQuery.toggleFavoriteMutation();
const statusQueries = instancesQuery.statusQueries(instancesWithCredentials);

const INSTANCE_CARD_HEIGHT = 176;
const CARD_MIN_WIDTH = 280;
const REACHABILITY_REFRESH_MS = 15_000;
let _reachabilityAbort: AbortController | undefined;

const gridRef = useTemplateRef<HTMLElement>('gridRef');
const isLoading = ref(false);
const searchQuery = ref('');
const browserReachable = reactive<Record<string, 'checking' | InstanceReachability>>({});

const skeletonCount = computed(() => {
  const cols = smBreakpoint.value ? 1 : Math.max(1, Math.floor(windowWidth.value / CARD_MIN_WIDTH));
  const rows = Math.max(1, Math.ceil(windowHeight.value / (INSTANCE_CARD_HEIGHT + 8)));
  return cols * rows;
});

const allInstances = computed(() => {
  let statusIndex = 0;
  return instanceStore.serverInstances.map((si): InstanceInfo => {
    const hasCredentials = !!si.credentials;

    if (!hasCredentials) {
      return {
        id: si.id,
        name: si.name,
        url: si.url,
        status: 'unknown',
        active: si.id === instanceStore.activeId,
        favorite: instanceStore.isFavorite(si.id),
        hasCredentials,
      };
    }

    const query = statusQueries.value[statusIndex++];
    const status: ServerStatus | undefined = query?.data;

    const ownServer = instanceStore.isOwnServer(si);
    const reachable = browserReachable[si.id];
    const connectionStatus = ownServer ? 'online' : reachable === undefined || reachable === 'checking' ? 'unknown' : reachable;

    return {
      id: si.id,
      name: si.name,
      url: si.url,
      status: connectionStatus,
      active: ownServer || si.id === instanceStore.activeId,
      favorite: instanceStore.isFavorite(si.id),
      hasCredentials,
      pending2fa: !!si.pending2fa,
      untrustedCertificate: isUntrustedCertificate(query?.error),
      version: status?.version,
      lastUpdatedAt: query?.dataUpdatedAt,
      cameras: status?.cameras,
      resources: status
        ? {
            cpuUsage: status.cpuUsage,
            memUsed: status.memUsed,
            memTotal: status.memTotal,
            diskUsed: status.diskUsed,
            diskTotal: status.diskTotal,
          }
        : undefined,
    };
  });
});

const filteredInstances = computed(() => {
  const q = searchQuery.value.toLowerCase().trim();
  if (!q) return allInstances.value;
  return allInstances.value.filter((i) => i.name.toLowerCase().includes(q) || i.url?.toLowerCase().includes(q));
});

const entryMenu = useEntryMenu(gridRef, {
  selector: '[data-instance-id]',
  enabled: () => !selectionMode.value,
  items: instanceMenuItems,
});

function instanceMenuItems(entry: HTMLElement): MenuItem[] {
  const instance = allInstances.value.find((item) => item.id === entry.dataset.instanceId);
  if (!instance) return [];
  return [
    {
      label: t('views.instances.two_factor_enter_code'),
      icon: TwoFactorIcon,
      hide: !instance.pending2fa,
      onClick: () => instanceStore.complete2FALogin(instance.id, instance.name),
    },
    {
      label: t('views.settings.edit'),
      icon: EditIcon,
      onClick: () => {
        const instanceEntry = toInstanceEntry(instance);
        if (instanceEntry) openEditDialog(instanceEntry);
      },
    },
    { label: t('components.form.button.select'), icon: CheckCircleIcon, onClick: () => selectInstance(instance) },
    { label: t('views.settings.remove'), icon: TrashIcon, buttonProps: { severity: 'danger' }, onClick: () => confirmRemove(instance.id) },
  ];
}

function selectInstance(instance: InstanceInfo) {
  selectionMode.value = true;
  if (!selectedIds.value.has(instance.id)) toggleSelection(instance.id);
}

function refreshReachability(): void {
  _reachabilityAbort?.abort();
  _reachabilityAbort = new AbortController();
  const { signal } = _reachabilityAbort;

  for (const si of instancesWithCredentials.value) {
    if (instanceStore.isOwnServer(si)) continue;
    if (browserReachable[si.id] === undefined) browserReachable[si.id] = 'checking';
    instanceStore
      .probeInstance(si.id, signal)
      .then((reachability) => {
        if (!signal.aborted) browserReachable[si.id] = reachability;
      })
      .catch(() => {
        if (!signal.aborted) browserReachable[si.id] = 'offline';
      });
  }
}

function toInstanceEntry(info: InstanceInfo): InstanceEntry | undefined {
  const si = instanceStore.serverInstances.find((s) => s.id === info.id);
  if (!si) return undefined;
  const tokenEntry = instanceStore.instanceTokens[si.id];
  return {
    id: si.id,
    name: si.name,
    url: si.url,
    hasCredentials: !!si.credentials,
    favorite: si.favorite ?? true,
    userData: tokenEntry?.userData ?? null,
    lastConnectedAt: tokenEntry?.lastConnectedAt ?? null,
    isHome: false,
  };
}

const { selectionMode, selectedIds, selectedItems, allSelected, bulkBusy, exitSelectionMode, toggleSelectAll, toggleSelection } = useCardSelection(
  filteredInstances,
  (instance) => instance.id,
);

function confirmBulkRemove() {
  if (!selectedItems.value.length || bulkBusy.value) return;
  const ids = selectedItems.value.map((instance) => instance.id);
  dialog.openTextDialog({
    data: {
      title: t('components.dialog.title.confirm'),
      contentText: t('views.instances.remove_selected_confirm', { count: ids.length }),
      confirmText: t('views.settings.instances.remove'),
      confirmButtonProps: { severity: 'danger' },
      loading: isLoading,
    },
    onConfirm: async () => {
      bulkBusy.value = true;
      isLoading.value = true;
      try {
        await bulkDeleteInstances({ ids });
        exitSelectionMode();
      } catch (error: any) {
        toast.add({ severity: 'error', detail: error, life: 3000 });
      } finally {
        bulkBusy.value = false;
        isLoading.value = false;
      }
    },
  });
}

function onCardClick(instance: InstanceInfo, event: MouseEvent) {
  if (!selectionMode.value && isSelectClick(event)) {
    selectInstance(instance);
    return;
  }
  if (selectionMode.value) {
    toggleSelection(instance.id);
    return;
  }
  if (instance.active || instance.status === 'offline') return;
  if (instance.pending2fa) {
    instanceStore.complete2FALogin(instance.id, instance.name);
    return;
  }
  if (instance.id === '__home__') {
    instanceStore.switchInstance(null);
  } else {
    instanceStore.switchInstance(instance.id);
  }
}

function openFingerprint(fingerprint: string) {
  dialog.openComponentDialog<ServerFingerprintProps>(ServerFingerprintDialog, {
    data: {
      title: t('views.instances.own_fingerprint'),
      hideCancelButton: true,
      hideConfirmButton: true,
      dialogContentClass: 'pb-6',
      contentProps: { fingerprint },
    },
    dialogSize: { desktop: { width: '520px', maxWidth: '90vw', maxHeight: '90vh' } },
  });
}

function openAddDialog() {
  dialog.openComponentDialog<{ currentName: string; hasCredentials: boolean }>(EditInstanceDialog, {
    data: {
      title: t('views.instances.add'),
      confirmText: t('components.form.button.add'),
      contentProps: {
        currentName: '',
        hasCredentials: false,
      },
    },
    onConfirm: async (result: { name: string; url: string; credentials: { username: string; password: string } } | null) => {
      if (!result) return;
      await addInstance({ name: result.name, url: result.url, credentials: result.credentials });
    },
  });
}

async function addInstance(payload: CreateInstancePayload) {
  try {
    const created = await createInstance(payload);
    if (created.requires2fa) {
      await instanceStore.complete2FALogin(created.id, created.name);
    }
  } catch (error: any) {
    if (!askToTrustCertificate(error, (fingerprint) => addInstance({ ...payload, certificateFingerprint: fingerprint }))) {
      toast.add({ severity: 'error', detail: error, life: 3000 });
    }
  }
}

function askToTrustCertificate(error: unknown, retry: (fingerprint: string) => Promise<void>): boolean {
  const certificate = certificateToConfirm(error);
  if (!certificate) return false;

  const text = certificate.previous
    ? t('views.instances.certificate_changed_text', { previous: certificate.previous, fingerprint: certificate.fingerprint })
    : t('views.instances.certificate_new_text', { fingerprint: certificate.fingerprint });
  dialog.openTextDialog({
    data: {
      title: t(certificate.previous ? 'views.instances.certificate_changed' : 'views.instances.certificate_new'),
      contentText: text,
      markdown: true,
      confirmText: t('views.instances.trust_certificate'),
      confirmButtonProps: certificate.previous ? { severity: 'danger' } : undefined,
    },
    onConfirm: () => retry(certificate.fingerprint),
  });
  return true;
}

function openEditDialog(instance: InstanceEntry) {
  dialog.openComponentDialog<{ currentName: string; currentUrl: string; hasCredentials: boolean }>(EditInstanceDialog, {
    data: {
      title: t('views.settings.instances.edit'),
      confirmText: t('components.form.button.save'),
      contentProps: {
        currentName: instance.name,
        currentUrl: instance.url,
        hasCredentials: instance.hasCredentials,
      },
    },
    onConfirm: async (result: { name: string; credentials?: { username: string; password: string } } | null) => {
      if (!result) return;
      await saveInstance(instance, { name: result.name !== instance.name ? result.name : undefined, credentials: result.credentials ?? undefined });
    },
  });
}

async function saveInstance(instance: InstanceEntry, data: UpdateInstancePayload) {
  try {
    const updated = await updateInstance({ id: instance.id, data });
    if (updated.requires2fa) {
      await instanceStore.complete2FALogin(updated.id, updated.name);
    }
  } catch (error: any) {
    if (!askToTrustCertificate(error, (fingerprint) => saveInstance(instance, { ...data, certificateFingerprint: fingerprint }))) {
      toast.add({ severity: 'error', detail: error, life: 3000 });
    }
  }
}

function confirmRemove(id: string) {
  dialog.openTextDialog({
    data: {
      title: t('components.dialog.title.confirm'),
      contentText: t('views.settings.instances.confirm_remove'),
      confirmText: t('views.settings.instances.remove'),
      confirmButtonProps: { severity: 'danger' },
      loading: isLoading,
    },
    onConfirm: async () => {
      isLoading.value = true;
      try {
        await deleteInstance(id);
      } catch (error: any) {
        toast.add({ severity: 'error', detail: error, life: 3000 });
      }
      isLoading.value = false;
    },
  });
}

watch(
  instancesData,
  (data) => {
    if (!data) return;
    // identical data would re-trigger the reachability watcher and probe twice
    if (!isEqual(instanceStore.serverInstances, data.instances)) {
      instanceStore.serverInstances = data.instances;
    }
    if (instanceStore.serverHomeId !== data.homeId) {
      instanceStore.serverHomeId = data.homeId;
    }
  },
  { immediate: true },
);

watch(instancesWithCredentials, refreshReachability, { immediate: true, deep: true });

useIntervalFn(refreshReachability, REACHABILITY_REFRESH_MS);

onBeforeUnmount(() => {
  _reachabilityAbort?.abort();
});
</script>
