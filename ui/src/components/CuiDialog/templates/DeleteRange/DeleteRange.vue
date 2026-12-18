<template>
  <div class="flex flex-col gap-4">
    <span class="text-wrap">{{ $t('components.player.delete_range_confirm') }}</span>
    <div class="flex flex-col gap-1">
      <span class="text-sm">{{ $t('components.player.delete_range_locked') }}</span>
      <span v-for="range in lockedRanges" :key="range" class="text-sm text-muted flex items-center gap-2">
        <i-tabler:lock class="w-4 h-4 shrink-0 text-amber-500" />
        {{ range }}
      </span>
    </div>
    <CuiToggleRow
      :label="$t('components.player.delete_range_include_locked')"
      :hint="$t('components.player.delete_range_include_locked_hint')"
      label-for="deleteRangeLocked"
    >
      <ToggleSwitch v-model="includeLocked" input-id="deleteRangeLocked" />
    </CuiToggleRow>
  </div>
</template>

<script setup lang="ts">
import type { CustomDialogComponent } from '@/composables/useCuiDialog.js';
import type { DeleteRangeProps } from './types.js';

defineProps<DeleteRangeProps>();

const includeLocked = ref(false);

defineExpose<CustomDialogComponent>({
  onConfirm: async () => includeLocked.value,
});
</script>
