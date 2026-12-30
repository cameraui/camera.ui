<template>
  <button
    type="button"
    class="audit-entry flex w-full cursor-pointer items-center gap-3 px-2 py-3 text-left sm:gap-4"
    :class="{ 'audit-entry-active': active }"
    :aria-current="active || undefined"
    :data-row-id="entry.id"
  >
    <span class="hidden min-w-11 shrink-0 whitespace-nowrap text-xs text-muted tabular-nums sm:block">{{ formatTime(entry.time) }}</span>

    <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" :class="auditTone(entry)">
      <component :is="auditIcon(entry)" class="h-5 w-5" />
    </span>

    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="flex items-center gap-2">
        <span class="truncate text-sm font-medium text-color">{{ auditAction(entry) }}</span>
        <Tag v-if="refused" :severity="entry.result === 'refused' ? 'danger' : 'warn'" :value="$t(`audit.result.${entry.result!}`)" class="shrink-0 text-[10px]" />
        <span v-if="entry.count" class="shrink-0 text-xs text-muted tabular-nums">×{{ formatNumber(entry.count) }}</span>
        <span class="ml-auto shrink-0 pl-2 text-xs text-muted tabular-nums sm:hidden">{{ formatTime(entry.time) }}</span>
        <span v-if="entry.via" class="ml-auto hidden max-w-56 shrink-0 truncate pl-2 text-xs text-muted sm:block">{{
          entry.via.name ?? $t(`audit.via.${entry.via.kind}`)
        }}</span>
      </span>
      <span class="truncate text-[13px] text-muted">{{ about }}</span>
    </span>
  </button>
</template>

<script setup lang="ts">
import { auditIcon, auditTone } from '@/common/auditIcons.js';
import { auditAbout, auditAction, auditUser } from '@/common/auditText.js';
import { formatNumber, formatTime } from '@/common/format.js';

import type { CuiAuditEntryProps } from './types.js';

const props = defineProps<CuiAuditEntryProps>();

const refused = computed(() => props.entry.result === 'refused' || props.entry.result === 'failed');
const about = computed(() => [auditUser(props.entry), auditAbout(props.entry)].filter(Boolean).join(' · '));
</script>

<style scoped>
.audit-entry:hover {
  background: var(--card-inner-background);
}

.audit-entry:active {
  background: var(--card-inner-background);
  transition: none;
}

.audit-entry-active,
.audit-entry-active:hover {
  background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
}
</style>
