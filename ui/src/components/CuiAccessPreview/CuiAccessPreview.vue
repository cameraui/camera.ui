<template>
  <div class="cui-access-preview shadow-xl" :style="{ bottom: `calc(${bottombarHeight}px + 1rem + var(--safe-area-inset-bottom))` }" role="status">
    <i-mdi:eye-outline class="w-5 h-5 shrink-0" />
    <span class="min-w-0 truncate text-sm text-color">{{ $t('access.preview.active', { name }) }}</span>
    <Button class="cui-button-medium shrink-0" :label="$t('access.preview.end')" :loading="isPending" @click="endPreview()" />
  </div>
</template>

<script setup lang="ts">
import { AuthQuery } from '@/api/routes/auth.js';

import type { CuiAccessPreviewProps } from './types.js';

defineProps<CuiAccessPreviewProps>();

const { bottombarHeight } = useSharedCuiStates();

const { mutate: endPreview, isPending } = new AuthQuery().endPreviewQuery();
</script>

<style scoped>
.cui-access-preview {
  position: fixed;
  left: 50%;
  transform: translateX(-50%);
  z-index: 9999;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  max-width: calc(100vw - 2rem);
  padding: 0.5rem 0.5rem 0.5rem 1rem;
  border: 1px solid var(--border-color);
  border-radius: var(--p-overlay-popover-border-radius);
  background: var(--card-background);
}
</style>
