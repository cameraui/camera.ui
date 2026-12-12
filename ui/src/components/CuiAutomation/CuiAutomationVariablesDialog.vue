<template>
  <div class="flex flex-col gap-4 min-w-0">
    <template v-if="isBusy && !variables">
      <Skeleton v-for="i in 3" :key="i" height="48px" />
    </template>

    <CuiEmptyState v-else-if="!groups.length" :title="t('views.automations.variables_empty')" :hint="t('views.automations.variables_empty_hint')">
      <template #icon>
        <i-mdi:variable-box />
      </template>
    </CuiEmptyState>

    <div v-for="group in groups" v-else :key="group.key" class="flex flex-col gap-2">
      <span class="text-xs font-medium text-muted">{{ group.title }}</span>
      <div v-for="entry in group.entries" :key="entry.name" class="flex items-center gap-2 border border-surface rounded-lg px-3 py-2 min-w-0">
        <div class="flex flex-col flex-1 min-w-0">
          <span class="text-sm font-mono text-color truncate">{{ template(entry) }}</span>
          <span v-tooltip="{ value: entry.value }" class="text-xs text-muted truncate">{{ entry.value || '""' }}</span>
          <span v-if="entry.expiresAt" class="text-xs text-muted">{{
            t('views.automations.variables_expires', { time: formatTimeAgo(new Date(entry.expiresAt)) })
          }}</span>
        </div>
        <Button
          v-tooltip="t('views.automations.variables_clear')"
          severity="danger"
          text
          rounded
          class="cui-icon-sm shrink-0"
          :disabled="isPending"
          @click="clearVariable({ scope: entry.scope, flowId: entry.flowId, name: entry.name })"
        >
          <template #icon><i-mdi:delete-outline width="100%" height="100%" /></template>
        </Button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatTimeAgo } from '@vueuse/core';

import { AutomationsQuery } from '@/api/routes/automations.js';

import type { StoredVariable } from '@shared/types';

const automationsQuery = new AutomationsQuery();

const { t } = useI18n();

const { data: variables, isBusy } = automationsQuery.getAutomationVariablesQuery();
const { data: automations } = automationsQuery.getAutomationsQuery();
const { mutate: clearVariable, isPending } = automationsQuery.clearAutomationVariableQuery();

const groups = computed(() => {
  const entries = [...(variables.value ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const global = entries.filter((entry) => entry.scope === 'global');
  const flowIds = [...new Set(entries.filter((entry) => entry.scope === 'automation').map((entry) => entry.flowId ?? ''))];
  return [
    ...(global.length ? [{ key: 'global', title: t('views.automations.variables_global'), entries: global }] : []),
    ...flowIds.map((flowId) => ({
      key: flowId,
      title: automations.value?.find((flow) => flow._id === flowId)?.name ?? flowId,
      entries: entries.filter((entry) => entry.flowId === flowId),
    })),
  ];
});

function template(entry: StoredVariable): string {
  return `{{${entry.scope === 'global' ? 'global' : 'state'}.${entry.name}}}`;
}
</script>
