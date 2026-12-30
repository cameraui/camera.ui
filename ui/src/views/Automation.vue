<template>
  <div class="h-full w-full relative overflow-hidden flex flex-col">
    <CuiTopbarSlot position="left">
      <CuiTopbarBack fallback="/automations" />
    </CuiTopbarSlot>

    <template v-if="draft">
      <CuiAutomationToolbar
        :flow="draft"
        :editing
        :show-history="!isNew"
        :editable="edits"
        :deletable="edits && !isNew"
        @delete="confirmDeleteFlow"
        :left-offset="navbarOffset"
        @show-history="openRunHistory"
        @update:name="onUpdateName"
        @toggle-enabled="toggleEnabled"
        @toggle-suppress-duplicates="
          draft.suppressDuplicates = !draft.suppressDuplicates;
          markDirty();
        "
        @toggle-single-execution="
          draft.singleExecution = !draft.singleExecution;
          if (draft.singleExecution) draft.restartOnTrigger = false;
          markDirty();
        "
        @toggle-restart-on-trigger="
          draft.restartOnTrigger = !draft.restartOnTrigger;
          if (draft.restartOnTrigger) draft.singleExecution = false;
          markDirty();
        "
      />

      <div class="shrink-0" :style="{ height: `${TOPNAVBAR_HEIGHT}px` }" />

      <div class="flex flex-1 min-h-0" :class="{ 'cui-rail-edge': verticalBars && smBreakpoint }">
        <CuiAutomationNodePalette v-if="!smBreakpoint && paletteOpen && editing" class="w-[240px] shrink-0" />

        <CuiAutomationCanvas
          ref="canvasRef"
          :key="canvasKey"
          :flow="draft"
          :mobile="smBreakpoint"
          :readonly="!editing"
          class="flex-1 min-w-0"
          :class="{ 'mb-[var(--cui-bottom-gap)] h-auto!': !smBreakpoint }"
          @node-select="onNodeSelect"
          @change="onCanvasChange"
          @clear="confirmClearFlow"
        />

        <div
          v-if="store.shownRun"
          class="absolute left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 rounded-full card-background border border-surface shadow-lg pl-3 pr-1 py-1 text-sm max-w-[90%]"
          :style="{ top: `${TOPNAVBAR_HEIGHT + 12}px` }"
        >
          <span class="w-2 h-2 rounded-full shrink-0" :class="shownRunDot" />
          <span class="truncate">{{ t('automations.editor.run_shown', { time: formatTimeWithSeconds(store.shownRun.startedAt) }) }}</span>
          <Button v-tooltip="t('automations.editor.hide_run')" severity="secondary" text rounded class="cui-icon-sm shrink-0" @click="store.shownRun = null">
            <template #icon><i-mdi:close width="100%" height="100%" /></template>
          </Button>
        </div>

        <div
          v-else-if="locked"
          class="absolute left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 rounded-full card-background border border-surface shadow-lg px-3 py-1.5 text-sm max-w-[90%]"
          :style="{ top: `${TOPNAVBAR_HEIGHT + 12}px` }"
        >
          <i-mdi:lock-outline class="w-4 h-4 shrink-0 text-muted" />
          <span>{{ locked }}</span>
        </div>

        <div v-if="!smBreakpoint" class="shrink-0 overflow-hidden transition-[width] duration-200 ease-in-out" :style="{ width: selectedNode ? '300px' : '0px' }">
          <CuiAutomationNodeConfig
            v-if="selectedNode"
            :node="selectedNode"
            class="w-[300px]"
            @close="store.selectedNodeId = null"
            @update:data="(data) => onUpdateNodeData(store.selectedNodeId!, data)"
            @duplicate="onDuplicateNode"
            @delete="onDeleteNode"
          />
        </div>
      </div>

      <CuiFloatingButtonGroup :offset="fabRight" :style="{ zIndex: 15 }">
        <CuiEditBar
          :open="editing"
          :label="hasChanges ? t('common.state.unsaved') : undefined"
          discardable
          :done-label="t('common.action.save')"
          :done-disabled="!hasChanges"
          @done="onSave"
          @discard="discardEdit"
        >
          <CuiFloatingButton
            v-if="hasManualTrigger && runs"
            :tooltip-props="{ value: t('automations.editor.run') }"
            :button-props="{ severity: 'secondary', disabled: isNew || hasChanges }"
            :icon="PlayIcon"
            :icon-props="{ width: '100%', height: '100%' }"
            @click="onRun"
          />
          <CuiFloatingButton
            v-if="assistantReady"
            :tooltip-props="{ value: t('automations.draft.title') }"
            :button-props="{ severity: 'secondary' }"
            :icon="SparklesIcon"
            :icon-props="{ width: '100%', height: '100%' }"
            @click="openDraftDialog"
          />
          <CuiFloatingButton
            tonal
            :tooltip-props="{ value: t('automations.editor.add_step') }"
            :button-props="{ severity: 'secondary', 'aria-expanded': smBreakpoint ? showMobilePalette : paletteOpen }"
            :icon="PlusIcon"
            :icon-props="{ width: '100%', height: '100%' }"
            @click="togglePalette"
          />
        </CuiEditBar>
        <template v-if="!editing || verticalBars">
          <CuiFloatingButton
            :tooltip-props="{ value: t('automations.blueprint.export') }"
            :button-props="{ severity: 'secondary', disabled: isNew }"
            :icon="ShareIcon"
            :icon-props="{ width: '100%', height: '100%' }"
            @click="onExportBlueprint()"
          />
          <CuiFloatingButton
            v-if="hasManualTrigger && runs"
            :tooltip-props="{ value: t('automations.editor.run') }"
            :button-props="{ severity: 'secondary', disabled: isNew || hasChanges }"
            :icon="PlayIcon"
            :icon-props="{ width: '100%', height: '100%' }"
            @click="onRun"
          />
          <CuiFloatingButton
            v-if="edits"
            :tooltip-props="{ value: t('common.action.edit') }"
            :button-props="{ severity: 'secondary', disabled: editing }"
            :icon="PencilIcon"
            :icon-props="{ width: '100%', height: '100%' }"
            @click="editing = true"
          />
        </template>
      </CuiFloatingButtonGroup>

      <CuiBottomSheet v-model="showMobilePalette" :lowered="paletteLowered" :title="t('automations.editor.add_step')">
        <CuiAutomationNodePalette mode="click" @node-click="onMobileAddNode" @drag-start="paletteLowered = true" @drag-end="onPaletteDragEnd" />
      </CuiBottomSheet>
    </template>

    <div v-else-if="isFlowLoading" class="flex flex-1 items-center justify-center">
      <ProgressSpinner class="!w-8 !h-8" stroke-width="5" />
    </div>

    <CuiEmptyState v-else :title="t('automations.page.not_found')" :hint="t('automations.page.not_found_hint')">
      <template #icon>
        <i-material-symbols:automation />
      </template>
    </CuiEmptyState>
  </div>
