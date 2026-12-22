<template>
  <div class="flex flex-col gap-6">
    <div class="flex items-start gap-3">
      <component :is="target ? IconCheck : IconError" class="w-6 h-6 shrink-0" :class="target ? 'text-green-500' : 'text-red-500'" />
      <div class="flex flex-col gap-1 min-w-0">
        <span class="text-base font-semibold text-color">{{ summary }}</span>
        <span v-if="target" class="text-sm text-muted break-all">{{ target.url }}</span>
      </div>
    </div>

    <Accordion :value="['attempts']" multiple>
      <AccordionPanel value="attempts">
        <AccordionHeader class="px-0">
          <span class="flex items-center gap-3 w-full pr-3">
            <span class="text-color font-normal flex-1 min-w-0">{{ $t('components.connection_details.last_attempt') }}</span>
            <Tag class="shrink-0" :severity="attemptState.severity" :value="attemptState.value" />
          </span>
        </AccordionHeader>
        <AccordionContent :pt="{ content: { class: 'px-0' } }">
          <DiagnosticsSteps v-if="steps.length" :steps="steps" />
          <p v-else class="text-sm text-muted">{{ $t('components.connection_details.no_attempts') }}</p>
        </AccordionContent>
      </AccordionPanel>

      <AccordionPanel value="server">
        <AccordionHeader class="px-0">
          <span class="flex items-center gap-3 w-full pr-3">
            <span class="text-color font-normal flex-1 min-w-0">{{ $t('components.connection_details.server_view') }}</span>
            <Tag class="shrink-0" severity="secondary" :value="currentType" />
          </span>
        </AccordionHeader>
        <AccordionContent :pt="{ content: { class: 'px-0' } }">
          <span class="text-sm text-color break-all">{{ currentAddress }}</span>
        </AccordionContent>
      </AccordionPanel>
    </Accordion>
  </div>
</template>

<script setup lang="ts">
import IconCheck from '~icons/mdi/check-circle';
import IconError from '~icons/mdi/close-circle';

import { ApiQuery } from '@/api/routes/api.js';
import { copyToClipboard } from '@/common/utils.js';
import { useBootMode } from '@/connection/bootApp.js';
import { isLanTarget } from '@/connection/endpointScope.js';
import { getConnection, isConnectionBooted } from '@/connection/instance.js';
import DiagnosticsSteps from '../Diagnostics/DiagnosticsSteps.vue';

import type { Endpoint } from '@camera.ui/transport';
import type { CheckStatus } from '@shared/types';
import type { DiagnosticStep } from '../Diagnostics/types.js';
import type { AttemptRow, ConnectionDetailsProps } from './types.js';

const props = defineProps<ConnectionDetailsProps>();

const apiQuery = new ApiQuery();
const toast = useCuiToast();
const { t } = useI18n();

const { data: apiInfo } = apiQuery.apiInfoQuery();

const connection = isConnectionBooted() ? getConnection() : undefined;
const bootMode = useBootMode();
const round = computed(() => connection?.attempts.rounds.value[0]);

const target = computed(() => connection?.target.value?.endpoint);
const summary = computed(() =>
  target.value ? `${t('components.connection_details.state_connected')} · ${scopeLabel(target.value)}` : t('components.connection_details.no_target'),
);

const rows = computed<AttemptRow[]>(
  () =>
    round.value?.attempts.map((attempt) => ({
      ...attempt,
      modeLabel: scopeLabel({ url: attempt.url, mode: attempt.mode }),
    })) ?? [],
);

const steps = computed<DiagnosticStep[]>(() =>
  rows.value.map((row) => ({ status: stepStatus(row), label: row.modeLabel, lines: [`${formatDuration(row)} · ${outcomeLabel(row)}`, row.url] })),
);

const attemptState = computed(() => {
  if (!rows.value.length) return { severity: 'secondary', value: t('components.connection_details.state_none') };
  if (rows.value.some((row) => row.outcome === 'connected')) return { severity: 'success', value: t('components.connection_details.state_connected') };
  if (rows.value.some((row) => row.outcome === 'pending')) return { severity: 'secondary', value: t('components.connection_details.state_pending') };
  return { severity: 'danger', value: t('components.connection_details.state_failed') };
});

function scopeLabel(endpoint: Endpoint): string {
  return isLanTarget(endpoint, bootMode) ? t('components.connection_details.mode_lan') : t('components.connection_details.mode_wan');
}

function isInUse(row: AttemptRow): boolean {
  return row.outcome === 'connected' && row.url === target.value?.url;
}

function stepStatus(row: AttemptRow): CheckStatus {
  if (isInUse(row)) return 'ok';
  if (row.outcome === 'failed') return target.value ? 'warning' : 'error';
  return 'skipped';
}

function formatDuration(row: AttemptRow): string {
  if (row.durationMs === undefined) return '…';
  return row.durationMs >= 1000 ? `${(row.durationMs / 1000).toFixed(1)} s` : `${row.durationMs} ms`;
}

function outcomeLabel(row: AttemptRow): string {
  if (isInUse(row)) return t('components.connection_details.outcome_connected');
  if (row.outcome === 'connected') return t('components.connection_details.outcome_reachable');
  if (row.outcome === 'superseded') return t('components.connection_details.outcome_superseded');
  if (row.outcome === 'pending') return t('components.connection_details.outcome_pending');
  if (row.reason?.includes('timeout')) return t('components.connection_details.outcome_timeout');
  return row.reason ?? t('components.connection_details.outcome_failed');
}

async function onConfirm(): Promise<void | null> {
  const lines = [
    new Date().toISOString(),
    `camera.ui ${apiInfo.value?.version ?? '?'}`,
    '',
    target.value ? `${summary.value}: ${target.value.url}` : summary.value,
    `server sees: ${props.currentType} ${props.currentAddress}`,
    '',
  ];
  for (const row of rows.value) {
    lines.push(`${isInUse(row) ? '+' : '-'} ${row.modeLabel} ${row.url} ${formatDuration(row)} ${outcomeLabel(row)}`);
  }
  if (round.value?.reason) lines.push('', round.value.reason);

  if (await copyToClipboard(lines.join('\n'))) {
    toast.add({ severity: 'success', detail: t('components.connection_details.copied'), life: 2000 });
    return;
  }

  toast.add({ severity: 'error', detail: t('components.connection_details.copy_failed'), life: 3000 });
  return null;
}

defineExpose({ onConfirm });
</script>
