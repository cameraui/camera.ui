<template>
  <div ref="listRef" class="cui-sort-list">
    <TransitionGroup tag="ul" name="cui-sort-list" class="flex flex-col gap-1">
      <li v-for="item in items" :key="item.id" :data-row="item.id" class="cui-sort-list__row" :class="{ 'cui-sort-list__row--lifted': item.id === sorting }">
        <span
          v-if="editable"
          class="cui-sort-list__grip"
          :aria-label="t('common.action.move', { name: item.name })"
          @pointerdown="grab($event, item.id)"
          @touchstart.stop
        >
          <i-mdi:drag />
        </span>
        <span class="cui-sort-list__text" :class="{ 'opacity-50': item.dimmed }">
          <span class="cui-sort-list__name">{{ item.name }}</span>
          <span v-if="item.detail" class="cui-sort-list__detail">{{ item.detail }}</span>
        </span>
        <slot name="action" :item="item" />
      </li>
    </TransitionGroup>
  </div>
</template>

<script setup lang="ts">
import { hapticImpact } from '@/common/haptics.js';

import type { CuiSortListEmits, CuiSortListProps } from './types.js';

const props = defineProps<CuiSortListProps>();
const emit = defineEmits<CuiSortListEmits>();

const { t } = useI18n();
const editable = useEditable();

const listRef = useTemplateRef<HTMLDivElement>('listRef');
const sorting = ref<string>();

function grab(event: PointerEvent, id: string) {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  event.preventDefault();
  sorting.value = id;
  hapticImpact();
  window.addEventListener('pointermove', follow);
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);
}

function follow(event: PointerEvent) {
  const list = listRef.value;
  const id = sorting.value;
  if (!list || !id) return;
  const y = event.clientY - list.getBoundingClientRect().top;
  const over = Array.from(list.querySelectorAll<HTMLElement>('[data-row]')).find((row) => y >= row.offsetTop && y < row.offsetTop + row.offsetHeight);
  const target = over?.dataset.row;
  if (!target || target === id) return;
  const ids = props.items.map((item) => item.id).filter((entry) => entry !== id);
  ids.splice(
    props.items.findIndex((item) => item.id === target),
    0,
    id,
  );
  emit('sort', ids);
}

function drop() {
  sorting.value = undefined;
  window.removeEventListener('pointermove', follow);
  window.removeEventListener('pointerup', drop);
  window.removeEventListener('pointercancel', drop);
}

onBeforeUnmount(drop);
</script>

<style scoped>
.cui-sort-list {
  position: relative;
}

.cui-sort-list__row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.25rem 0.25rem 0;
  border-radius: 1.125rem;
  background: var(--p-content-background);
  transition: box-shadow 0.15s ease;
}

.cui-sort-list__row--lifted {
  position: relative;
  z-index: 1;
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.25);
}

.cui-sort-list__grip {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 2.75rem;
  height: 2.75rem;
  color: var(--text-secondary-color);
  cursor: grab;
  touch-action: none;
}

.cui-sort-list__grip svg {
  width: 1.25rem;
  height: 1.25rem;
}

.cui-sort-list__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.cui-sort-list__name,
.cui-sort-list__detail {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cui-sort-list__name {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-color);
}

.cui-sort-list__detail {
  font-size: 0.75rem;
  color: var(--text-secondary-color);
}

.cui-sort-list-move {
  transition: transform 0.15s ease;
}
</style>
