<template>
  <CuiFloatingBar :open :label="labelText">
    <Button
      v-if="discardable"
      v-tooltip.top="discardText"
      rounded
      severity="secondary"
      class="cui-edit-bar__button"
      :aria-label="discardText"
      :disabled="saving"
      @click="emit('discard')"
    >
      <template #icon>
        <CloseIcon width="100%" height="100%" />
      </template>
    </Button>
    <div class="cui-edit-bar__label">
      <slot name="label">{{ labelText }}</slot>
    </div>
    <slot />
    <Button
      v-tooltip.top="doneText"
      rounded
      class="cui-edit-bar__button cui-edit-bar__done text-white"
      :aria-label="doneText"
      :loading="saving"
      :disabled="doneDisabled"
      @click="emit('done')"
    >
      <template #icon>
        <CheckIcon width="100%" height="100%" />
      </template>
    </Button>
  </CuiFloatingBar>
</template>

<script setup lang="ts">
import CheckIcon from '~icons/mdi/check';
import CloseIcon from '~icons/mdi/close';

import CuiFloatingBar from '../CuiFloatingBar/CuiFloatingBar.vue';

import type { CuiEditBarEmits, CuiEditBarProps } from './types.js';

const props = defineProps<CuiEditBarProps>();
const emit = defineEmits<CuiEditBarEmits>();

const { t } = useI18n();

const doneText = computed(() => props.doneLabel ?? t('components.form.button.done'));
const labelText = computed(() => props.label ?? t('components.edit_bar.editing'));
const discardText = computed(() => props.discardLabel ?? t('components.form.button.discard'));
</script>

<style scoped>
.cui-edit-bar__button {
  width: 2.5rem;
  height: 2.5rem;
  flex-shrink: 0;
}

.cui-edit-bar__label {
  flex: 1;
  min-width: 0;
  padding-left: 0.5rem;
  font-size: 0.9375rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cui-edit-bar__done {
  margin-inline-start: 0.25rem;
}
</style>
