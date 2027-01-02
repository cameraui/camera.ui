<template>
  <div class="flex flex-col gap-3">
    <Textarea
      v-model="text"
      :placeholder="t('automations.draft.placeholder')"
      rows="4"
      auto-resize
      fluid
      :maxlength="2000"
      :disabled="isPending"
      @keydown.enter.meta.prevent="confirm"
      @keydown.enter.ctrl.prevent="confirm"
    />
    <Message v-if="error" severity="error" size="small">{{ error }}</Message>
    <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('automations.draft.hint') }}</Message>
  </div>
</template>

<script setup lang="ts">
import { AutomationsQuery } from '@/api/routes/automations.js';
import { assistantLimitText } from '@/utils/assistantLimit.js';

import type { CuiAutomationDraftDialogProps } from './types.js';

const props = defineProps<CuiAutomationDraftDialogProps>();

const { t, locale } = useI18n();
const dialogRefProps = inject<DialogRefProps>('dialogRefProps')!;
const confirm = inject<() => Promise<void>>('dialogConfirm')!;
const { mutateAsync: draftAutomation, isPending } = new AutomationsQuery().draftAutomationQuery();

const text = ref('');
const error = ref('');

async function onConfirm() {
  if (!text.value.trim() || isPending.value) return null;
  error.value = '';
  try {
    const draft = await draftAutomation({ text: text.value.trim(), language: locale.value });
    props.onDraft(draft);
    return draft;
  } catch (err: any) {
    error.value = assistantLimitText(err) ?? err?.response?.data?.message ?? t('automations.draft.failed');
    return null;
  }
}

watch(
  text,
  (value) => {
    dialogRefProps.disabled.value = !value.trim();
  },
  { immediate: true },
);

defineExpose({
  isLoading: isPending,
  onConfirm,
});
</script>
