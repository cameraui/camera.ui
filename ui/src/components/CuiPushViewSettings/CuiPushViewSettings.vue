<template>
  <div>
    <span class="card-title">{{ $t('notification_settings.push_view.title') }}</span>
    <Card class="cui-card">
      <template #content>
        <div class="flex flex-col gap-6">
          <span class="text-sm">{{ $t('notification_settings.push_view.description') }}</span>

          <div class="flex flex-col gap-2">
            <CuiToggleRow :label="$t('notification_settings.push.mute_buttons')" :hint="$t('notification_settings.push.mute_buttons_hint')">
              <ToggleSwitch v-model="draft.muteActions" />
            </CuiToggleRow>
          </div>

          <div v-if="draft.sensors" class="flex flex-col field-gap">
            <label for="push-view-sensors" class="cui-label">{{ $t('notification_settings.push_view.sensors') }}</label>
            <Select v-model="draft.sensors" input-id="push-view-sensors" :options="modes" option-label="label" option-value="value" />
            <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('notification_settings.push_view.sensors_hint') }}</Message>
          </div>

          <div class="flex">
            <Button type="button" :loading="saving" :disabled="!dirty || saving" class="cui-button-medium ml-auto" :label="$t('common.action.save')" @click="save" />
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

const props = defineProps<CuiPushViewSettingsProps>();

const { t } = useI18n();
const toast = useCuiToast();

const { mutateAsync: updateDevice } = notificationsQuery.updateDeviceQuery();

const savedSensors = ref<PushSensorMode>();
const draft = reactive<{ muteActions: boolean; sensors?: PushSensorMode }>({ muteActions: props.muteActions });
const saving = ref(false);

const modes = computed(() => PUSH_SENSOR_MODES.map((value) => ({ label: t(`notification_settings.push_sensors.${value}`), value })));
const dirty = computed(() => draft.muteActions !== props.muteActions || draft.sensors !== savedSensors.value);

async function save() {
  saving.value = true;
  try {
    if (draft.muteActions !== props.muteActions) await updateDevice({ deviceId: props.deviceId, patch: { muteActions: draft.muteActions } });
    if (draft.sensors && draft.sensors !== savedSensors.value) await saveSensors(draft.sensors);
    toast.add({ severity: 'success', detail: t('common.message.settings_saved'), life: 3000 });
  } catch {
    // the failed step shows the error
  } finally {
    saving.value = false;
  }
}

async function saveSensors(next: PushSensorMode) {
  try {
    await setPushSensors(next);
    savedSensors.value = next;
  } catch (err: any) {
    toast.add({ severity: 'error', detail: err, life: 3000 });
    throw err;
  }
}

watch(
  () => props.muteActions,
  (value) => (draft.muteActions = value),
);

onMounted(async () => {
  savedSensors.value = await getPushSensors();
  draft.sensors = savedSensors.value;
});
</script>
