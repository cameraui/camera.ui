<template>
  <div
    ref="canvasRef"
    class="relative h-full w-full border-left-color border-bottom-color border-right-color rounded-b-xl overflow-hidden"
    :class="{
      'rounded-none! border-0!': smBreakpoint,
    }"
    @drop="onDrop"
    @dragover.prevent
    @dragenter.prevent
    @pointermove="onPointerMove"
    @pointerleave="onPointerLeave"
  >
    <VueFlow
      v-model:nodes="nodes"
      v-model:edges="edges"
      :node-types="nodeTypes"
      :edge-types="edgeTypes"
      :default-viewport="{ zoom: defaultZoom, x: 0, y: 0 }"
      :snap-to-grid="true"
      :snap-grid="[16, 16]"
      :is-valid-connection="isValidConnection"
      :nodes-draggable="!readonly"
      :nodes-connectable="!readonly"
      :elements-selectable="!readonly"
      class="automation-canvas"
      @node-click="onNodeClick"
      @pane-click="onPaneClick"
      @connect="onConnect"
      @nodes-change="onNodesChange"
    >
      <Background :gap="16" />

      <div v-if="!nodes.length" class="absolute inset-0 flex items-center justify-center pointer-events-none">
        <span class="text-muted text-sm">{{ mobile ? t('automations.editor.empty_mobile') : t('automations.editor.empty') }}</span>
      </div>
    </VueFlow>

    <CuiCanvasControls v-if="!readonly" :items="historyControls" class="absolute top-3 right-3" />

    <CuiCanvasControls :items="viewControls" class="absolute left-5" :class="controlsLifted ? 'bottom-20' : mobile ? 'bottom-5' : 'bottom-3'" />
  </div>
</template>

<script setup lang="ts">
import { Background } from '@vue-flow/background';
import { useVueFlow, VueFlow } from '@vue-flow/core';
import CleanIcon from '~icons/carbon/clean';
import RedoIcon from '~icons/carbon/redo';
import UndoIcon from '~icons/carbon/undo';
import FitIcon from '~icons/mdi/fit-to-screen-outline';
import LockIcon from '~icons/mdi/lock';
import UnlockIcon from '~icons/mdi/lock-open-variant-outline';
import ZoomOutIcon from '~icons/mdi/minus';
import ZoomInIcon from '~icons/mdi/plus';

import { randomLetter } from '@/common/utils.js';
import CuiCanvasControls from '../CuiCanvasControls/CuiCanvasControls.vue';
import { caseHandleId } from './caseHandle.js';
import DeletableEdge from './edges/DeletableEdge.vue';
import { copyToFlowClipboard, readFlowClipboard } from './flowClipboard.js';
import { getNodeDefinition } from './nodeDefinitions.js';
import ActionNode from './nodes/ActionNode.vue';
import ConditionNode from './nodes/ConditionNode.vue';
import SwitchNode from './nodes/SwitchNode.vue';
import TriggerNode from './nodes/TriggerNode.vue';
import { useFlowHistory } from './useFlowHistory.js';
import { inheritFieldsFromSource, initNodeData, ownDefaults } from './utils.js';

import type { PaletteDragPoint } from '@/composables/usePaletteDrag.js';
import type { Connection, NodeChange, NodeMouseEvent, XYPosition } from '@vue-flow/core';
import type { CuiCanvasControl } from '../CuiCanvasControls/types.js';
import type { AutomationEdge, AutomationNode, AutomationNodeData, AutomationNodeType, CuiAutomationCanvasEmits, CuiAutomationCanvasProps } from './types.js';
import type { FlowSnapshot } from './useFlowHistory.js';

const PASTE_OFFSET = 32;

const props = defineProps<CuiAutomationCanvasProps>();

const emit = defineEmits<CuiAutomationCanvasEmits>();

const { t } = useI18n();
const { smBreakpoint, shortBreakpoint } = useSharedCuiBreakpoint();
const canvasRef = useTemplateRef<HTMLElement>('canvasRef');
const {
  screenToFlowCoordinate,
  getViewport,
  dimensions,
  getSelectedNodes,
  removeSelectedElements,
  zoomIn,
  zoomOut,
  fitView,
  nodesDraggable,
  nodesConnectable,
  elementsSelectable,
  setInteractive,
  onPaneReady,
  onNodesInitialized,
} = useVueFlow();
const history = useFlowHistory();
const { canUndo, canRedo } = history;

