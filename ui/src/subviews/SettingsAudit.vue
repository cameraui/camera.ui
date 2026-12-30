<template>
  <div class="w-full h-full">
    <div v-if="!settings" class="w-full h-full flex items-center justify-center">
      <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
    </div>

    <div v-else class="flex flex-col w-full gap-6">
      <div>
        <span class="card-title">{{ $t('common.section.general') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('audit.page.description') }}</span>
              <div class="flex flex-col field-gap">
                <label for="retentionDays" class="cui-label">{{ $t('audit.retention.days') }}</label>
                <InputNumber v-model="retentionDays" input-id="retentionDays" :min="settings.min" :max="settings.max" :use-grouping="false" fluid />
                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('audit.retention.hint') }}</Message>
              </div>
              <div class="flex flex-wrap justify-between gap-2" data-cui-usable>
                <Button severity="secondary" class="cui-button-medium" :label="$t('audit.page.open')" @click="$router.push('/audit')" />
                <Button
                  v-if="can('system:write')"
                  class="cui-button-medium"
                  :label="$t('common.action.save')"
                  :disabled="!retentionDays || retentionDays === settings.retentionDays"
                  :loading="isPending"
                  @click="saveRetention({ retentionDays: retentionDays! })"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { AuditQuery } from '@/api/routes/audit.js';

const auditQuery = new AuditQuery();

const retentionDays = ref<number>();

const { data: settings } = auditQuery.getAuditSettingsQuery();
const { mutate: saveRetention, isPending } = auditQuery.patchAuditSettingsQuery();

watch(settings, (value) => (retentionDays.value = value?.retentionDays), { immediate: true });
</script>
