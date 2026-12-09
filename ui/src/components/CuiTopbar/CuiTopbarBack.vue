<template>
  <Button severity="secondary" text class="cui-button p-2 text-color non-draggable-region" :aria-label="$t('components.form.button.back')" @click="back">
    <template #icon>
      <i-weui:back-filled class="w-6 h-6" />
    </template>
  </Button>
</template>

<script setup lang="ts">
import { useSwipeBack } from './useSwipeBack.js';

import type { CuiTopbarBackProps } from './types.js';

const props = defineProps<CuiTopbarBackProps>();

const { goBack } = useBackNavigation();

function back(): void {
  goBack(props.fallback);
}

useSwipeBack(back);
</script>
