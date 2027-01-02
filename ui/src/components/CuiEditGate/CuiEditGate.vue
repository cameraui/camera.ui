<template>
  <div class="min-w-0" :class="{ 'flex flex-col': hinted }">
    <div v-if="hinted" class="flex items-center gap-2 mb-4 text-sm text-muted" :class="hintClass">
      <i-mdi:eye-outline class="w-4 h-4 shrink-0" />
      <span>{{ right ? $t('access.message.needs_right', { right: rightName(right) }) : $t('access.message.view_only') }}</span>
    </div>
    <div v-if="$slots.default" :key="String(editable)" ref="content" class="min-w-0 h-full" :class="{ 'cui-view-only': !editable, 'flex-1': hinted }">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { rightName } from '@/common/accessRights.js';
import { lockFields } from '@/common/lockFields.js';
import { EDITABLE_KEY } from './types.js';

import type { CuiEditGateProps } from './types.js';

const props = defineProps<CuiEditGateProps>();

const content = useTemplateRef('content');

const outer = useEditable();
const editable = computed(() => (props.right ? can(props.right) : props.editable));
const hinted = computed(() => !editable.value && outer.value);

let unlock: (() => void) | undefined;

provide(
  EDITABLE_KEY,
  computed(() => editable.value && outer.value),
);

watch(content, (element) => {
  unlock?.();
  unlock = element && !editable.value ? lockFields(element) : undefined;
});

onBeforeUnmount(() => {
  unlock?.();
});
</script>

<style scoped>
:deep([data-cui-locked]) {
  pointer-events: none;
  opacity: 0.6;
}

/* whoever only looks gets no button, unless it is marked as one that changes nothing */
.cui-view-only :deep(:is(.p-button, .cui-entry-more, .cui-floating-button):not([data-cui-usable], [data-cui-usable] *, .cui-list-item *, .p-paginator *)),
.cui-view-only :deep(div:has(> .p-button):not(:has(> :not(.p-button), > [data-cui-usable]), [data-cui-usable] *, .cui-list-item, .cui-list-item *, .p-paginator *)) {
  display: none;
}
</style>
