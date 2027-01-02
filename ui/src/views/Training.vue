<template>
  <div class="flex flex-col h-full min-h-0">
    <h1 v-if="!phoneChrome" class="page-title">
      {{ $t('navigation.page.training') }}
    </h1>

    <CuiTopbarSlot position="left">
      <CuiTopbarBack fallback="/menu" />
    </CuiTopbarSlot>

    <CuiTopbarSlot position="center">
      <span class="font-semibold text-xl truncate">{{ $t('navigation.page.training') }}</span>
    </CuiTopbarSlot>

    <CuiEditGate :editable="edits" />

    <div class="flex gap-2 mb-4">
      <InputGroup class="flex-1">
        <IconField class="flex-1">
          <InputIcon>
            <i-carbon:search class="w-4 h-4" />
          </InputIcon>
          <InputText v-model="searchQuery" :placeholder="t('training.page.search')" class="w-full" />
        </IconField>
        <InputGroupAddon>
          <Button severity="secondary" text :class="statusFilter === 'all' ? 'text-color' : 'text-primary'" @click="statusMenuRef?.toggleMenu($event)">
            <template #icon>
              <i-mdi:filter-variant class="w-4 h-4" />
            </template>
          </Button>
        </InputGroupAddon>
        <InputGroupAddon>
          <Button severity="secondary" text class="text-color" @click="cameraMenuRef?.toggleMenu($event)">
            <template #icon>
              <i-mdi:chevron-down class="w-4 h-4 transform transition-transform duration-300" :class="{ 'rotate-180': cameraMenuRef?.isOpen }" />
            </template>
          </Button>
        </InputGroupAddon>
      </InputGroup>

      <Button
        v-tooltip.left="{ value: $t('training.submission.title') }"
        severity="secondary"
        outlined
        class="cui-button cui-button-field shrink-0"
        @click="openSubmissions"
      >
        <template #icon>
          <i-mdi:cloud-check-outline class="w-4.5 h-4.5" />
        </template>
      </Button>

      <Button
        v-if="edits"
        v-tooltip.left="{ value: $t('training.collect.title') }"
        severity="secondary"
        outlined
        class="cui-button cui-button-field shrink-0"
        @click="settingsMenuRef?.toggleMenu($event)"
      >
        <template #icon>
          <i-carbon:settings class="w-4.5 h-4.5" />
        </template>
      </Button>
    </div>

    <DefineVerifyHint>
      <div class="cui-card h-auto! shrink-0 px-3 py-2 mb-4 flex items-center gap-3">
        <i-mdi:information-outline class="w-5 h-5 text-primary shrink-0" />
        <span class="flex-1 text-sm">{{ $t('training.page.hint') }}</span>
      </div>
    </DefineVerifyHint>

    <div v-if="uploadBanner" class="cui-card h-auto! shrink-0 px-3 py-2 mb-4 flex items-center gap-3">
      <template v-if="uploadBanner.active">
        <i-svg-spinners:ring-resize class="w-4 h-4 text-primary shrink-0" />
        <div class="flex-1 min-w-0">
          <div class="text-sm">{{ $t('training.submit.progress', { done: uploadBanner.done + uploadBanner.failed, total: uploadBanner.total }) }}</div>
          <ProgressBar
            :value="uploadBanner.total ? Math.round(((uploadBanner.done + uploadBanner.failed) / uploadBanner.total) * 100) : 0"
            :show-value="false"
            style="height: 6px"
            class="mt-1.5"
          />
        </div>
      </template>
      <template v-else>
        <i-mdi:cloud-alert v-if="uploadBanner.failed" class="w-5 h-5 text-red-500 shrink-0" />
        <i-mdi:cloud-check v-else class="w-5 h-5 text-green-500 shrink-0" />
        <span class="flex-1 text-sm">
          {{ $t('training.submit.submitted', { count: uploadBanner.done })
          }}<template v-if="uploadBanner.failed"> · {{ $t('training.submit.failed_count', { count: uploadBanner.failed }) }}</template>
        </span>
        <Button severity="secondary" text rounded class="cui-icon-sm shrink-0" @click="trainingSocket.dismissProgress()">
          <template #icon><i-mdi:close class="w-4 h-4" /></template>
        </Button>
      </template>
    </div>

    <ReuseVerifyHint v-else-if="verifyHint && !shortBreakpoint" />

    <div ref="scrollRef" class="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-[var(--cui-bottom-gap)]">
      <ReuseVerifyHint v-if="verifyHint && shortBreakpoint && !uploadBanner" />
      <div v-if="candidates.isLoading.value && !candidates.data.value" class="grid w-full gap-3 p-px" :style="gridStyle">
        <div v-for="i in 8" :key="i" class="cui-card overflow-hidden">
          <Skeleton class="aspect-video" width="100%" height="100%" />
          <div class="p-3">
            <Skeleton height="14px" width="70%" class="mb-1" />
            <Skeleton height="12px" width="40%" />
          </div>
        </div>
      </div>

      <CuiEmptyState
        v-else-if="filtered.length === 0"
        class="h-full"
        :title="$t(filterActive ? 'common.message.no_matches' : 'training.page.empty')"
        :hint="$t(filterActive ? 'training.page.no_matches_hint' : 'training.page.empty_hint')"
      >
        <template #icon>
          <i-material-symbols:model-training />
        </template>
      </CuiEmptyState>

      <template v-else>
        <div class="grid w-full gap-3 p-px" :style="gridStyle">
          <Card
            v-for="candidate in gridItems"
            :key="candidate.id"
            class="cui-card cui-training-card overflow-hidden transition-shadow cursor-pointer hover:shadow-md aspect-[1.17] flex flex-col"
            :pt="{ header: { class: 'flex-1 min-h-0 flex' }, body: { class: 'shrink-0', style: 'height: auto' } }"
            :data-candidate-id="candidate.id"
            @click="onCardClick(candidate, $event)"
          >
            <template #header>
              <div class="relative flex-1 min-h-0 overflow-hidden bg-black/5 dark:bg-black/30">
                <CuiImage
                  class="absolute inset-0"
                  :src="imageUrl(candidate.id, true)"
                  :alt="cameraName(candidate.cameraId)"
                  image-container-class="w-full h-full"
                  :image-style="{ objectFit: 'cover' }"
                />
                <div class="absolute top-1.5 left-1.5 flex flex-wrap gap-1">
                  <span
                    v-for="(count, label) in labelCounts(candidate)"
                    :key="label"
                    class="px-1.5 py-0.5 rounded text-xs font-medium text-white"
                    :style="{ backgroundColor: detectionStyle(String(label)).color }"
                  >
                    {{ labelText(String(label)) }} ×{{ count }}
                  </span>
                </div>

                <div v-if="candidate.upload" class="absolute bottom-1.5 left-1.5">
                  <Tag v-if="candidate.upload === 'failed'" v-tooltip.top="candidate.uploadError" severity="danger" :value="$t('training.submit.failed')" />
                  <Tag v-else-if="candidate.upload === 'uploading'" severity="info" :value="$t('training.submit.uploading')" />
                  <Tag v-else severity="secondary" :value="$t('training.submit.queued')" />
                </div>
              </div>
            </template>
            <template #content>
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <CuiSelectMark v-if="selectionMode && !isLocked(candidate)" :selected="selectedIds.has(candidate.id)" />
                  <div class="min-w-0">
                    <div class="font-medium truncate">{{ cameraName(candidate.cameraId) }}</div>
                    <div class="text-xs text-muted">{{ formatRelativeTime(candidate.createdAt) }}</div>
                  </div>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <Tag :severity="statusSeverity(candidate.status)" :value="$t(`training.status.${candidate.status}`)" />
                  <CuiEntryMore v-if="edits && !selectionMode && !isLocked(candidate)" class="-mr-2" @click="entryMenu.openFrom" />
                </div>
              </div>
            </template>
          </Card>
        </div>

        <div v-if="hasMore" ref="loadMoreRef" class="h-px" />
      </template>
    </div>

    <CuiFloatingButtonGroup v-if="edits && (filtered.length || selectionMode)" :force-visible="selectionMode" :scroll-y="scrollY" :list="scrollRef">
      <CuiFabMenu
        v-model:open="selectionMode"
        :count="selectedIds.size"
        :label="$t('training.page.select')"
        :close-label="$t('common.action.cancel_selection')"
        @select-all="!allSelected && toggleSelectAll()"
        @delete="confirmBulkDelete"
      >
        <CuiFloatingButton
          v-if="selectedIds.size"
          :tooltip-props="{ value: $t('training.page.delete_selected') }"
          :button-props="{ severity: 'danger', disabled: bulkBusy }"
          :icon="TrashIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="confirmBulkDelete"
        />
        <CuiFloatingButton
          v-if="selectedVerifiedIds.length"
          :tooltip-props="{ value: $t('training.submit.selected') }"
          :button-props="{ severity: 'secondary', disabled: submitCandidates.isPending.value }"
          :icon="SubmitIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="confirmSubmit(selectedVerifiedIds)"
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
        :tooltip-props="{ value: readyIds.length ? $t('training.submit.ready', { count: readyIds.length }) : $t('training.submit.verify_first') }"
        :button-props="{ class: 'text-white', disabled: !readyIds.length || submitCandidates.isPending.value }"
        :icon="SubmitIcon"
        :icon-props="{ width: '100%', height: '100%' }"
        @click="confirmSubmit(readyIds)"
      />
    </CuiFloatingButtonGroup>

    <CuiMenu ref="statusMenuRef" :items="statusMenuItems" />
    <CuiMenu ref="cameraMenuRef" :items="cameraMenuItems" />
    <CuiMenu ref="settingsMenuRef" :items="settingsMenuItems" :popover="{ pt: { root: { class: 'w-[22rem]' } } }" />
  </div>
