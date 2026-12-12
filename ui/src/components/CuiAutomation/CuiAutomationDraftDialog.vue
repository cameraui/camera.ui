<template>
  <div class="flex flex-col gap-3">
    <Textarea
      v-model="text"
      :placeholder="t('views.automation.draft_placeholder')"
      rows="4"
      auto-resize
      fluid
      :maxlength="2000"
      :disabled="isPending"
      @keydown.enter.meta.prevent="submit"
      @keydown.enter.ctrl.prevent="submit"
    />
    <Message v-if="error" severity="error" size="small">{{ error }}</Message>
    <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('views.automation.draft_hint') }}</Message>
    <div class="flex">
      <Button class="cui-button-medium ml-auto" :label="t('views.automation.draft_create')" :loading="isPending" :disabled="!text.trim() || isPending" @click="submit" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { AutomationsQuery } from '@/api/routes/automations.js';

import type { DynamicDialogInstance } from 'openvue/dynamicdialogoptions';
import type { CuiAutomationDraftDialogProps } from './types.js';

const props = defineProps<CuiAutomationDraftDialogProps>();

const { t, locale } = useI18n();
const dialogRef = inject<Ref<DynamicDialogInstance>>('dialogRef')!;
const { mutateAsync: draftAutomation, isPending } = new AutomationsQuery().draftAutomationQuery();

const text = ref('');
const error = ref('');

async function submit() {
  if (!text.value.trim() || isPending.value) return;
  error.value = '';
  try {
    props.onDraft(await draftAutomation({ text: text.value.trim(), language: locale.value }));
    dialogRef.value.close();
  } catch (err: any) {
    error.value = err?.response?.data?.message ?? t('views.automation.draft_failed');
  }
}
</script>
