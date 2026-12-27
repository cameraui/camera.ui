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

      <Message v-if="oauthChecked && oauthState.status !== 'connected'" severity="warn" size="small">
        {{ $t('nvr.settings.sign_in_hint') }}
      </Message>

      <div>
        <span class="card-title">{{ $t('nvr.license.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex items-center justify-between gap-4">
              <div class="min-w-0">
                <p class="text-sm">{{ licenseStatus }}</p>
                <p class="text-xs text-muted-color mt-1">{{ $t('nvr.license.description') }}</p>
              </div>
              <CuiPluginOAuthButton :plugin-name="NVR_PLUGIN_NAME" class="flex-shrink-0" />
            </div>
            <div v-if="planLinkVisible" class="flex justify-end mt-4">
              <Button severity="secondary" class="cui-button-medium" :label="$t('nvr.license.manage_plan')" @click="$router.absUrl(PLAN_URL)">
                <template #icon>
                  <i-mdi:open-in-new class="w-4 h-4" />
                </template>
              </Button>
            </div>
          </template>
        </Card>
      </div>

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
import { useOAuth, usePluginStorage } from '@camera.ui/browser';
import { useStorageStats } from '@camera.ui/nvr';

import { BILLING_SERVICE_URL, NVR_PLUGIN_NAME } from '@/common/constants.js';
import CuiPluginOAuthButton from '@/components/CuiPluginCard/CuiPluginOAuthButton.vue';
import CuiSchema from '@/components/CuiSchema/CuiSchema.vue';

const PLAN_URL = `${BILLING_SERVICE_URL}/?from=app`;

const { t } = useI18n();
const toast = useCuiToast();
const { showSubmitResponse } = useSubmitResponse();
const { stats, isLoading, refresh: refreshStats } = useStorageStats();
const { state: oauthState, refresh: refreshOAuth } = useOAuth(NVR_PLUGIN_NAME);
const { isConnected: pluginConnected, isLoading: storageLoading, config: pluginConfig, getConfig, setConfig, setValue, submitValue } = usePluginStorage(NVR_PLUGIN_NAME);

const oauthChecked = ref(false);

const groupDescriptions = computed<Record<string, string>>(() => ({
  License: t('nvr.settings.license_hint'),
  Storage: t('nvr.settings.storage_hint'),
  'Face Recognition': t('nvr.settings.faces_hint'),
  GenAI: t('nvr.settings.genai_hint'),
  Moments: t('nvr.settings.moments_hint'),
  Episodes: t('nvr.settings.episodes_hint'),
}));

const licenseStatus = computed(() => {
  switch (oauthState.value.status) {
    case 'connected':
      return t('plugins.sign_in.connected_as', { email: oauthState.value.userEmail || '—' });
    case 'awaiting_user':
    case 'polling':
      return t('plugins.sign_in.in_progress');
    case 'error':
      return t('plugins.sign_in.failed');
    default:
      return t('nvr.license.disconnected');
  }
});

// store rules: the apps must not lead to the purchase
const planLinkVisible = computed(() => !__CAPACITOR__ && oauthState.value.status === 'connected');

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

onMounted(async () => {
  try {
    await refreshOAuth();
  } finally {
    oauthChecked.value = true;
  }
});
</script>

<style scoped></style>