</template>

<script setup lang="ts">
import SelectAllIcon from '~icons/fluent/select-all-on-20-filled';
import CheckCircleIcon from '~icons/mdi/check-circle-outline';
import SubmitIcon from '~icons/mdi/cloud-upload-outline';
import TrashIcon from '~icons/mdi/delete-outline';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { TrainingQuery } from '@/api/routes/training.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { detectionStyle } from '@/common/detectionLabels';
import { isSelectClick } from '@/common/entryMenu.js';
import { eventKindKey } from '@/common/eventLabels.js';
import { formatRelativeTime } from '@/common/format.js';
import { textOr } from '@/common/textOr.js';
import { notificationImageUrl } from '@/common/utils.js';
import { TRAINING_BOX_EDITOR_DIALOG_SIZE } from '@/components/CuiDialog/templates/TrainingBoxEditor/types';
import { TRAINING_SUBMISSIONS_DIALOG_SIZE } from '@/components/CuiDialog/templates/TrainingSubmissions/types';
import CuiMenu from '@/components/CuiMenu/CuiMenu.vue';

import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { DBTrainingCandidate, DBTrainingCandidateBox } from '@shared/types';

const TrainingBoxEditor = asyncComponent(() => import('@/components/CuiDialog/templates/TrainingBoxEditor/TrainingBoxEditor.vue'));
const TrainingSubmissions = asyncComponent(() => import('@/components/CuiDialog/templates/TrainingSubmissions/TrainingSubmissions.vue'));