</template>

<script setup lang="ts">
import { sensorMeta } from '@camera.ui/sdk';
import PlayIcon from '~icons/basil/play-solid';
import ShareIcon from '~icons/carbon/share';
import PencilIcon from '~icons/mdi/pencil-outline';
import PlusIcon from '~icons/mdi/plus';
import SparklesIcon from '~icons/mingcute/sparkles-line';

import { AssistantQuery } from '@/api/routes/assistant.js';
import { AutomationsQuery, getAutomationRunsFn } from '@/api/routes/automations.js';
import { getSensorFn } from '@/api/routes/sensors.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { stripBlueprintSecrets } from '@/common/automationBlueprint.js';
import { lockReason, refusalOf } from '@/common/automationLock.js';
import { formatTimeWithSeconds } from '@/common/format.js';
import { randomLetter } from '@/common/utils.js';
import CuiAutomationCanvas from '@/components/CuiAutomation/CuiAutomationCanvas.vue';
import CuiAutomationNodeConfig from '@/components/CuiAutomation/CuiAutomationNodeConfig.vue';
import CuiAutomationNodePalette from '@/components/CuiAutomation/CuiAutomationNodePalette.vue';
import CuiAutomationToolbar from '@/components/CuiAutomation/CuiAutomationToolbar.vue';
import { validateDraft } from '@/components/CuiAutomation/config/flowValidation.js';
import CuiAutomationMobileNodeConfig from '@/components/CuiAutomation/mobile/CuiAutomationMobileNodeConfig.vue';
import { getNodeDefinition } from '@/components/CuiAutomation/nodeDefinitions.js';
import { initNodeData } from '@/components/CuiAutomation/utils.js';
import { TOPNAVBAR_HEIGHT } from '@/components/CuiTopNavbar/types.js';

import type { AutomationDraft } from '@shared/types';

