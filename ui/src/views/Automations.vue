<template>
  <div class="flex flex-col">
    <h1 v-if="!phoneChrome" class="page-title">
      {{ t('common.noun.automations') }}
    </h1>

    <CuiTopbarSlot position="left">
      <CuiTopbarBack fallback="/menu" />
    </CuiTopbarSlot>

    <CuiEditGate :editable="edits" />

    <div class="flex gap-2 mb-4">
      <IconField class="flex-1">
        <InputIcon>
          <i-carbon:search class="w-4 h-4" />
        </InputIcon>
        <InputText v-model="searchQuery" :placeholder="t('automations.page.search')" class="w-full" />
      </IconField>
      <Button
        v-if="edits"
        v-tooltip.left="{ value: t('automations.store.browse') }"
        severity="secondary"
        outlined
        class="cui-button cui-button-field shrink-0"
        @click="openStore"
      >
        <template #icon>
          <i-mdi:store-search class="w-4.5 h-4.5" />
        </template>
      </Button>
      <Button
        v-if="edits"
        v-tooltip="{ value: t('automations.blueprint.import_file') }"
        severity="secondary"
        outlined
        class="cui-button cui-button-field shrink-0"
        @click="triggerImport"
      >
        <template #icon>
          <i-carbon:download class="w-4.5 h-4.5" />
        </template>
      </Button>
      <Button
        v-if="reads"
        v-tooltip="{ value: t('automations.variable.title') }"
        severity="secondary"
        outlined
        class="cui-button cui-button-field shrink-0"
        @click="openVariables"
      >
        <template #icon>
          <i-mdi:variable-box class="w-4.5 h-4.5" />
        </template>
      </Button>
      <input ref="fileInputRef" type="file" accept=".json" class="hidden" @change="onFileSelected" />
    </div>

    <Transition name="fade-2" mode="out-in">
      <div
        v-if="isLoading"
        key="loading"
        class="grid w-full gap-2"
        :style="{
          gridTemplateColumns: `repeat(auto-fill, minmax(${smBreakpoint ? '100%' : `${CARD_MIN_WIDTH}px`}, 1fr))`,
        }"
      >
        <Skeleton v-for="i in skeletonCount" :key="i" :height="`${CARD_HEIGHT}px`" class="cui-card" />
      </div>

      <div
        v-else-if="filteredFlows.length"
        key="content"
        ref="gridRef"
        class="grid w-full gap-2"
        :style="{
          gridTemplateColumns: `repeat(auto-fill, minmax(${smBreakpoint ? '100%' : `${CARD_MIN_WIDTH}px`}, 1fr))`,
        }"
      >
        <CuiAutomationFlowCard
          v-for="flow in filteredFlows"
          :key="flow._id"
          :flow
          :selection-mode="selectionMode"
          :selected="selectedIds.has(flow._id)"
          :data-flow-id="flow._id"
          @click="onCardClick(flow._id, $event)"
          @more="entryMenu.openFrom"
          @toggle="(val: boolean) => patchFlow({ id: flow._id, data: { enabled: val } })"
        />
      </div>

      <CuiEmptyState v-else key="empty" :title="t('automations.page.empty')" :hint="edits ? t('automations.page.empty_hint') : undefined">
        <template #icon>
          <i-material-symbols:automation />
        </template>
      </CuiEmptyState>
    </Transition>

    <CuiFloatingButtonGroup :force-visible="selectionMode">
      <CuiFabMenu
        v-if="selectionMode || editableFlows.length"
        v-model:open="selectionMode"
        :count="selectedIds.size"
        :label="t('automations.page.select')"
        :close-label="t('common.action.cancel_selection')"
        @select-all="!allSelected && toggleSelectAll()"
        @delete="confirmBulkDelete"
      >
        <CuiFloatingButton
          v-if="selectedIds.size"
          :tooltip-props="{ value: t('common.action.delete_selected') }"
          :button-props="{ severity: 'danger', disabled: bulkBusy }"
          :icon="TrashIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="confirmBulkDelete"
        />
        <CuiFloatingButton
          v-if="selectedIds.size"
          :tooltip-props="{ value: allSelectedDisabled ? t('common.action.enable_selected') : t('common.action.disable_selected') }"
          :button-props="{ severity: 'secondary', disabled: bulkBusy }"
          :icon="allSelectedDisabled ? PlayIcon : PauseIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="bulkToggleEnabled"
        />
        <CuiFloatingButton
          :tooltip-props="{ value: allSelected ? t('common.action.deselect_all') : t('common.action.select_all') }"
          :button-props="{ severity: allSelected ? 'primary' : 'secondary' }"
          :icon="SelectAllIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="toggleSelectAll"
        />
      </CuiFabMenu>
      <CuiFloatingButton
        v-if="edits"
        :tooltip-props="{ value: t('automations.page.create') }"
        :button-props="{ class: 'text-white' }"
        :icon="PlusIcon"
        :icon-props="{ width: '30px', height: '30px' }"
        @click="createNewFlow"
      />
    </CuiFloatingButtonGroup>
  </div>
