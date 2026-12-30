<template>
  <div class="flex flex-col field-gap">
    <label class="cui-label">{{ label }}</label>
    <Select v-model="roleId" :options="options" option-label="label" option-value="value" :disabled="disabled" fluid>
      <template #option="{ option }">
        <div class="flex min-w-0 flex-col">
          <span>{{ option.label }}</span>
          <span v-if="option.hint" class="text-xs text-muted whitespace-normal">{{ option.hint }}</span>
        </div>
      </template>
    </Select>
    <Message v-if="hint" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ hint }}</Message>
  </div>
</template>

<script setup lang="ts">
import { roleName } from '@/common/accessRights.js';

import type { CuiRoleSelectProps } from './types.js';

const props = defineProps<CuiRoleSelectProps>();

const roleId = defineModel<string>({ required: true });

const { t } = useI18n();

const options = computed(() => [
  ...(props.admin ? [{ value: 'admin', label: t('account.role.admin'), hint: t('access.grant.admin_hint') }] : []),
  ...props.roles.map((role) => ({ value: role.id, label: roleName(role), hint: role.builtin ? t(`access.role.${role.id as 'user'}_hint`) : undefined })),
]);

const hint = computed(() => options.value.find(({ value }) => value === roleId.value)?.hint);
</script>
