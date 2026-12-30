<template>
  <button
    v-tooltip.top="t('common.action.more')"
    type="button"
    class="cui-entry-more inline-flex shrink-0 w-8 h-8 items-center justify-center rounded-full cursor-pointer text-muted-color hover:bg-surface-400/20 disabled:opacity-50 disabled:pointer-events-none"
    aria-haspopup="menu"
    :aria-label="t('common.action.more')"
    @click.stop="emit('click', $event)"
  >
    <i-tabler:dots-vertical class="w-5 h-5" />
  </button>
</template>

<script setup lang="ts">
import type { CuiEntryMoreEmits } from '../CuiEntryMenu/types.js';

const emit = defineEmits<CuiEntryMoreEmits>();

const { t } = useI18n();
</script>
