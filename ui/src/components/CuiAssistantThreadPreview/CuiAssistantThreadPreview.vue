<template>
  <div class="cui-assistant-thread-preview">
    <ProgressSpinner v-if="answer === undefined" class="w-[24px] h-[24px] m-auto" stroke-width="5" />
    <CuiMarkdownContent v-else-if="answer" :content="answer" without-images class="cui-assistant-markdown" />
  </div>
</template>

<script setup lang="ts">
import { getAssistantThread } from '@/api/routes/assistant.js';
import { messageText } from '@/components/CuiAssistantMessage/types.js';

import type { CuiAssistantThreadPreviewProps } from './types.js';
import type { UIMessage } from '@tanstack/ai';

const props = defineProps<CuiAssistantThreadPreviewProps>();

const answer = ref<string>();

onMounted(async () => {
  const thread = await getAssistantThread(props.threadId).catch(() => undefined);
  const messages = (thread?.messages ?? []) as UIMessage[];
  const last = messages.findLast((message) => message.role === 'assistant' && messageText(message));
  answer.value = last ? messageText(last) : '';
});
</script>

<style scoped>
.cui-assistant-thread-preview {
  display: flex;
  overflow: hidden;
  padding: 0.875rem 1rem;
  font-size: 0.8125rem;
  background: var(--p-card-background);
  mask-image: linear-gradient(to bottom, #000 75%, transparent);
}
</style>
