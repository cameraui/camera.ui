<template>
  <div class="flex flex-col gap-4">
    <div class="cui-banner cui-banner-info">
      <i-mdi:information-outline class="w-5 h-5 shrink-0" />
      <span>{{ t('automation_triggers.webhook.description') }}</span>
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automation_triggers.webhook.url') }}</label>
      <InputGroup>
        <InputText :model-value="webhookUrl" readonly class="font-mono text-xs" />
        <CuiCopyAddon :value="webhookUrl" />
      </InputGroup>
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('automation_triggers.webhook.url_hint') }}</Message>
    </div>

    <div v-if="data.webhookSecret" class="flex flex-col field-gap">
      <label class="cui-label">{{ t('automation_triggers.webhook.secret') }}</label>
      <InputGroup>
        <InputText :model-value="data.webhookSecret" readonly class="font-mono text-xs" />
        <CuiCopyAddon :value="data.webhookSecret" />
      </InputGroup>
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('automation_triggers.webhook.secret_hint') }}</Message>
    </div>
    <div v-else class="cui-banner cui-banner-warn">
      <i-mdi:information-outline class="w-5 h-5 shrink-0" />
      <span>{{ t('automation_triggers.webhook.secret_missing') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ConfigTriggerWebhookProps } from '../types.js';

const props = defineProps<ConfigTriggerWebhookProps>();

const { t } = useI18n();

const webhookUrl = computed(() => {
  const origin = window.location.origin;
  return `${origin}/api/automations/webhook/${props.data.webhookId}`;
});
</script>