import type {
  AutomationBlueprint,
  AutomationEdge,
  AutomationFlow,
  AutomationNode,
  AutomationNodeData,
  AutomationNodeType,
  CuiAutomationDraftDialogProps,
  CuiAutomationMobileNodeConfigProps,
} from '@/components/CuiAutomation/types.js';
import type { PaletteDragPoint } from '@/composables/usePaletteDrag.js';

const CuiAutomationRunsDialog = asyncComponent(() => import('@/components/CuiAutomation/CuiAutomationRunsDialog.vue'));
const CuiAutomationDraftDialog = asyncComponent(() => import('@/components/CuiAutomation/CuiAutomationDraftDialog.vue'));

const automationsQuery = new AutomationsQuery();

const props = withDefaults(
  defineProps<{
    navbarWidth?: number;
    navbarLeft?: number;
  }>(),
  {
    navbarWidth: 0,
    navbarLeft: 0,
  },
);

const { goBack } = useBackNavigation();
const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const { smBreakpoint } = useSharedCuiBreakpoint();
const { verticalBars } = useSharedCuiStates();
const dialog = useCuiDialog();
const toast = useCuiToast();

const store = useAutomationsStore();

const flowId = computed(() => route.params.id as string);
const isNew = computed(() => flowId.value === 'new');
const edits = computed(() => can('automations:write') && !draft.value?.lockedBy);
const runs = computed(() => can('automations_run:write'));

const { data: flowData, isBusy: isFlowLoading } = automationsQuery.getAutomationQuery(flowId);
const { mutateAsync: createFlow } = automationsQuery.createAutomationQuery();
const { mutateAsync: patchFlow } = automationsQuery.patchAutomationQuery();
const { mutateAsync: removeFlow } = automationsQuery.deleteAutomationQuery();
const { mutateAsync: triggerFlow } = automationsQuery.triggerAutomationQuery();
const { data: automations } = automationsQuery.getAutomationsQuery();
const { data: assistantStatus } = new AssistantQuery().getAssistantStatusQuery();

const canvasRef = useTemplateRef<InstanceType<typeof CuiAutomationCanvas>>('canvasRef');
const showMobilePalette = ref(false);
const paletteLowered = ref(false);
const paletteOpen = ref(true);
const hasChanges = ref(false);
const editing = ref(false);
const canvasKey = ref(0);

let leaveConfirmed = false;
let validateTimer: ReturnType<typeof setTimeout> | undefined;

const draft = computed<AutomationFlow | null>({
  get: () => store.draft as AutomationFlow | null,
  set: (v) => {
    store.draft = v as unknown as typeof store.draft;
  },
});

const selectedNode = computed((): AutomationNode | undefined => {
  if (!draft.value || !store.selectedNodeId) return undefined;
  return draft.value.nodes.find((n) => n.id === store.selectedNodeId);
});

const navbarOffset = computed(() => props.navbarWidth + props.navbarLeft);

const fabRight = computed(() => {
  if (smBreakpoint.value || !selectedNode.value) return undefined;
  return 'calc(300px + 1.25rem + var(--safe-area-inset-right))';
});

const hasManualTrigger = computed(() => draft.value?.nodes.some((n) => n.type === 'trigger-manual') ?? false);

const locked = computed(() => draft.value?.lockedBy && lockReason(draft.value.lockedBy));

const assistantReady = computed(() => can('assistant:write') && assistantStatus.value?.state === 'ready');

const shownRunDot = computed(() => {
  switch (store.shownRun?.status) {
    case 'success':
      return 'bg-green-500';
    case 'running':
      return 'bg-amber-500 animate-pulse';
    case 'error':
      return 'bg-red-500';
    default:
      return 'bg-surface-400';
  }
});

useIntervalFn(async () => {
  const shown = store.shownRun;
  if (shown?.status !== 'running') return;
  const recent = await getAutomationRunsFn({ id: shown.flowId }).catch(() => undefined);
  const latest = recent?.find((run) => run.startedAt === shown.startedAt);
  if (latest && store.shownRun === shown) store.shownRun = latest;
}, 2000);