</template>

<script lang="ts" setup>
import SelectAllIcon from '~icons/fluent/select-all-on-20-filled';
import CheckCircleIcon from '~icons/mdi/check-circle-outline';
import TrashIcon from '~icons/mdi/delete-outline';
import HistoryIcon from '~icons/mdi/history';
import EditIcon from '~icons/mdi/pencil-outline';
import PauseIcon from '~icons/mdi/pause';
import PlayIcon from '~icons/mdi/play';
import PlusIcon from '~icons/typcn/plus';

import { AutomationsQuery } from '@/api/routes/automations.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { isSelectClick } from '@/common/entryMenu.js';
import { useCardSelection } from '@/composables/useCardSelection.js';

import type { AutomationStoreBlueprint, CuiAutomationRunsDialogProps } from '@/components/CuiAutomation/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';

const AutomationStoreDialog = asyncComponent(() => import('@/components/CuiDialog/templates/AutomationStore/AutomationStore.vue'));
const AutomationImportDialog = asyncComponent(() => import('@/components/CuiDialog/templates/AutomationImport/AutomationImport.vue'));
const CuiAutomationVariablesDialog = asyncComponent(() => import('@/components/CuiAutomation/CuiAutomationVariablesDialog.vue'));
const CuiAutomationRunsDialog = asyncComponent(() => import('@/components/CuiAutomation/CuiAutomationRunsDialog.vue'));

const automationsQuery = new AutomationsQuery();

const router = useRouter();
const dialog = useCuiDialog();
const toast = useCuiToast();
const { t } = useI18n();
const { smBreakpoint } = useSharedCuiBreakpoint();
const { phoneChrome } = useSharedCuiStates();
const { width: windowWidth, height: windowHeight } = useSharedWindowSize();

const { data: flowsData, isBusy: isLoading } = automationsQuery.getAutomationsQuery();
const { mutateAsync: patchFlow } = automationsQuery.patchAutomationQuery();
const { mutateAsync: bulkPatchFlows } = automationsQuery.bulkPatchAutomationsQuery();
const { mutateAsync: bulkRemoveFlows, isPending: isDeleting } = automationsQuery.bulkDeleteAutomationsQuery();

const CARD_MIN_WIDTH = 350;
const CARD_HEIGHT = 82;

const searchQuery = ref('');
const fileInputRef = useTemplateRef<HTMLInputElement>('fileInputRef');
const gridRef = useTemplateRef<HTMLElement>('gridRef');

const reads = computed(() => can('automations:read'));
const edits = computed(() => can('automations:write'));

const flows = computed(() => flowsData.value ?? []);

const skeletonCount = computed(() => {
  const cols = smBreakpoint.value ? 1 : Math.max(1, Math.floor(windowWidth.value / CARD_MIN_WIDTH));
  const rows = Math.max(1, Math.ceil(windowHeight.value / (CARD_HEIGHT + 8)));
  return cols * rows;
});

const filteredFlows = computed(() => {
  const query = searchQuery.value.toLowerCase().trim();
  if (!query) return flows.value;
  return flows.value.filter((f) => f.name.toLowerCase().includes(query));
});

const editableFlows = computed(() => (edits.value ? filteredFlows.value.filter((flow) => !flow.lockedBy) : []));

const { selectionMode, selectedIds, selectedItems, allSelected, bulkBusy, exitSelectionMode, toggleSelectAll, toggleSelection } = useCardSelection(
  editableFlows,
  (flow) => flow._id,
);

const allSelectedDisabled = computed(() => selectedItems.value.length > 0 && selectedItems.value.every((flow) => !flow.enabled));

const entryMenu = useEntryMenu(gridRef, {
  selector: '[data-flow-id]',
  enabled: () => !selectionMode.value,
  items: flowMenuItems,
});

