<template>
  <div class="flex flex-col">
    <div class="flex items-start gap-3 px-4 pt-4 pb-3">
      <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" :class="auditTone(entry)">
        <component :is="auditIcon(entry)" class="h-5 w-5" />
      </div>
      <div class="min-w-0 flex-1">
        <h2 class="text-base font-semibold text-color break-words">{{ auditAction(entry) }}</h2>
        <p class="mt-0.5 text-xs text-muted">
          <template v-if="auditKind(entry)">{{ auditArea(entry.right) }} · </template>{{ formatDateTime(entry.time) }}
        </p>
      </div>
      <Button v-if="closable" text rounded severity="secondary" class="cui-icon-md shrink-0 -mt-1 -mr-1" :aria-label="$t('common.action.close')" @click="emit('close')">
        <template #icon>
          <i-mdi:close width="100%" height="100%" />
        </template>
      </Button>
    </div>

    <div class="px-4 pb-4">
      <dl class="flex flex-col divide-y divide-(--border-color) text-sm">
        <div v-for="row in rows" :key="row.label" class="flex items-baseline justify-between gap-4 py-2.5">
          <dt class="shrink-0 text-muted">{{ row.label }}</dt>
          <dd class="min-w-0 text-right break-words" :class="row.tone ?? 'text-color'">{{ row.value }}</dd>
        </div>
      </dl>

      <p v-if="entry.unread" class="mt-2 text-xs text-muted">{{ $t('audit.detail.unread') }}</p>

      <div v-if="filters.length" class="mt-2 flex flex-wrap gap-2">
        <Button v-for="{ label, filter } in filters" :key="label" severity="secondary" class="cui-button-small" :label="label" @click="emit('filter', filter)" />
      </div>
    </div>

    <div v-if="changes.length" class="border-t border-color p-4">
      <span class="section-title mb-1">{{ $t('audit.field.changes') }}</span>
      <dl class="flex flex-col divide-y divide-(--border-color) text-sm">
        <div v-for="{ label, before, after } in changes" :key="label" class="flex flex-col gap-1.5 py-2.5">
          <dt class="text-color">{{ label }}</dt>
          <dd v-if="before && after" class="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-[13px]">
            <span class="audit-value text-muted">{{ before }}</span>
            <i-carbon:arrow-right class="h-4 w-4 text-muted" />
            <span class="audit-value text-color">{{ after }}</span>
          </dd>
          <dd v-else class="audit-value text-[13px] text-color">{{ before || after }}</dd>
        </div>
      </dl>
    </div>

    <div v-if="fields.length" class="border-t border-color p-4">
      <span class="section-title mb-2">{{ $t('audit.field.fields') }}</span>
      <div class="flex flex-wrap gap-1.5">
        <code v-for="field in fields" :key="field" class="audit-value max-w-full font-mono text-xs text-color">{{ field }}</code>
      </div>
    </div>

    <div v-if="!pluginCall" class="border-t border-color p-4">
      <span class="section-title mb-1">{{ $t('audit.field.call') }}</span>
      <code class="block font-mono text-xs text-color break-words">{{ entry.action }}</code>
      <p v-if="entry.summary" class="mt-1 text-xs text-muted">{{ entry.summary }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { auditIcon, auditTone } from '@/common/auditIcons.js';
import { auditAction, auditArea, auditChanges, auditKind, auditNames, auditTargets, auditUser } from '@/common/auditText.js';
import { formatDateTime, formatTime } from '@/common/format.js';

import type { AuditResult } from '@shared/types';
import type { CuiAuditDetailEmits, CuiAuditDetailProps } from './types.js';

const props = defineProps<CuiAuditDetailProps>();

const emit = defineEmits<CuiAuditDetailEmits>();

const { t } = useI18n();

const RESULT_TONES: Partial<Record<AuditResult, string>> = { refused: 'text-red-500', failed: 'text-orange-500' };

const rows = computed(() => {
  const { until, count, via, address, cameras, result } = props.entry;
  return [
    { label: t('common.field.user'), value: auditUser(props.entry) },
    { label: via ? t(`audit.via.${via.kind}`) : '', value: via?.name },
    { label: t('common.field.address'), value: address },
    { label: t('audit.field.cameras'), value: auditNames(cameras) },
    { label: t('audit.field.targets'), value: auditNames(auditTargets(props.entry)) },
    { label: t('common.field.result'), value: t(`audit.result.${result ?? 'unknown'}`), tone: result && RESULT_TONES[result] },
    { label: t('audit.field.repeated_label'), value: count && until ? t('audit.field.repeated', { count, time: formatTime(until) }) : '' },
  ].filter(({ value }) => value);
});

const pluginCall = computed(() => props.entry.action.startsWith('plugin.'));
const changes = computed(() => auditChanges(props.entry));
const fields = computed(() => (changes.value.length ? [] : (props.entry.fields ?? []).map(fieldText)));

const filters = computed(() => {
  const { user, cameras } = props.entry;
  return [
    ...(user ? [{ label: t('audit.detail.same_user'), filter: { user: user.id } }] : []),
    ...(cameras?.length === 1 ? [{ label: t('audit.detail.same_camera'), filter: { camera: cameras[0].id } }] : []),
  ];
});

function fieldText(field: string): string {
  const [name, value] = field.split('=');
  const time = Number(value) / (name.endsWith('Us') ? 1000 : 1);
  return /(Us|Ms)$/.test(name) && time > 1e12 ? `${name}=${formatDateTime(time)}` : field;
}
</script>

<style scoped>
.audit-value {
  min-width: 0;
  padding: 0.25rem 0.5rem;
  border-radius: 8px;
  background: var(--card-inner-background);
  white-space: pre-line;
  overflow-wrap: anywhere;
}
</style>