function loadNewDraft() {
  draft.value = {
    _id: randomLetter(12),
    name: t('automations.editor.untitled'),
    enabled: false,
    nodes: [],
    edges: [],
    suppressDuplicates: false,
    singleExecution: false,
    restartOnTrigger: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  store.selectedNodeId = null;

  const sensorId = route.query.sensor;
  if (typeof sensorId === 'string' && sensorId) prefillSensorFlow(sensorId);
}

async function prefillSensorFlow(sensorId: string) {
  const sensor = await getSensorFn({ id: sensorId }).catch(() => undefined);
  const sensorType = String(sensor?.type ?? '');
  const state = sensorMeta(sensorType)?.notify?.states[0];
  if (!sensor || !state || !draft.value || !isNew.value || hasChanges.value) return;

  const name = sensor.displayName || sensor.name;
  const [trigger, condition, action] = [randomLetter(12), randomLetter(12), randomLetter(12)];
  draft.value = {
    ...draft.value,
    name: t('automations.editor.sensor_notification', { sensor: name }),
    nodes: [
      { id: trigger, type: 'trigger-sensor', position: { x: 0, y: 0 }, data: { type: 'trigger-sensor', sensorId, sensorType, properties: [state.property] } },
      {
        id: condition,
        type: 'condition-sensorstate',
        position: { x: 0, y: 180 },
        data: { type: 'condition-sensorstate', sensorId, sensorType, conditions: [{ property: state.property, expectedValue: String(state.value) }], logic: 'AND' },
      },
      {
        id: action,
        type: 'action-notification',
        position: { x: 0, y: 360 },
        data: { type: 'action-notification', title: name, body: '', severity: state.severity, deepLink: '', targets: [] },
      },
    ],
    edges: [
      { id: `e-${trigger}-out-${condition}`, source: trigger, target: condition },
      { id: `e-${condition}-true-${action}`, source: condition, target: action, sourceHandle: 'true' },
    ],
  };
  canvasKey.value++;
  scheduleValidation();
}

function scheduleValidation() {
  clearTimeout(validateTimer);
  validateTimer = setTimeout(() => {
    syncDraftFromCanvas();
    store.validationIssues = validateDraft(draft.value, automations.value);
  }, 300);
}

function discardEdit() {
  if (isNew.value) {
    goBack('/automations');
    return;
  }
  hasChanges.value = false;
  editing.value = false;
  store.selectedNodeId = null;
  showMobilePalette.value = false;
  if (flowData.value) draft.value = JSON.parse(JSON.stringify(flowData.value));
  canvasKey.value++;
}

async function toggleEnabled() {
  if (!draft.value) return;
  draft.value.enabled = !draft.value.enabled;
  if (editing.value) {
    markDirty();
    return;
  }
  try {
    await patchFlow({ id: draft.value._id, data: { enabled: draft.value.enabled } });
  } catch {
    draft.value.enabled = !draft.value.enabled;
    toast.add({ severity: 'error', detail: t('automations.editor.save_failed'), life: 3000 });
  }
}

function markDirty() {
  hasChanges.value = true;
  store.shownRun = null;
  scheduleValidation();
}

function openDraftDialog() {
  dialog.openComponentDialog<CuiAutomationDraftDialogProps>(CuiAutomationDraftDialog, {
    data: {
      title: t('automations.draft.title'),
      contentProps: { onDraft: applyDraft },
      confirmText: t('automations.draft.create'),
    },
  });
}

function applyDraft(result: AutomationDraft) {
  const ids = new Map(result.nodes.map((node) => [node.id, randomLetter(12)]));
  // the model leaves out fields it does not need, the config panels expect every default
  const nodes = result.nodes.map((node) => ({
    ...node,
    id: ids.get(node.id)!,
    data: initNodeData({ ...getNodeDefinition(node.type)?.defaults, ...node.data } as AutomationNodeData),
  })) as unknown as AutomationNode[];
  const edges = result.edges.map((edge) => {
    const source = ids.get(edge.source)!;
    const target = ids.get(edge.target)!;
    return { ...edge, id: `e-${source}-${edge.sourceHandle ?? 'out'}-${target}`, source, target };
  }) as AutomationEdge[];

  if (draft.value && draft.value.name === t('automations.editor.untitled')) draft.value.name = result.name;
  canvasRef.value?.replaceAll(nodes, edges);
  toast.add({ severity: 'success', detail: t('automations.draft.added'), life: 5000 });
}

function openRunHistory() {
  dialog.openComponentDialog(CuiAutomationRunsDialog, {
    data: {
      title: t('common.section.history'),
      contentProps: { flowId: flowId.value },
      hideConfirmButton: true,
    },
  });
}

function onCanvasChange() {
  syncDraftFromCanvas();
  markDirty();
}

function onUpdateName(name: string) {
  if (draft.value) {
    draft.value.name = name;
    markDirty();
  }
}

function onUpdateNodeData(nodeId: string, data: Record<string, unknown>) {
  if (!draft.value) return;
  const node = draft.value.nodes.find((n) => n.id === nodeId);
  if (node?.data) {
    const changed = Object.entries(data).some(([key, value]) => (node.data as unknown as Record<string, unknown>)[key] !== value);
    if (!changed) return;

    Object.assign(node.data, data);
    canvasRef.value?.updateNodeData(nodeId, { ...node.data });
    markDirty();
  }
}

function toDbPayload() {
  if (!draft.value) return {};
  const canvasNodes = canvasRef.value?.getNodes?.() ?? draft.value.nodes;
  const canvasEdges = canvasRef.value?.getEdges?.() ?? draft.value.edges;

  return {
    name: draft.value.name,
    enabled: draft.value.enabled,
    suppressDuplicates: draft.value.suppressDuplicates,
    singleExecution: draft.value.singleExecution,
    restartOnTrigger: draft.value.restartOnTrigger ?? false,
    nodes: canvasNodes.map((n) => ({
      id: n.id,
      type: n.type ?? '',
      position: n.position,
      data: n.data ?? {},
    })),
    edges: canvasEdges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? undefined,
      targetHandle: e.targetHandle ?? undefined,
    })),
  };
}