const camerasQuery = new CamerasQuery();
const trainingQuery = new TrainingQuery();

const { t } = useI18n();
const dialog = useCuiDialog();
const toast = useCuiToast();
const { smBreakpoint, shortBreakpoint } = useSharedCuiBreakpoint();
const { phoneChrome } = useSharedCuiStates();
const [DefineVerifyHint, ReuseVerifyHint] = createReusableTemplate();

const candidates = trainingQuery.getCandidatesQuery();
const settings = trainingQuery.getSettingsQuery();
const patchCandidate = trainingQuery.patchCandidateMutation();
const deleteCandidate = trainingQuery.deleteCandidateMutation();
const patchSettings = trainingQuery.patchSettingsMutation();
const submitCandidates = trainingQuery.submitCandidatesMutation();
const trainingSocket = useTrainingSocket();
const { data: camerasData } = camerasQuery.getCamerasQuery({ page: 1, pageSize: -1 });

const PAGE_SIZE = 40;
const REFETCH_INTERVAL_MS = 5_000;

const searchQuery = ref('');
const statusFilter = useLocalStorage<'all' | 'new' | 'verified'>('cui-training-status-filter', 'all');
const visibleCount = ref(PAGE_SIZE);
const statusMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('statusMenuRef');
const cameraMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('cameraMenuRef');
const settingsMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('settingsMenuRef');
const loadMoreRef = useTemplateRef<HTMLElement>('loadMoreRef');
const scrollRef = useTemplateRef<HTMLElement>('scrollRef');

