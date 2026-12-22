<template>
  <ProgressSpinner v-if="group.running" class="w-[18px] h-[18px] m-0 shrink-0" stroke-width="5" />
  <span v-else class="flex items-center gap-1.5 shrink-0">
    <Tag v-for="badge in badges" :key="badge.value" :severity="badge.severity" :value="badge.value" />
  </span>
</template>

<script setup lang="ts">
import type { CheckStatus } from '@shared/types';
import type { DiagnosticGroup } from './types.js';

const props = defineProps<{ group: DiagnosticGroup }>();

const { t } = useI18n();

const badges = computed(() => {
  const count = (status: CheckStatus) => props.group.steps.filter((step) => step.status === status).length;
  const errors = count('error');
  const warnings = count('warning');

  if (!props.group.steps.length) return [{ severity: 'secondary', value: t('components.diagnostics.badge_untested') }];
  if (errors || warnings) {
    return [
      ...(errors ? [{ severity: 'danger', value: t('components.diagnostics.badge_errors', { count: errors }, errors) }] : []),
      ...(warnings ? [{ severity: 'warn', value: t('components.diagnostics.badge_warnings', { count: warnings }, warnings) }] : []),
    ];
  }
  return count('ok')
    ? [{ severity: 'success', value: t('components.diagnostics.badge_ok') }]
    : [{ severity: 'secondary', value: t('components.diagnostics.badge_info') }];
});
</script>
