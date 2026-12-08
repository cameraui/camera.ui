<template>
  <CuiFloatingBar :open :origin :label>
    <Button v-tooltip.top="closeLabel" rounded severity="secondary" class="cui-fab-bar__close" :aria-label="closeLabel" @click="$emit('close')">
      <template #icon>
        <CloseIcon width="100%" height="100%" />
      </template>
    </Button>
    <span ref="countRef" class="cui-fab-bar__count">
      {{ labelFits ? label : count }}
      <span ref="measureRef" class="cui-fab-bar__measure" aria-hidden="true">{{ label }}</span>
    </span>
    <div class="cui-fab-bar__actions">
      <slot />
    </div>
  </CuiFloatingBar>
</template>

<script setup lang="ts">
import CloseIcon from '~icons/mdi/close';

import CuiFloatingBar from '../CuiFloatingBar/CuiFloatingBar.vue';

import type { CuiFabBarEmits, CuiFabBarProps } from './types.js';

const props = defineProps<CuiFabBarProps>();
defineEmits<CuiFabBarEmits>();

const { t } = useI18n();

const countRef = useTemplateRef<HTMLElement>('countRef');
const measureRef = useTemplateRef<HTMLElement>('measureRef');

const { width: countWidth } = useElementSize(countRef);
const { width: labelWidth } = useElementSize(measureRef);

const label = computed(() => t('components.fab_menu.selected', { count: props.count }));
const labelFits = computed(() => labelWidth.value <= countWidth.value);
</script>

<style scoped>
.cui-fab-bar__close {
  width: 2.5rem;
  height: 2.5rem;
  flex-shrink: 0;
}

.cui-fab-bar__count {
  position: relative;
  flex: 1;
  min-width: 0;
  padding-left: 0.5rem;
  font-size: 0.9375rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
}

.cui-fab-bar__measure {
  position: absolute;
  visibility: hidden;
}

.cui-fab-bar__actions {
  display: flex;
  flex-direction: row-reverse;
  align-items: center;
  gap: 0.125rem;
}
</style>
