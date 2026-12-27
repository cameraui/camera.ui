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
            <span class="text-color font-normal flex-1 min-w-0">{{ $t('servers.attempt.last_attempt') }}</span>
            <Tag class="shrink-0" :severity="attemptState.severity" :value="attemptState.value" />
          </span>
        </AccordionHeader>
        <AccordionContent :pt="{ content: { class: 'px-0' } }">
          <DiagnosticsSteps v-if="steps.length" :steps="steps" />
          <p v-else class="text-sm text-muted">{{ $t('servers.attempt.empty') }}</p>
        </AccordionContent>
      </AccordionPanel>

      <AccordionPanel value="server">
        <AccordionHeader class="px-0">
          <span class="flex items-center gap-3 w-full pr-3">
            <span class="text-color font-normal flex-1 min-w-0">{{ $t('servers.attempt.server_view') }}</span>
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
import { formatDuration } from '@/common/format.js';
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
const summary = computed(() => (target.value ? `${t('servers.attempt.state_connected')} · ${scopeLabel(target.value)}` : t('servers.attempt.not_connected')));

const rows = computed<AttemptRow[]>(
  () =>
    round.value?.attempts.map((attempt) => ({
      ...attempt,
      modeLabel: scopeLabel({ url: attempt.url, mode: attempt.mode }),
    })) ?? [],
);

const steps = computed<DiagnosticStep[]>(() =>
  rows.value.map((row) => ({ status: stepStatus(row), label: row.modeLabel, lines: [`${elapsed(row)} · ${outcomeLabel(row)}`, row.url] })),
);

const attemptState = computed(() => {
  if (!rows.value.length) return { severity: 'secondary', value: t('servers.attempt.state_none') };
  if (rows.value.some((row) => row.outcome === 'connected')) return { severity: 'success', value: t('servers.attempt.state_connected') };
  if (rows.value.some((row) => row.outcome === 'pending')) return { severity: 'secondary', value: t('servers.attempt.state_pending') };
  return { severity: 'danger', value: t('servers.attempt.state_failed') };
});

function scopeLabel(endpoint: Endpoint): string {
  return isLanTarget(endpoint, bootMode) ? t('servers.attempt.scope_lan') : t('servers.attempt.scope_wan');
}

function isInUse(row: AttemptRow): boolean {
  return row.outcome === 'connected' && row.url === target.value?.url;
}

function stepStatus(row: AttemptRow): CheckStatus {
  if (isInUse(row)) return 'ok';
  if (row.outcome === 'failed') return target.value ? 'warning' : 'error';
  return 'skipped';
}

function elapsed(row: AttemptRow): string {
  return row.durationMs === undefined ? '…' : formatDuration(row.durationMs);
}

function outcomeLabel(row: AttemptRow): string {
  if (isInUse(row)) return t('servers.attempt.outcome_connected');
  if (row.outcome === 'connected') return t('servers.attempt.outcome_reachable');
  if (row.outcome === 'superseded') return t('servers.attempt.outcome_superseded');
  if (row.outcome === 'pending') return t('servers.attempt.outcome_pending');
  if (row.reason?.includes('timeout')) return t('servers.attempt.outcome_timeout');
  return row.reason ?? t('servers.attempt.outcome_failed');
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
    lines.push(`${isInUse(row) ? '+' : '-'} ${row.modeLabel} ${row.url} ${elapsed(row)} ${outcomeLabel(row)}`);
  }
  if (round.value?.reason) lines.push('', round.value.reason);

  if (await copyToClipboard(lines.join('\n'))) {
    toast.add({ severity: 'success', detail: t('servers.attempt.copied'), life: 2000 });
    return;
  }

  toast.add({ severity: 'error', detail: t('servers.attempt.copy_failed'), life: 3000 });
  return null;
}

defineExpose({ onConfirm });
</script>
