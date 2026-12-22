<template>
  <ol class="flex flex-col">
    <li v-for="(step, index) in steps" :key="index" class="flex gap-3">
      <div class="flex flex-col items-center shrink-0">
        <component :is="ICONS[step.status]" class="w-5 h-5 shrink-0" :class="COLORS[step.status]" />
        <span v-if="index < steps.length - 1" class="diagnostics-line" />
      </div>
      <div class="flex flex-col gap-1 min-w-0 flex-1" :class="{ 'pb-5': index < steps.length - 1 }">
        <span class="text-sm font-semibold text-color [overflow-wrap:anywhere]">{{ step.label }}</span>
        <span v-for="line in step.lines" :key="line" class="text-sm text-muted [overflow-wrap:anywhere]">{{ line }}</span>
        <span v-if="step.hint" class="diagnostics-hint" :class="{ 'diagnostics-hint-plain': step.status === 'info' }">{{ step.hint }}</span>
      </div>
    </li>
  </ol>
</template>

<script setup lang="ts">
import IconAlert from '~icons/mdi/alert';
import IconCheck from '~icons/mdi/check-circle';
import IconError from '~icons/mdi/close-circle';
import IconInfo from '~icons/mdi/information';

import type { CheckStatus } from '@shared/types';
import type { DiagnosticStep } from './types.js';

defineProps<{ steps: DiagnosticStep[] }>();

const ICONS = { ok: IconCheck, info: IconInfo, warning: IconAlert, error: IconError, skipped: IconInfo };
const COLORS: Record<CheckStatus, string> = {
  ok: 'text-green-500',
  info: 'text-muted',
  warning: 'text-yellow-500',
  error: 'text-red-500',
  skipped: 'text-muted',
};
</script>

<style scoped>
.diagnostics-line {
  flex: 1;
  width: 1px;
  margin: 0.25rem 0;
  background: var(--border-color-inner);
}

.diagnostics-hint {
  align-self: flex-start;
  margin-top: 0.25rem;
  padding: 0.5rem 0.75rem;
  border-radius: 0.5rem;
  background: var(--p-button-secondary-background);
  color: var(--text-color);
  font-size: 0.875rem;
  overflow-wrap: anywhere;
}

.diagnostics-hint-plain {
  margin-top: 0;
  padding: 0;
  background: none;
}
</style>
