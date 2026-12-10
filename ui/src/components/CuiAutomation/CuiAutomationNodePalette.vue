<template>
  <div class="overflow-y-auto p-3" :class="mode === 'drag' ? 'h-full pb-[var(--cui-bottom-gap)]' : 'pb-0'">
    <div v-if="mode === 'drag'" class="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
      {{ t('views.automation.node_palette') }}
    </div>

    <div
      v-for="(category, index) in categories"
      :key="category.key"
      :class="{
        'mb-4': index !== categories.length - 1,
      }"
    >
      <div class="text-xs font-medium text-muted mb-2">
        {{ t(category.labelKey) }}
      </div>
      <div class="flex flex-col gap-1.5">
        <CuiPaletteItem
          v-for="node in category.nodes"
          :key="node.type"
          :icon="node.icon"
          :label="t(node.labelKey)"
          :hint="mode === 'click' ? t(node.descriptionKey) : undefined"
          :color="node.color"
          :class="mode === 'drag' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'"
          :draggable="mode === 'drag'"
          @dragstart="mode === 'drag' ? onDragStart($event, node.type) : undefined"
          @pointerdown="onPress($event, node.type)"
          @touchmove="drag.holdScroll"
          @click="onPick(node.type)"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { usePaletteDrag } from '@/composables/usePaletteDrag.js';

import { getNodesByCategory } from './nodeDefinitions.js';

import { CUI_AUTOMATION_NODE_PALETTE_DEFAULTS } from './types.js';

import type { AutomationNodeType, CuiAutomationNodePaletteEmits, CuiAutomationNodePaletteProps } from './types.js';

const props = withDefaults(defineProps<CuiAutomationNodePaletteProps>(), CUI_AUTOMATION_NODE_PALETTE_DEFAULTS);

const emit = defineEmits<CuiAutomationNodePaletteEmits>();

const drag = usePaletteDrag<AutomationNodeType>({
  start: (type) => emit('drag-start', type),
  end: (type, point) => emit('drag-end', type, point),
});

const { t } = useI18n();

const categories = [
  { key: 'trigger', labelKey: 'components.automation_nodes.category_triggers', nodes: getNodesByCategory('trigger') },
  { key: 'condition', labelKey: 'components.automation_nodes.category_conditions', nodes: getNodesByCategory('condition') },
  { key: 'utility', labelKey: 'components.automation_nodes.category_utilities', nodes: getNodesByCategory('utility') },
  { key: 'action', labelKey: 'components.automation_nodes.category_actions', nodes: getNodesByCategory('action') },
];

function onPress(event: PointerEvent, nodeType: AutomationNodeType): void {
  if (props.mode === 'click') drag.begin(event, nodeType);
}

function onPick(nodeType: AutomationNodeType): void {
  if (props.mode === 'click' && !drag.wasDragged()) emit('node-click', nodeType);
}

function onDragStart(event: DragEvent, nodeType: string) {
  if (!event.dataTransfer) return;
  event.dataTransfer.setData('application/automationnode', nodeType);
  event.dataTransfer.effectAllowed = 'move';
}
</script>
