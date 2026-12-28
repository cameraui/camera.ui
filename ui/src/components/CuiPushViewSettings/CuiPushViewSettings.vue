<template>
  <div>
    <span class="card-title">{{ $t('notification_settings.push_view.title') }}</span>
    <Card class="cui-card">
      <template #content>
        <div class="flex flex-col gap-6">
          <span class="text-sm">{{ $t('notification_settings.push_view.description') }}</span>

          <div class="flex flex-col gap-2">
            <CuiToggleRow :label="$t('notification_settings.push.mute_buttons')" :hint="$t('notification_settings.push.mute_buttons_hint')">
              <ToggleSwitch :model-value="muteActions" :loading="isPending" @update:model-value="updateDevice({ deviceId, patch: { muteActions: $event } })" />
            </CuiToggleRow>
          </div>

          <div v-if="sensors" class="flex flex-col field-gap">
            <label for="push-view-sensors" class="cui-label">{{ $t('notification_settings.push_view.sensors') }}</label>
            <Select input-id="push-view-sensors" :model-value="sensors" :options="modes" option-label="label" option-value="value" @update:model-value="saveSensors" />
            <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('notification_settings.push_view.sensors_hint') }}</Message>
          </div>
        </div>
      </template>
    </Card>
  </div>
</template>

<script setup lang="ts">
import { NotificationsQuery } from '@/api/routes/notifications.js';
import { getPushSensors, PUSH_SENSOR_MODES, setPushSensors } from '@/common/pushControls.js';

import type { PushSensorMode } from '@/common/pushControls.js';
import type { CuiPushViewSettingsProps } from './types.js';

const notificationsQuery = new NotificationsQuery();

defineProps<CuiPushViewSettingsProps>();

const { t } = useI18n();
const toast = useCuiToast();

const { mutate: updateDevice, isPending } = notificationsQuery.updateDeviceQuery();

const sensors = ref<PushSensorMode>();

const modes = computed(() => PUSH_SENSOR_MODES.map((value) => ({ label: t(`notification_settings.push_sensors.${value}`), value })));

async function saveSensors(next: PushSensorMode) {
  const previous = sensors.value;
  sensors.value = next;
  try {
    await setPushSensors(next);
  } catch (err: any) {
    sensors.value = previous;
    toast.add({ severity: 'error', detail: err, life: 3000 });
  }
}

onMounted(async () => {
  sensors.value = await getPushSensors();
});
</script>
