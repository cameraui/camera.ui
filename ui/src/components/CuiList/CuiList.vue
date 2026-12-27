<template>
  <Card class="cui-card cui-list" :pt="{ body: { class: 'p-0' } }" v-bind="cardProps" :class="cardClass" :style="cardStyle">
    <template #content>
      <template v-for="(child, i) in items" :key="i">
        <component
          :is="child"
          v-bind="dividers !== false ? { divider: i < items.length - 1 } : {}"
          :radius="items.length === 1 ? 'both' : i === 0 ? 'top' : i === items.length - 1 ? 'bottom' : 'none'"
        />
      </template>
    </template>
  </Card>
</template>

<script setup lang="ts">
import { Fragment } from 'vue';

import type { CuiListProps } from './types.js';

const props = defineProps<CuiListProps>();

const slots = useSlots();

const { cardProps, cardClass, cardStyle, dividers } = toRefs(props);

const items = computed(() => {
  const defaultSlot = slots.default?.();
  if (!defaultSlot) return [];

  const children: VNode[] = [];
  for (const node of defaultSlot) {
    if (node.type === Fragment && Array.isArray(node.children)) {
      for (const child of node.children) {
        if (typeof child === 'object' && child !== null) {
          children.push(child as VNode);
        }
      }
    } else {
      children.push(node);
    }
  }

  return children;
});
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
