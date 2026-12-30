<template>
  <div class="flex flex-col gap-6">
    <Message v-if="checked && state.status !== 'connected'" severity="warn" size="small">
      {{ $t('nvr.settings.sign_in_hint') }}
    </Message>

    <div>
      <span class="card-title">{{ $t('nvr.license.title') }}</span>
      <Card class="cui-card">
        <template #content>
          <div class="flex items-center justify-between gap-4">
            <div class="min-w-0">
              <p class="text-sm">{{ statusText }}</p>
              <p class="text-xs text-muted-color mt-1">{{ $t('nvr.license.description') }}</p>
            </div>
            <CuiPluginOAuthButton v-if="can('plugins:write')" :plugin-name="NVR_PLUGIN_NAME" class="flex-shrink-0" data-cui-usable />
          </div>
          <div v-if="planLinkVisible" class="flex justify-end mt-4">
            <Button severity="secondary" class="cui-button-medium" :label="$t('nvr.license.manage_plan')" data-cui-usable @click="$router.absUrl(PLAN_URL)">
              <template #icon>
                <i-mdi:open-in-new class="w-4 h-4" />
              </template>
            </Button>
          </div>
        </template>
      </Card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useOAuth } from '@camera.ui/browser';

import { BILLING_SERVICE_URL, NVR_PLUGIN_NAME } from '@/common/constants.js';
import CuiPluginOAuthButton from '@/components/CuiPluginCard/CuiPluginOAuthButton.vue';

const PLAN_URL = `${BILLING_SERVICE_URL}/?from=app`;

const { t } = useI18n();
const { state, refresh } = useOAuth(NVR_PLUGIN_NAME);

const checked = ref(false);

const statusText = computed(() => {
  switch (state.value.status) {
    case 'connected':
      return t('plugins.sign_in.connected_as', { email: state.value.userEmail || '—' });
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
const planLinkVisible = computed(() => !__CAPACITOR__ && state.value.status === 'connected');

onMounted(async () => {
  try {
    await refresh();
  } finally {
    checked.value = true;
  }
});
</script>