async function onSave() {
  if (!draft.value) return;
  syncDraftFromCanvas();
  const payload = toDbPayload();

  try {
    if (isNew.value) {
      const created = await createFlow({ data: payload });
      hasChanges.value = false;
      router.replace(`/automations/${created._id}`);
    } else {
      const updated = await patchFlow({ id: draft.value._id, data: payload });
      hasChanges.value = false;
      editing.value = false;
      store.selectedNodeId = null;
      // merge server-generated fields (webhook/geofence secrets) back into the draft
      if (updated?.nodes && draft.value) {
        for (const serverNode of updated.nodes) {
          const draftNode = draft.value.nodes.find((n) => n.id === serverNode.id);
          if (draftNode?.data && serverNode.data) {
            Object.assign(draftNode.data, serverNode.data);
          }
        }
      }
      toast.add({ severity: 'success', detail: t('automations.editor.saved'), life: 3000 });
    }
  } catch (error) {
    toast.add({ severity: 'error', detail: refusalOf(error) ?? t('automations.editor.save_failed'), life: 5000 });
  }
}

function syncDraftFromCanvas() {
  if (!draft.value) return;
  const canvasNodes = canvasRef.value?.getNodes();
  const canvasEdges = canvasRef.value?.getEdges();
  if (canvasNodes) draft.value.nodes = canvasNodes;
  if (canvasEdges) draft.value.edges = canvasEdges;
}

function onNodeSelect(nodeId: string | null) {
  store.selectedNodeId = nodeId;

  if (smBreakpoint.value && nodeId) {
    syncDraftFromCanvas();

    const node = draft.value?.nodes.find((n) => n.id === nodeId);
    if (!node) return;

    const def = node.type ? getNodeDefinition(node.type) : undefined;
    const label = def ? t(def.labelKey) : t('automations.editor.node');

    const selectedId = node.id;
    dialog.openComponentDialog<CuiAutomationMobileNodeConfigProps>(CuiAutomationMobileNodeConfig, {
      data: {
        title: label,
        confirmText: t('common.action.delete'),
        confirmButtonProps: { severity: 'danger' },
        contentProps: { node: { id: node.id, type: node.type, data: node.data! } },
      },
      onSettled: () => {
        if (!draft.value?.nodes.some((n) => n.id === selectedId)) {
          canvasRef.value?.removeNode(selectedId);
          markDirty();
        }
      },
    });
  }
}

function togglePalette() {
  paletteLowered.value = false;
  if (smBreakpoint.value) showMobilePalette.value = !showMobilePalette.value;
  else paletteOpen.value = !paletteOpen.value;
}

function onMobileAddNode(nodeType: AutomationNodeType) {
  showMobilePalette.value = false;
  canvasRef.value?.addNodeAtCenter(nodeType);
  markDirty();
}

function onPaletteDragEnd(nodeType: AutomationNodeType, point: PaletteDragPoint | null) {
  showMobilePalette.value = false;
  if (point) canvasRef.value?.dropNodeAt(nodeType, point);
}