function flowMenuItems(entry: HTMLElement): MenuItem[] {
  const id = entry.dataset.flowId;
  if (!id) return [];
  const editable = isEditable(id);
  return [
    { key: 'edit', label: t('common.action.edit'), icon: EditIcon, hide: !editable, onClick: () => openFlow(id) },
    { key: 'history', label: t('common.section.history'), icon: HistoryIcon, hide: !reads.value, onClick: () => openRunHistory(id) },
    { key: 'select', label: t('common.action.select'), icon: CheckCircleIcon, hide: !editable, onClick: () => selectFlow(id) },
    {
      key: 'delete',
      label: t('automations.delete.action'),
      icon: TrashIcon,
      hide: !editable,
      buttonProps: { severity: 'danger' },
      onClick: () => confirmDelete([id]),
    },
  ];
}

function isEditable(flowId: string): boolean {
  return editableFlows.value.some((flow) => flow._id === flowId);
}

function selectFlow(flowId: string) {
  selectionMode.value = true;
  if (!selectedIds.value.has(flowId)) toggleSelection(flowId);
}

function onCardClick(flowId: string, event: MouseEvent) {
  if (!selectionMode.value && isEditable(flowId) && isSelectClick(event)) {
    selectFlow(flowId);
    return;
  }
  if (selectionMode.value) {
    if (isEditable(flowId)) toggleSelection(flowId);
  } else if (reads.value) {
    openFlow(flowId);
  }
}

async function bulkToggleEnabled() {
  if (!selectedItems.value.length || bulkBusy.value) return;
  const enabled = allSelectedDisabled.value;
  const ids = selectedItems.value.filter((flow) => flow.enabled !== enabled).map((flow) => flow._id);
  if (!ids.length) return;
  bulkBusy.value = true;
  try {
    await bulkPatchFlows({ ids, data: { enabled } });
  } finally {
    bulkBusy.value = false;
  }
}

function confirmBulkDelete() {
  if (!selectedItems.value.length || bulkBusy.value) return;
  confirmDelete(selectedItems.value.map((flow) => flow._id));
}

function confirmDelete(ids: string[]) {
  dialog.openTextDialog({
    data: {
      title: t('automations.delete.action'),
      contentText: t('automations.delete.confirm_selected', { count: ids.length }),
      confirmText: t('automations.delete.action'),
      confirmButtonProps: { severity: 'danger' },
      loading: isDeleting,
    },
    onConfirm: async () => {
      bulkBusy.value = true;
      try {
        const { failed } = await bulkRemoveFlows({ ids });
        if (failed.length) {
          toast.add({ severity: 'error', detail: t('automations.delete.failed', { count: failed.length }), life: 5000 });
        }
        exitSelectionMode();
      } finally {
        bulkBusy.value = false;
      }
    },
  });
}

function openFlow(flowId: string) {
  router.push(`/automations/${flowId}`);
}

function createNewFlow() {
  router.push('/automations/new');
}

function openStore() {
  dialog.openComponentDialog(AutomationStoreDialog, {
    data: {
      title: t('automations.store.browse'),
      contentProps: {},
      hideConfirmButton: true,
      fullscreen: true,
    },
  });
}

function openImportWizard(blueprint: AutomationStoreBlueprint) {
  // loose generic, DeepMaybeRef over the vue flow node type is too deep to instantiate
  dialog.openComponentDialog<Record<string, unknown>>(AutomationImportDialog, {
    data: {
      title: t('automations.blueprint.title'),
      confirmText: t('automations.blueprint.import'),
      contentProps: { blueprint },
    },
  });
}

function openRunHistory(flowId: string) {
  dialog.openComponentDialog<CuiAutomationRunsDialogProps>(CuiAutomationRunsDialog, {
    data: {
      title: t('common.section.history'),
      contentProps: { flowId },
      hideConfirmButton: true,
    },
  });
}

function openVariables() {
  dialog.openComponentDialog(CuiAutomationVariablesDialog, {
    data: {
      title: t('automations.variable.title'),
      contentProps: {},
      hideConfirmButton: true,
    },
  });
}

function triggerImport() {
  fileInputRef.value?.click();
}

async function onFileSelected(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  try {
    const text = await file.text();
    const blueprint = JSON.parse(text) as AutomationStoreBlueprint;

    if (!blueprint.version || !blueprint.nodes || !blueprint.edges) {
      toast.add({ severity: 'error', detail: t('automations.blueprint.invalid_file'), life: 3000 });
      return;
    }

    openImportWizard(blueprint);
  } catch {
    toast.add({ severity: 'error', detail: t('automations.blueprint.invalid_file'), life: 3000 });
  }

  if (fileInputRef.value) fileInputRef.value.value = '';
}
</script>
