<template>
  <Card class="cui-card cui-list" :pt="{ body: { class: 'p-0' } }" v-bind="cardProps" :class="cardClass" :style="cardStyle">
    <template #content>
      <Rows><slot /></Rows>
    </template>
  </Card>
</template>

<script setup lang="ts">
import { cloneVNode, Fragment } from 'vue';

import type { SetupContext } from 'vue';
import type { CuiListProps } from './types.js';

const props = defineProps<CuiListProps>();

const { cardProps, cardClass, cardStyle, dividers } = toRefs(props);

// a slot is not reactive, only reading it while drawing keeps the entries current
function Rows(_props: object, { slots }: SetupContext): VNode[] {
  const rows = rowsOf(slots.default?.() ?? []);
  return rows.map((row, index) => {
    const first = index === 0;
    const last = index === rows.length - 1;
    const radius = first && last ? 'both' : first ? 'top' : last ? 'bottom' : 'none';
    return cloneVNode(row, { key: row.key ?? index, radius, ...(dividers.value !== false && { divider: !last }) });
  });
}

function rowsOf(nodes: VNode[]): VNode[] {
  return nodes.flatMap((node) => (node.type === Fragment && Array.isArray(node.children) ? rowsOf(node.children as VNode[]) : node));
}
</script>

<style scoped>
.cui-list {
  border-radius: 1.5rem;
}

.cui-list :deep(.divider) {
  width: auto;
  margin-inline: 3.5625rem 1.5625rem;
  transition: opacity 0.2s;
}

.cui-list :deep(.cui-button:not(:disabled):is(:hover, :active, :focus-visible) ~ .divider),
.cui-list :deep(.group:has(+ .group .cui-button:not(:disabled):is(:hover, :active, :focus-visible)) .divider) {
  opacity: 0;
}
</style>