const nodeTypes: Record<string, any> = {
  'trigger-detection': markRaw(TriggerNode),
  'trigger-sensor': markRaw(TriggerNode),
  'trigger-schedule': markRaw(TriggerNode),
  'trigger-webhook': markRaw(TriggerNode),
  'trigger-system': markRaw(TriggerNode),
  'trigger-manual': markRaw(TriggerNode),
  'trigger-geofence': markRaw(TriggerNode),
  'trigger-mqtt': markRaw(TriggerNode),
  'trigger-sun': markRaw(TriggerNode),
  'condition-ifelse': markRaw(ConditionNode),
  'condition-switch': markRaw(SwitchNode),
  'condition-sensorstate': markRaw(ConditionNode),
  'condition-time': markRaw(ConditionNode),
  'condition-wait': markRaw(ConditionNode),
  'condition-cooldown': markRaw(ConditionNode),
  'action-snapshot': markRaw(ActionNode),
  'action-sensor': markRaw(ActionNode),
  'action-notification': markRaw(ActionNode),
  'action-notification-control': markRaw(ActionNode),
  'action-assistant': markRaw(ActionNode),
  'action-http': markRaw(ActionNode),
  'action-mqtt': markRaw(ActionNode),
  'action-delay': markRaw(ActionNode),
  'action-variable': markRaw(ActionNode),
  'action-plugin': markRaw(ActionNode),
  'action-camera-control': markRaw(ActionNode),
  'action-record': markRaw(ActionNode),
  'action-image-input': markRaw(ActionNode),
  'action-output': markRaw(ActionNode),
  'action-automation': markRaw(ActionNode),
};

const edgeTypes: Record<string, any> = {
  default: markRaw(DeletableEdge),
};

const defaultZoom = computed(() => (props.mobile ? 0.7 : 0.9));
const nodes = ref([...props.flow.nodes]) as Ref<AutomationNode[]>;
const edges = ref([...props.flow.edges]) as Ref<AutomationEdge[]>;

const interactive = computed(() => nodesDraggable.value || nodesConnectable.value || elementsSelectable.value);

const viewControls = computed<CuiCanvasControl[]>(() => [
  { label: t('common.action.zoom_in'), icon: ZoomInIcon, onClick: () => zoomIn() },
  { label: t('common.action.zoom_out'), icon: ZoomOutIcon, onClick: () => zoomOut() },
  { label: t('common.action.fit_to_screen'), icon: FitIcon, onClick: () => fitView() },
  {
    label: interactive.value ? t('automations.editor.lock') : t('automations.editor.unlock'),
    icon: interactive.value ? UnlockIcon : LockIcon,
    active: !interactive.value,
    onClick: () => setInteractive(!interactive.value),
  },
]);

const controlsLifted = computed(() => !props.readonly && (props.mobile || shortBreakpoint.value));

const historyControls = computed<CuiCanvasControl[]>(() => [
  { label: t('common.action.undo'), icon: UndoIcon, disabled: !canUndo.value, onClick: undoFlow },
  { label: t('common.action.redo'), icon: RedoIcon, disabled: !canRedo.value, onClick: redoFlow },
  { label: t('common.action.clear'), icon: CleanIcon, disabled: !nodes.value.length, onClick: () => emit('clear') },
]);

let pointer: XYPosition | null = null;
let nodesReady = false;
let viewFitted = false;

function pushHistory() {
  history.push(nodes.value, edges.value);
}

function undoFlow() {
  const prev = history.undo(nodes.value, edges.value);
  if (prev) {
    nodes.value = prev.nodes;
    edges.value = prev.edges;
    emit('node-select', null);
    emit('change');
  }
}

function redoFlow() {
  const next = history.redo(nodes.value, edges.value);
  if (next) {
    nodes.value = next.nodes;
    edges.value = next.edges;
    emit('node-select', null);
    emit('change');
  }
}

function onNodeClick(event: NodeMouseEvent) {
  if (!props.readonly) emit('node-select', event.node.id);
}

function onPaneClick() {
  emit('node-select', null);
}

function isValidConnection(connection: Connection): boolean {
  const sourceNode = nodes.value.find((n) => n.id === connection.source);
  const targetNode = nodes.value.find((n) => n.id === connection.target);
  if (!sourceNode || !targetNode) return false;

  if (connection.source === connection.target) return false;

  if (targetNode.type?.startsWith('trigger-')) return false;

  return true;
}