const { y: scrollY } = useScroll(scrollRef);
const { registerScrollToTop } = useCuiTopbarSlots();

const edits = computed(() => can('training:write'));
const gridStyle = computed(() => ({ gridTemplateColumns: `repeat(auto-fill, minmax(${smBreakpoint.value ? '220px' : '260px'}, 1fr))` }));

const cameraMenuItems = computed<MenuItem[]>(() => {
  const names = [...new Set((candidates.data.value ?? []).map((c) => cameraName(c.cameraId)))].sort((a, b) => a.localeCompare(b));
  return [
    {
      key: 'all',
      label: t('cameras.page.all'),
      active: searchQuery.value === '',
      onClick: () => {
        searchQuery.value = '';
      },
    },
    ...names.map((name) => ({
      key: name,
      label: name,
      active: searchQuery.value === name,
      onClick: () => {
        searchQuery.value = name;
      },
    })),
  ];
});

const settingsMenuItems = computed<MenuItem[]>(() => [
  {
    key: 'collect',
    label: t('training.collect.enabled'),
    description: t('training.collect.enabled_hint'),
    toggle: true,
    toggleState: settings.data.value?.enabled ?? true,
    onClick: () => {
      setEnabled(!(settings.data.value?.enabled ?? true));
    },
  },
  {
    key: 'second-look',
    label: t('training.collect.second_look'),
    description: t('training.collect.second_look_hint'),
    toggle: true,
    toggleState: settings.data.value?.secondLook,
    // the app also talks to servers before 2.7.0, which don't know it
    hide: settings.data.value?.secondLook === undefined,
    disabled: !settings.data.value?.enabled,
    onClick: () => {
      setSecondLook(!settings.data.value?.secondLook);
    },
  },
]);

const byCamera = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  if (!query) return candidates.data.value ?? [];
  return (candidates.data.value ?? []).filter((c) => cameraName(c.cameraId).toLowerCase().includes(query));
});

const filtered = computed(() => (statusFilter.value === 'all' ? byCamera.value : byCamera.value.filter((c) => c.status === statusFilter.value)));

const statusCounts = computed(() => {
  const counts = { all: byCamera.value.length, new: 0, verified: 0 };
  for (const candidate of byCamera.value) counts[candidate.status]++;
  return counts;
});

const statusMenuItems = computed<MenuItem[]>(() =>
  (['all', 'new', 'verified'] as const).map((status) => ({
    key: status,
    label: t(`training.status.${status}`),
    badge: String(statusCounts.value[status]),
    active: statusFilter.value === status,
    onClick: () => {
      statusFilter.value = status;
    },
  })),
);

const filterActive = computed(() => statusFilter.value !== 'all' || searchQuery.value.trim() !== '');

const gridItems = computed(() => filtered.value.slice(0, visibleCount.value));
const hasMore = computed(() => filtered.value.length > gridItems.value.length);

const pendingUploadCount = computed(() => (candidates.data.value ?? []).filter((c) => isLocked(c)).length);

