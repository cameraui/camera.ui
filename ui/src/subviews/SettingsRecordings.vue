<template>
  <div>
    <div class="flex flex-col w-full gap-6">
      <div v-if="stats && stats.paused === true" class="cui-banner cui-banner-error">
        <i-mdi:alert-circle-outline class="shrink-0 w-5 h-5" />
        <span>{{ stats.unreachable ? $t('nvr.storage.unreachable') : $t('nvr.storage.disk_critical') }}</span>
      </div>
      <div v-else-if="stats && stats.diskFreePercent > 0 && stats.diskFreePercent < 8" class="cui-banner cui-banner-warn">
        <i-mdi:alert-outline class="shrink-0 w-5 h-5" />
        <span>{{ $t('nvr.storage.disk_warning') }}</span>
      </div>

      <div v-if="stats && stats.smallVolume" class="cui-banner cui-banner-warn">
        <i-mdi:alert-outline class="shrink-0 w-5 h-5" />
        <span>{{ $t('nvr.storage.small_disk_hint') }}</span>
      </div>

      <CuiRecordingAccount v-if="can('plugins:write')" />

      <CuiSchema
        v-if="pluginConfig"
        :schema-form="{ schema: pluginConfig.schema, config: pluginConfig.config }"
        :loading="storageLoading"
        groups-as-cards
        :group-descriptions="groupDescriptions"
        @on-action="onAction"
        @on-submit="onSubmit"
        @on-form-submit="onFormSubmit"
      >
        <template #after-group="{ group }">
          <CuiRecordingSlots v-if="group === 'License'" />
        </template>
      </CuiSchema>
      <div v-else>
        <span class="card-title">{{ $t('common.section.settings') }}</span>
        <Card class="cui-card">
          <template #content>
            <div v-if="isLoading || storageLoading" class="flex items-center justify-center py-8">
              <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
            </div>
            <div v-else class="text-sm text-muted text-center py-8">
              {{ $t('nvr.storage.not_available') }}
            </div>
          </template>
        </Card>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useStorageStats } from '@camera.ui/nvr';

import { NVR_PLUGIN_NAME } from '@/common/constants.js';
import CuiSchema from '@/components/CuiSchema/CuiSchema.vue';

const { t } = useI18n();
const toast = useCuiToast();
const { showSubmitResponse } = useSubmitResponse();
const { stats, isLoading, refresh: refreshStats } = useStorageStats();
const { isConnected: pluginConnected, isLoading: storageLoading, config: pluginConfig, getConfig, setConfig, setValue, submitValue } = usePluginSettings(NVR_PLUGIN_NAME);

const groupDescriptions = computed<Record<string, string>>(() => ({
  License: t('nvr.settings.license_hint'),
  Storage: t('nvr.settings.storage_hint'),
  'Face Recognition': t('nvr.settings.faces_hint'),
  GenAI: t('nvr.settings.genai_hint'),
  Moments: t('nvr.settings.moments_hint'),
  Episodes: t('nvr.settings.episodes_hint'),
}));

async function onAction(state: { key: string }): Promise<void> {
  try {
    await setValue(state.key, undefined);
    toast.add({ severity: 'success', detail: t('common.message.settings_saved'), life: 3000 });
    refreshStats();
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

async function onSubmit(state: { key: string; payload: any }): Promise<void> {
  try {
    const response = await submitValue(state.key, state.payload);
    showSubmitResponse(response);
    if (!response?.toast) {
      toast.add({ severity: 'success', detail: t('common.message.settings_saved'), life: 3000 });
    }
    refreshStats();
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

async function onFormSubmit(config: Record<string, unknown>): Promise<void> {
  try {
    await setConfig(config);
    toast.add({ severity: 'success', detail: t('common.message.settings_saved'), life: 3000 });
    refreshStats();
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  }
}

watch(
  pluginConnected,
  async (connected) => {
    if (connected) {
      await getConfig();
    }
  },
  { immediate: true },
);
</script>

<style scoped></style>
