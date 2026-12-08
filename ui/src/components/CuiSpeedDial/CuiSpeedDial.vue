<template>
  <CuiFabMenu v-model:open="open" :label="t('components.form.tooltip.more')" :loading :subtle dismissable>
    <CuiFloatingButton
      v-for="item in [...model].reverse()"
      :key="item.label"
      :tooltip-props="{ value: item.label }"
      :button-props="{ severity: 'secondary', ...item.buttonProps, loading }"
      :icon="item.icon"
      :icon-props="{ width: '100%', height: '100%' }"
      @click="item.command()"
    />
  </CuiFabMenu>
</template>

<script setup lang="ts">
import type { CuiSpeedDialProps } from './types.js';

defineProps<CuiSpeedDialProps>();
const open = defineModel<boolean>('open', { default: false });

const { t } = useI18n();
</script>