const uploadBanner = computed(() => {
  if (trainingSocket.submitProgress.value) return trainingSocket.submitProgress.value;
  if (pendingUploadCount.value > 0) return { active: true, total: pendingUploadCount.value, done: 0, failed: 0 };
  return null;
});

const selectableCandidates = computed(() => filtered.value.filter((c) => !isLocked(c)));

function isLocked(candidate: DBTrainingCandidate): boolean {
  return candidate.upload === 'queued' || candidate.upload === 'uploading';
}

const { selectionMode, selectedIds, allSelected, bulkBusy, exitSelectionMode, toggleSelectAll, toggleSelection } = useCardSelection(
  selectableCandidates,
  (candidate) => candidate.id,
);

const selectedVerifiedIds = computed(() => [...selectedIds.value].filter((id) => candidates.data.value?.find((c) => c.id === id)?.status === 'verified'));

const readyIds = computed(() => byCamera.value.filter((c) => c.status === 'verified' && !isLocked(c)).map((c) => c.id));
const verifyHint = computed(() => byCamera.value.length > 0 && !readyIds.value.length);

registerScrollToTop(() => scrollRef.value?.scrollTo({ top: 0, behavior: 'smooth' }));

function cameraName(cameraId: string): string {
  return camerasData.value?.result?.find((c) => c._id === cameraId)?.name ?? cameraId;
}

function imageUrl(id: string, preview = false): string {
  return notificationImageUrl(`/api/training/candidates/${id}/image${preview ? '?preview=true' : ''}`) ?? '';
}

function labelText(label: string): string {
  return textOr(eventKindKey(label), label);
}

function labelCounts(candidate: DBTrainingCandidate): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const box of candidate.boxes) counts[box.label] = (counts[box.label] ?? 0) + 1;
  return counts;
}

function statusSeverity(status: DBTrainingCandidate['status']): string {
  return status === 'verified' ? 'success' : 'info';
}

function loadMore(): void {
  visibleCount.value += PAGE_SIZE;
}

const entryMenu = useEntryMenu(scrollRef, {
  selector: '[data-candidate-id]',
  enabled: () => !selectionMode.value,
  items: candidateMenuItems,
});

function candidateMenuItems(entry: HTMLElement): MenuItem[] {
  const candidate = filtered.value.find((c) => c.id === entry.dataset.candidateId);
  if (!edits.value || !candidate || isLocked(candidate)) return [];
  return [
    {
      key: 'submit',
      label: t('training.submit.action'),
      icon: SubmitIcon,
      hide: candidate.status !== 'verified',
      onClick: () => confirmSubmit([candidate.id]),
    },
    { key: 'select', label: t('common.action.select'), icon: CheckCircleIcon, onClick: () => selectCandidate(candidate) },
    {
      key: 'delete',
      label: t('common.action.delete'),
      icon: TrashIcon,
      buttonProps: { severity: 'danger' },
      onClick: () => removeCandidate(candidate),
    },
  ];
}

function selectCandidate(candidate: DBTrainingCandidate): void {
  selectionMode.value = true;
  if (!selectedIds.value.has(candidate.id)) toggleSelection(candidate.id);
}

function onCardClick(candidate: DBTrainingCandidate, event: MouseEvent): void {
  if (!edits.value || isLocked(candidate)) return;
  if (!selectionMode.value && isSelectClick(event)) {
    selectCandidate(candidate);
    return;
  }
  if (selectionMode.value) {
    toggleSelection(candidate.id);
    return;
  }
  openEditor(candidate);
}

function openEditor(candidate: DBTrainingCandidate): void {
  dialog.openComponentDialog(TrainingBoxEditor, {
    data: {
      title: t('navigation.page.training'),
      cancelText: t('common.action.remove'),
      confirmText: t('training.editor.verify'),
      cancelButtonProps: { severity: 'danger' },
      contentProps: {
        candidates: filtered.value.map((c) => ({ ...c })),
        startId: candidate.id,
        cameraName,
        imageUrl,
        onSave: async (id: string, boxes: DBTrainingCandidateBox[], status: DBTrainingCandidate['status'], reviewMs: number) => {
          await patchCandidate.mutateAsync({ id, patch: { boxes, status, reviewMs: Math.min(Math.round(reviewMs), 3_600_000) } });
        },
        onDelete: async (id: string) => {
          await deleteCandidate.mutateAsync(id);
        },
      },
    },
    dialogSize: TRAINING_BOX_EDITOR_DIALOG_SIZE,
  });
}

