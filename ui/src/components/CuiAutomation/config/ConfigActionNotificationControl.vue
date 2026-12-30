<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('common.noun.notifications') }}</label>
      <Select
        :model-value="data.mode ?? 'disable'"
        :options="modeOptions"
        option-label="label"
        option-value="value"
        class="w-full"
        @update:model-value="update('mode', $event)"
      />
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automation_actions.mute.scope') }}</label>
      <Select
        :model-value="data.scope ?? 'global'"
        :options="scopeOptions"
        option-label="label"
        option-value="value"
        class="w-full"
        @update:model-value="update('scope', $event)"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ scopeHint }}</Message>
    </div>

    <div v-if="data.scope === 'user'" class="flex flex-col field-gap">
      <label class="cui-label">{{ t('common.field.user') }}</label>
      <Select
        :model-value="data.userId ?? ''"
        :options="userOptions"
        option-label="label"
        option-value="value"
        :loading="usersLoading"
        :placeholder="t('automation_actions.mute.user_placeholder')"
        filter
        class="w-full"
        @update:model-value="update('userId', $event)"
      />
    </div>

    <div v-if="data.scope === 'camera'" class="flex flex-col field-gap">
      <label class="cui-label">{{ t('common.noun.camera') }}</label>
      <Select
        :model-value="data.cameraId ?? ''"
        :options="cameraOptions"
        option-label="label"
        option-value="value"
        :placeholder="t('automations.step.select_camera')"
        filter
        class="w-full"
        @update:model-value="update('cameraId', $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { UsersQuery } from '@/api/routes/users.js';

import { useCameraOptions } from './useCameraOptions.js';

import type { ConfigActionNotificationControlProps, ConfigNodeUpdateEmits } from '../types.js';

const usersQuery = new UsersQuery();

const props = defineProps<ConfigActionNotificationControlProps>();
const emit = defineEmits<ConfigNodeUpdateEmits>();

const { t } = useI18n();
const { user } = useAuthStore();
const { cameraOptions } = useCameraOptions();
const { data: users, isLoading: usersLoading } = usersQuery.getUsersQuery({ pageSize: 1000 });

const modeOptions = [
  { label: t('automation_actions.mute.mode_enable'), value: 'enable' },
  { label: t('automation_actions.mute.mode_disable'), value: 'disable' },
];
const scopeOptions = [
  { label: t('automation_actions.mute.scope_global'), value: 'global' },
  { label: t('automation_actions.mute.scope_camera'), value: 'camera' },
  { label: t('automation_actions.mute.scope_user'), value: 'user' },
].filter(({ value }) => value === 'user' || can('users:write'));

const userOptions = computed(() => {
  if (!can('users:write') && user) return [{ value: user._id, label: user.username }];
  return (users.value?.result ?? []).map((u) => ({ value: u._id, label: u.username }));
});

const scopeHint = computed(() => {
  if (props.data.scope === 'user') return t('automation_actions.mute.scope_user_hint');
  if (props.data.scope === 'camera') return t('automation_actions.mute.scope_camera_hint');
  return t('automation_actions.mute.scope_global_hint');
});

function update(key: string, value: unknown) {
  emit('update:data', { [key]: value });
}
</script>