function onConnect(connection: Connection) {
  if (!isValidConnection(connection)) return;

  pushHistory();

  const targetHandle = connection.targetHandle ?? undefined;
  const targetNode = nodes.value.find((n) => n.id === connection.target);
  const isCondition = targetNode?.type?.startsWith('condition-');

  // a condition takes one input per handle
  if (isCondition) {
    const existingIncoming = edges.value.find((e) => e.target === connection.target && (e.targetHandle ?? undefined) === targetHandle);
    if (existingIncoming) {
      edges.value = edges.value.filter((e) => e.id !== existingIncoming.id);
    }
  }

  const edge: AutomationEdge = {
    id: `e-${connection.source}-${connection.sourceHandle ?? 'out'}-${connection.target}`,
    source: connection.source,
    target: connection.target,
    sourceHandle: connection.sourceHandle ?? undefined,
    targetHandle: targetHandle,
  };
  edges.value.push(edge);

  const sourceNode = nodes.value.find((n) => n.id === connection.source);
  const updates = inheritFieldsFromSource(sourceNode?.data, targetNode?.data);
  if (updates && targetNode?.data) {
    Object.assign(targetNode.data, updates);
  }

  emit('change');
}

function onNodesChange(changes: NodeChange[]) {
  const hasRemoval = changes.some((c) => c.type === 'remove');
  if (hasRemoval) {
    pushHistory();
    emit('node-select', null);
    emit('change');
  }
}

function onDrop(event: DragEvent) {
  const nodeType = event.dataTransfer?.getData('application/automationnode') as AutomationNodeType | undefined;
  if (nodeType) addNode(nodeType, screenToFlowCoordinate({ x: event.clientX, y: event.clientY }));
}

function dropNodeAt(nodeType: AutomationNodeType, point: PaletteDragPoint): AutomationNode | undefined {
  // sheets and buttons float above the canvas, a drop there doesn't land on it
  const hit = document.elementFromPoint(point.clientX, point.clientY);
  if (!hit || !canvasRef.value?.contains(hit)) return undefined;
  return addNode(nodeType, screenToFlowCoordinate({ x: point.clientX, y: point.clientY }));
}

function addNodeAtCenter(nodeType: AutomationNodeType): AutomationNode | undefined {
  const { x: vpX, y: vpY, zoom } = getViewport();
  const { width, height } = dimensions.value;
  const centerX = (-vpX + width / 2) / zoom;
  const centerY = (-vpY + height / 2) / zoom;

  const offset = () => (Math.random() - 0.5) * 80;

  return addNode(nodeType, { x: centerX + offset(), y: centerY + offset() });
}

function addNode(nodeType: AutomationNodeType, position: XYPosition): AutomationNode | undefined {
  const definition = getNodeDefinition(nodeType);
  if (!definition) return undefined;

  pushHistory();

  const node: AutomationNode = {
    id: randomLetter(12),
    type: nodeType,
    position,
    data: initNodeData({ ...definition.defaults, ...ownDefaults(definition.type) } as AutomationNodeData),
  };

  nodes.value = [...nodes.value, node];
  emit('change');
  return node;
}

function removeNode(nodeId: string) {
  removeNodes(new Set([nodeId]));
}

function removeNodes(ids: Set<string>) {
  pushHistory();
  nodes.value = nodes.value.filter((n) => !ids.has(n.id));
  edges.value = edges.value.filter((e) => !ids.has(e.source) && !ids.has(e.target));
  emit('change');
}

function snapshotOf(ids: Set<string>): FlowSnapshot {
  const snapshot = {
    nodes: nodes.value.filter((n) => ids.has(n.id)).map(({ id, type, position, data }) => ({ id, type, position, data })),
    edges: edges.value
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map(({ id, source, target, sourceHandle, targetHandle }) => ({ id, source, target, sourceHandle, targetHandle })),
  };
  return JSON.parse(JSON.stringify(snapshot));
}

function pastedData(data: AutomationNodeData): AutomationNodeData {
  if (data.type === 'trigger-webhook') return initNodeData({ ...data, webhookId: '' });
  if (data.type === 'trigger-geofence') return initNodeData({ ...data, geofenceId: '' });
  return data;
}

function pasteNodes(snapshot: FlowSnapshot, shift: XYPosition): string[] {
  pushHistory();

  const ids = new Map(snapshot.nodes.map((n) => [n.id, randomLetter(12)]));
  const pasted: AutomationNode[] = snapshot.nodes.map((node) => ({
    id: ids.get(node.id)!,
    type: node.type,
    position: { x: node.position.x + shift.x, y: node.position.y + shift.y },
    data: pastedData(node.data!),
    selected: true,
  }));
  const pastedEdges: AutomationEdge[] = snapshot.edges.map((edge) => {
    const source = ids.get(edge.source)!;
    const target = ids.get(edge.target)!;
    return { ...edge, id: `e-${source}-${edge.sourceHandle ?? 'out'}-${target}`, source, target };
  });

  removeSelectedElements();
  nodes.value = [...nodes.value, ...pasted];
  edges.value = [...edges.value, ...pastedEdges];
  emit('change');
  return pasted.map((node) => node.id);
}

function copySelection(): Set<string> | undefined {
  const ids = new Set(getSelectedNodes.value.map((n) => n.id));
  if (ids.size === 0) return undefined;
  copyToFlowClipboard(snapshotOf(ids));
  return ids;
}