function onDuplicateNode() {
  if (!store.selectedNodeId) return;
  const copyId = canvasRef.value?.duplicateNode(store.selectedNodeId);
  if (copyId) store.selectedNodeId = copyId;
}

function onDeleteNode() {
  if (store.selectedNodeId) {
    canvasRef.value?.removeNode(store.selectedNodeId);
    if (draft.value) {
      draft.value.nodes = draft.value.nodes.filter((n) => n.id !== store.selectedNodeId);
      draft.value.edges = draft.value.edges.filter((e) => e.source !== store.selectedNodeId && e.target !== store.selectedNodeId);
    }
    store.selectedNodeId = null;
    store.lastOutput = null;
    markDirty();
  }
}

async function onRun() {
  if (!draft.value || isNew.value) return;
  try {
    store.lastOutput = null;
    const result = await triggerFlow({ id: draft.value._id });
    if (result?.output && Object.keys(result.output).length > 0) {
      store.lastOutput = result.output;
    }
    toast.add({ severity: 'success', detail: t('automations.editor.triggered'), life: 3000 });
    const runs = await getAutomationRunsFn({ id: draft.value._id }).catch(() => undefined);
    store.shownRun = runs?.[0] ?? null;
  } catch {
    toast.add({ severity: 'error', detail: t('automations.editor.trigger_failed'), life: 3000 });
  }
}

function onExportBlueprint() {
  if (!draft.value) return;
  const blueprint: AutomationBlueprint = {
    version: 2,
    name: draft.value.name,
    nodes: stripBlueprintSecrets(draft.value.nodes),
    edges: draft.value.edges,
    suppressDuplicates: draft.value.suppressDuplicates,
    singleExecution: draft.value.singleExecution,
    restartOnTrigger: draft.value.restartOnTrigger ?? false,
  };
  const json = JSON.stringify(blueprint, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  download({ blob, filename: `${draft.value.name.replace(/\s+/g, '_').toLowerCase()}.blueprint.json` });
}

function confirmClearFlow() {
  dialog.openTextDialog({
    data: {
      title: t('common.action.clear'),
      contentText: t('automations.editor.clear_confirm'),
      confirmText: t('common.action.clear'),
      confirmButtonProps: { severity: 'danger' },
    },
    onConfirm: async () => {
      canvasRef.value?.clearAll();
      if (draft.value) {
        draft.value.nodes = [];
        draft.value.edges = [];
      }
      store.selectedNodeId = null;
      markDirty();
    },
  });
}

function confirmDeleteFlow() {
  if (!draft.value) return;
  const id = draft.value._id;
  dialog.openTextDialog({
    data: {
      title: t('automations.delete.action'),
      contentText: t('automations.delete.confirm'),
      confirmText: t('automations.delete.action'),
      confirmButtonProps: { severity: 'danger' },
    },
    onConfirm: async () => {
      await removeFlow({ id });
      router.push('/automations');
    },
  });
}

watch(
  flowId,
  (id) => {
    if (id === 'new' && !can('automations:write')) {
      router.replace('/automations');
      return;
    }
    store.activeFlowId = id === 'new' ? null : (id ?? null);
    store.selectedNodeId = null;
    store.lastOutput = null;
    if (store.shownRun?.flowId !== id) store.shownRun = null;
    hasChanges.value = false;
    editing.value = id === 'new';

    if (id === 'new') {
      loadNewDraft();
    } else {
      // reset draft so the flowData watch fires when data arrives
      draft.value = null;
    }
  },
  { immediate: true },
);

watch(
  flowData,
  (data) => {
    if (data && !hasChanges.value) {
      draft.value = JSON.parse(JSON.stringify(data));
      store.validationIssues = validateDraft(draft.value, automations.value);
    }
  },
  { immediate: true },
);

watch(
  () => store.draftDirty,
  (dirty) => {
    if (dirty) {
      store.draftDirty = false;
      markDirty();
    }
  },
);

onBeforeUnmount(() => {
  store.shownRun = null;
});

onBeforeRouteLeave((to) => {
  if (!hasChanges.value || leaveConfirmed) return true;
  dialog.openTextDialog({
    data: {
      title: t('automations.editor.unsaved_title'),
      contentText: t('automations.editor.unsaved_message'),
      confirmText: t('common.action.discard'),
      confirmButtonProps: { severity: 'danger' },
    },
    onConfirm: async () => {
      leaveConfirmed = true;
      router.push(to.fullPath);
    },
  });
  return false;
});
</script>