function openSubmissions(): void {
  dialog.openComponentDialog(TrainingSubmissions, {
    data: {
      title: t('training.submission.title'),
      hideConfirmButton: true,
      cancelText: t('common.action.close'),
      contentProps: {},
    },
    dialogSize: TRAINING_SUBMISSIONS_DIALOG_SIZE,
  });
}

function confirmSubmit(ids: string[]): void {
  if (!ids.length || submitCandidates.isPending.value) return;

  dialog.openTextDialog({
    data: {
      title: t('common.message.confirm'),
      contentText: t('training.submit.confirm', { count: ids.length }),
      confirmText: t('training.submit.action'),
    },
    onConfirm: async () => {
      try {
        await submitCandidates.mutateAsync(ids);
        exitSelectionMode();
      } catch (error: any) {
        toast.add({ severity: 'error', detail: error?.message ?? String(error), life: 8000 });
      }
    },
  });
}

function confirmBulkDelete(): void {
  const ids = [...selectedIds.value];
  if (!ids.length || bulkBusy.value) return;

  dialog.openTextDialog({
    data: {
      title: t('common.message.confirm'),
      contentText: t('training.page.delete_selected_confirm', { count: ids.length }),
      confirmText: t('common.action.remove'),
      confirmButtonProps: {
        severity: 'danger',
      },
    },
    onConfirm: async () => {
      bulkBusy.value = true;
      try {
        for (const id of ids) await deleteCandidate.mutateAsync(id);
        exitSelectionMode();
        toast.add({ severity: 'success', detail: t('training.page.deleted', { count: ids.length }), life: 5000 });
      } catch (error: any) {
        toast.add({ severity: 'error', detail: error?.message ?? String(error), life: 5000 });
      } finally {
        bulkBusy.value = false;
      }
    },
  });
}

async function removeCandidate(candidate: DBTrainingCandidate): Promise<void> {
  await deleteCandidate.mutateAsync(candidate.id);
}

async function setEnabled(enabled: boolean): Promise<void> {
  await patchSettings.mutateAsync({ enabled });
}

async function setSecondLook(secondLook: boolean): Promise<void> {
  await patchSettings.mutateAsync({ secondLook });
}

watch([searchQuery, statusFilter], () => {
  visibleCount.value = PAGE_SIZE;
});

let refetchedAt = 0;
const { isPending: refetchPending, start: refetchSoon } = useTimeoutFn(
  () => {
    refetchedAt = Date.now();
    candidates.refetch();
  },
  () => Math.max(0, refetchedAt + REFETCH_INTERVAL_MS - Date.now()),
  { immediate: false },
);

useIntersectionObserver(loadMoreRef, ([entry]) => {
  if (entry?.isIntersecting) loadMore();
});

trainingSocket.connect();
const stopCandidatesListener = trainingSocket.onCandidatesChanged((change) => {
  if (!trainingQuery.applyCandidatesChange(change) && !refetchPending.value) refetchSoon();
});

onBeforeUnmount(() => {
  stopCandidatesListener();
});
</script>

<style scoped>
.cui-training-card :deep(:is(.p-tag-success, .p-tag-info, .p-tag-danger)) {
  background-color: var(--card-background);
}

.cui-training-card :deep(.p-tag-success) {
  background-image: linear-gradient(var(--p-tag-success-background), var(--p-tag-success-background));
}

.cui-training-card :deep(.p-tag-info) {
  background-image: linear-gradient(var(--p-tag-info-background), var(--p-tag-info-background));
}

.cui-training-card :deep(.p-tag-danger) {
  background-image: linear-gradient(var(--p-tag-danger-background), var(--p-tag-danger-background));
}
</style>