function pasteClipboard() {
  const copy = readFlowClipboard();
  if (!copy || copy.snapshot.nodes.length === 0) return;

  const left = Math.min(...copy.snapshot.nodes.map((n) => n.position.x));
  const top = Math.min(...copy.snapshot.nodes.map((n) => n.position.y));
  const at = pointer ? screenToFlowCoordinate(pointer) : undefined;
  const shift = at ? { x: at.x - left, y: at.y - top } : { x: PASTE_OFFSET * copy.pastes, y: PASTE_OFFSET * copy.pastes };

  const pasted = pasteNodes(copy.snapshot, shift);
  emit('node-select', pasted.length === 1 ? pasted[0] : null);
}

function duplicateNode(nodeId: string): string | undefined {
  const snapshot = snapshotOf(new Set([nodeId]));
  if (snapshot.nodes.length === 0) return undefined;
  return pasteNodes(snapshot, { x: PASTE_OFFSET, y: PASTE_OFFSET })[0];
}

function onPointerMove(event: PointerEvent) {
  pointer = { x: event.clientX, y: event.clientY };
}

function onPointerLeave() {
  pointer = null;
}

function editsText(event: KeyboardEvent): boolean {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.closest('[role="dialog"]') !== null;
}

function clearAll() {
  pushHistory();
  nodes.value = [];
  edges.value = [];
  emit('change');
}

async function fitOnOpen() {
  if (viewFitted || !nodesReady) return;
  viewFitted = await fitView({ maxZoom: defaultZoom.value, padding: 0.2 });
}

function replaceAll(nextNodes: AutomationNode[], nextEdges: AutomationEdge[]) {
  pushHistory();
  nodes.value = nextNodes;
  edges.value = nextEdges;
  emit('node-select', null);
  emit('change');
  nextTick(() => fitView());
}

function getNodes() {
  return [...nodes.value] as AutomationNode[];
}

function getEdges() {
  return [...edges.value] as AutomationEdge[];
}

function updateNodeData(nodeId: string, data: Record<string, unknown>) {
  const node = nodes.value.find((n) => n.id === nodeId);
  if (!node) return;

  node.data = data as unknown as AutomationNode['data'];

  // vue flow only stops drawing the edge of a removed case, it would still save and route
  if (node.type === 'condition-switch' && Array.isArray(data.cases)) {
    const live = new Set((data.cases as string[]).map(caseHandleId));
    edges.value = edges.value.filter((e) => e.source !== nodeId || !e.sourceHandle?.startsWith('case-') || live.has(e.sourceHandle));
  }
}

function onKeyDown(e: KeyboardEvent) {
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key === 'z' && !e.shiftKey) {
    e.preventDefault();
    undoFlow();
  } else if (mod && e.key === 'z' && e.shiftKey) {
    e.preventDefault();
    redoFlow();
  } else if (mod && e.key === 'y') {
    e.preventDefault();
    redoFlow();
  } else if (mod && ['c', 'x', 'v'].includes(e.key) && !editsText(e)) {
    onClipboardKey(e);
  }
}

function onClipboardKey(e: KeyboardEvent) {
  if (e.key === 'v') {
    e.preventDefault();
    pasteClipboard();
    return;
  }

  const ids = copySelection();
  if (!ids) return;
  e.preventDefault();
  if (e.key === 'x') {
    removeNodes(ids);
    emit('node-select', null);
  }
}

watch(
  () => props.flow._id,
  () => {
    nodes.value = [...props.flow.nodes];
    edges.value = [...props.flow.edges];
    history.clear();
    nodesReady = false;
    viewFitted = false;
  },
);

onNodesInitialized(() => {
  nodesReady = true;
  fitOnOpen();
});
onPaneReady(fitOnOpen);

onMounted(() => window.addEventListener('keydown', onKeyDown));
onUnmounted(() => window.removeEventListener('keydown', onKeyDown));

defineExpose({
  removeNode,
  duplicateNode,
  addNodeAtCenter,
  dropNodeAt,
  clearAll,
  replaceAll,
  getNodes,
  getEdges,
  updateNodeData,
});
</script>

<style>
@import '@vue-flow/core/dist/style.css';
@import '@vue-flow/core/dist/theme-default.css';
@import '@vue-flow/minimap/dist/style.css';

.automation-canvas {
  --vf-node-bg: var(--card-background);
  --vf-node-text: var(--text-color);
  --vf-connection-path: var(--text-muted-color);
  --vf-handle: var(--text-muted-color);
  background: var(--content-background);
}

.automation-canvas .vue-flow__minimap-mask {
  fill: var(--mask-background);
}
</style>
