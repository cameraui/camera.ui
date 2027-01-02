<template>
  <div v-if="rows.length" class="flex flex-col gap-2">
    <div v-for="row in rows" :key="row.key" class="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary-500/10">
      <i-mdi:bell-off-outline class="w-4 h-4 text-primary shrink-0" />
      <span class="flex-1 min-w-0 text-xs text-color">{{ row.label }}</span>
      <Button v-if="row.end" text size="small" class="cui-button-small shrink-0" :label="$t('quick_actions.mute.unmute')" :disabled="unmuting" @click="row.end()" />
    </div>
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n();
const { mutedUntil, automationMute, unmuting, muteLabel, unmute, unmuteAutomation } = useNotificationMute();

const MAX_NAMES = 2;

const rows = computed(() => {
  const list: { key: string; label: string; end?: () => void }[] = [];
  const isAdmin = hasFullAccess();
  const { everyone, user, cameras = [] } = automationMute.value ?? {};

  const shared = isSharedAccount();

  if (mutedUntil.value) list.push({ key: 'own', label: muteLabel('muted_until', mutedUntil.value), end: shared ? undefined : () => unmute() });
  // the widest mute covers the ones below it
  if (everyone) {
    list.push({ key: 'everyone', label: t('quick_actions.mute.automation_everyone'), end: isAdmin ? () => unmuteAutomation('everyone') : undefined });
  } else if (user) {
    list.push({ key: 'user', label: t('quick_actions.mute.automation_user'), end: shared ? undefined : () => unmuteAutomation('user') });
  } else if (cameras.length) {
    const label =
      cameras.length > MAX_NAMES
        ? t('quick_actions.mute.automation_camera_count', { count: cameras.length })
        : t('quick_actions.mute.automation_cameras', { cameras: cameras.join(', ') });
    list.push({ key: 'cameras', label, end: isAdmin ? () => unmuteAutomation('cameras') : undefined });
  }
  return list;
});
</script>
