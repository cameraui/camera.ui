<template>
  <div v-if="message.role === 'user'" class="group flex flex-col items-end">
    <div v-if="editing" class="w-full max-w-[min(82%,54ch)]">
      <Textarea
        ref="editRef"
        v-model="draft"
        auto-resize
        rows="2"
        class="w-full text-[15px] leading-relaxed"
        @keydown.enter.exact.prevent="saveEdit"
        @keydown.esc.prevent="editing = false"
      />
      <div class="mt-1.5 flex justify-end gap-1">
        <Button type="button" size="small" severity="secondary" text :label="$t('common.action.cancel')" @click="editing = false" />
        <Button type="button" size="small" :label="$t('assistant.answer.send')" :disabled="!draft.trim()" @click="saveEdit" />
      </div>
    </div>
    <div
      v-else
      class="cui-assistant-bubble max-w-[min(82%,54ch)] rounded-2xl rounded-br-[4px] px-3.5 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap break-words text-color"
    >
      {{ userText }}
      <div v-if="userImages.length" class="mt-2 flex flex-wrap gap-2">
        <img v-for="src in userImages" :key="src" :src="src" class="h-24 rounded-lg" alt="" />
      </div>
      <div v-if="userMedia.length" class="mt-2 flex flex-wrap gap-2">
        <span v-for="(item, index) in userMedia" :key="index" class="cui-assistant-media inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted">
          <i-mdi:music-note v-if="item.kind === 'audio'" class="w-3.5 h-3.5" />
          <i-mdi:video-outline v-else class="w-3.5 h-3.5" />
          {{ item.kind === 'audio' ? $t('assistant.composer.attachment_audio') : $t('assistant.composer.attachment_video') }}
        </span>
      </div>
    </div>
    <div v-if="!editing && !busy" class="message-actions mt-1 flex gap-0.5">
      <Button v-tooltip.top="{ value: $t('common.action.edit') }" type="button" severity="secondary" text rounded class="cui-icon-md text-muted" @click="startEdit">
        <template #icon>
          <i-mdi:pencil-outline class="w-3.5 h-3.5" />
        </template>
      </Button>
      <Button
        v-tooltip.top="{ value: $t('assistant.answer.branch') }"
        type="button"
        severity="secondary"
        text
        rounded
        class="cui-icon-md text-muted"
        @click="emit('branch')"
      >
        <template #icon>
          <i-mdi:source-branch class="w-3.5 h-3.5" />
        </template>
      </Button>
      <Button
        v-tooltip.top="{ value: $t('assistant.answer.delete_exchange') }"
        type="button"
        severity="secondary"
        text
        rounded
        class="cui-icon-md text-muted"
        @click="emit('delete')"
      >
        <template #icon>
          <i-mdi:delete-outline class="w-3.5 h-3.5" />
        </template>
      </Button>
    </div>
  </div>

  <div v-else class="cui-assistant-answer group flex flex-col">
    <div v-if="!continuation" class="mb-1.5 flex items-center gap-2 text-[12.5px] text-muted">
      <span class="cui-assistant-dot h-1.5 w-1.5 shrink-0 rounded-full" :class="{ 'cui-assistant-dot-live': working }" />
      <span>{{ $t('common.noun.assistant') }}</span>
    </div>

    <div class="flex min-w-0 flex-col gap-2.5">
      <template v-for="(entry, index) in rows" :key="index">
        <div v-if="entry.kind === 'text'" class="text-[15px] leading-relaxed text-color break-words">
          <CuiMarkdownContent :content="entry.text" without-images class="cui-assistant-markdown" />
          <span v-if="working && index === rows.length - 1" class="cui-assistant-caret" />
        </div>
        <CuiAssistantToolCall
          v-else-if="entry.kind === 'tool'"
          :part="entry.part"
          :result="entry.result"
          :extra-images="toolImages?.[entry.part.id]"
          :references="toolReferences?.[entry.part.id]"
          :cards="toolCards?.[entry.part.id]"
          :settings="toolSettings?.[entry.part.id]"
          :notices="toolNotices?.[entry.part.id]"
          :model-id="modelId"
          :inline-attachments="!results"
          :busy="busy"
        />
        <details v-else-if="entry.kind === 'steps'" class="cui-assistant-steps rounded-xl text-sm" :open="streaming">
          <summary class="flex cursor-pointer select-none items-center gap-2 px-3 py-2">
            <ProgressSpinner v-if="stepsRunning(entry)" class="w-4 h-4 m-0 shrink-0" stroke-width="6" />
            <i-mdi:check-circle-outline v-else class="w-4 h-4 shrink-0 text-success" />
            <span class="shrink-0 font-medium text-color">{{ $t('assistant.answer.step_count', { count: entry.items.length }) }}</span>
            <span class="truncate text-muted">{{ entry.items.map((item) => toolDisplayName(item.part.name)).join(', ') }}</span>
          </summary>
          <div class="flex flex-col gap-2 px-2 pb-2">
            <CuiAssistantToolCall
              v-for="item in entry.items"
              :key="item.part.id"
              :part="item.part"
              :result="item.result"
              :extra-images="toolImages?.[item.part.id]"
              :references="toolReferences?.[item.part.id]"
              :cards="toolCards?.[item.part.id]"
              :settings="toolSettings?.[item.part.id]"
              :notices="toolNotices?.[item.part.id]"
              :model-id="modelId"
              :inline-attachments="!results"
              :busy="busy"
            />
          </div>
        </details>
        <details v-else-if="entry.kind === 'thinking'" class="text-xs text-muted">
          <summary class="cursor-pointer select-none">{{ $t('assistant.answer.thinking') }}</summary>
          <pre class="mt-1 whitespace-pre-wrap break-words">{{ entry.text }}</pre>
        </details>
      </template>

      <span v-if="working && rows.at(-1)?.kind !== 'text'" class="flex items-center gap-2 text-[13.5px] text-muted">
        <span class="cui-assistant-pulse flex items-center gap-1" aria-hidden="true">
          <span v-for="dot in 3" :key="dot" class="h-1.5 w-1.5 rounded-full" />
        </span>
        {{ workingLabel }}
      </span>

      <template v-if="results">
        <div v-if="results.images.length" class="flex flex-wrap gap-2">
          <button
            v-for="image in results.images"
            :key="image.src"
            type="button"
            class="cui-press-dim cui-assistant-thumb cursor-pointer overflow-hidden rounded-lg"
            @click="openImage(image)"
          >
            <img :src="image.src" :alt="image.alt" class="h-32 w-auto object-cover" loading="lazy" />
          </button>
        </div>
        <CuiAssistantCard v-for="(card, index) in results.cards" :key="index" :card="card" :references="results.all" />
        <CuiAssistantSetting v-for="setting in results.settings" :key="setting" :setting="setting" :model-id="modelId" />
        <CuiAssistantNotice
          v-for="notice in results.notices"
          :key="`${notice.capability}:${notice.model}`"
          :title="$t(`assistant.notice.${notice.capability}`, { model: notice.model })"
          :text="$t(`assistant.notice.${notice.capability}_hint`)"
        />
        <CuiAssistantReferences v-if="results.references.length" :references="results.references" />
        <CuiAssistantSources v-if="results.sources.length" :sources="results.sources" />
      </template>
    </div>

    <div v-if="stopped && !streaming" class="mt-2 flex items-center gap-2 text-[12.5px] text-muted">
      <span>{{ $t(stopped === 'length' ? 'assistant.answer.cut' : 'assistant.answer.stopped') }}</span>
      <Button type="button" size="small" severity="secondary" text :label="$t('common.action.continue')" :disabled="busy" @click="emit('continue')">
        <template #icon>
          <i-mdi:play-outline class="w-3.5 h-3.5" />
        </template>
      </Button>
    </div>

    <div v-if="!streaming && (answerText || stopped)" class="answer-footer mt-2 flex items-center gap-2">
      <span v-if="usageLine" v-tooltip.top="{ value: usageDetails }" class="cui-assistant-usage text-[11px] tabular-nums text-muted">{{ usageLine }}</span>
      <div class="message-actions flex gap-0.5">
        <CuiActionButton
          v-if="answerText"
          v-tooltip.top="{ value: $t('common.action.copy') }"
          :action-text="$t('common.message.copied')"
          :icon="CopyIcon"
          icon-class="w-3.5 h-3.5"
          :button-props="{ severity: 'secondary', text: true, rounded: true, class: 'cui-icon-md text-muted' }"
          @action="copyAnswer"
        />
        <Button
          v-tooltip.top="{ value: $t('assistant.answer.regenerate') }"
          type="button"
          severity="secondary"
          text
          rounded
          class="cui-icon-md text-muted"
          :disabled="busy"
          @click="emit('regenerate')"
        >
          <template #icon>
            <i-mdi:refresh class="w-3.5 h-3.5" />
          </template>
        </Button>
        <Button
          v-tooltip.top="{ value: $t('assistant.answer.branch') }"
          type="button"
          severity="secondary"
          text
          rounded
          class="cui-icon-md text-muted"
          :disabled="busy"
          @click="emit('branch')"
        >
          <template #icon>
            <i-mdi:source-branch class="w-3.5 h-3.5" />
          </template>
        </Button>
        <Button
          v-tooltip.top="{ value: $t('assistant.answer.delete_exchange') }"
          type="button"
          severity="secondary"
          text
          rounded
          class="cui-icon-md text-muted"
          :disabled="busy"
          @click="emit('delete')"
        >
          <template #icon>
            <i-mdi:delete-outline class="w-3.5 h-3.5" />
          </template>
        </Button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { isProviderExecutedToolCall } from '@tanstack/ai';
import CopyIcon from '~icons/mdi/content-copy';

import { formatCompactNumber, formatNumber, formatUnit } from '@/common/format.js';
import { hapticImpact } from '@/common/haptics.js';
import { copyToClipboard } from '@/common/utils.js';
import { searchSources } from '@/components/CuiAssistantSources/types.js';
import { resultContentParts, resultImages, toolDisplayName } from '@/components/CuiAssistantToolCall/types.js';
import { ATTACHMENT_PREFIX, messageText } from './types.js';

import type { AssistantReference } from '@/components/CuiAssistantReferences/types.js';
import type { AssistantSource } from '@/components/CuiAssistantSources/types.js';
import type { ToolResultImage } from '@/components/CuiAssistantToolCall/types.js';
import type { AssistantSettingKey, DBAssistantAttachmentNotice, DBAssistantCard } from '@shared/types';
import type { ToolCallPart, ToolResultPart } from '@tanstack/ai';
import type { CuiAssistantMessageEmits, CuiAssistantMessageProps } from './types.js';

type ToolEntry = { kind: 'tool'; part: ToolCallPart; result?: ToolResultPart };
type Entry = { kind: 'text'; text: string } | ToolEntry | { kind: 'thinking'; text: string };
type Row = Entry | { kind: 'steps'; items: ToolEntry[] };

const props = defineProps<CuiAssistantMessageProps>();
const emit = defineEmits<CuiAssistantMessageEmits>();

const { t } = useI18n();
const { openImageDialog } = useCuiDialog();

const RUNNING_STATES = ['awaiting-input', 'input-streaming', 'input-complete', 'approval-responded'];
const MAX_RESULT_REFERENCES = 6;
const MAX_RESULT_SOURCES = 6;

const editRef = useTemplateRef<{ $el: HTMLTextAreaElement }>('editRef');
const editing = ref(false);
const draft = ref('');

const userText = computed(() => messageText(props.message));

const userImages = computed(() =>
  props.message.parts
    .filter((part) => part.type === 'image')
    .map((part) => {
      if (part.type !== 'image') return '';
      if (part.source.type === 'url') {
        return part.source.value.startsWith(ATTACHMENT_PREFIX)
          ? (props.toolImages?.[part.source.value.slice(ATTACHMENT_PREFIX.length)]?.[0]?.src ?? '')
          : part.source.value;
      }
      return `data:${part.source.mimeType ?? 'image/jpeg'};base64,${part.source.value}`;
    })
    .filter(Boolean),
);

const userMedia = computed(() => props.message.parts.filter((part) => part.type === 'audio' || part.type === 'video').map((part) => ({ kind: part.type })));

const entries = computed<Entry[]>(() => {
  const results = new Map<string, ToolResultPart>();
  for (const part of props.message.parts) {
    if (part.type === 'tool-result') results.set(part.toolCallId, part);
  }

  const out: Entry[] = [];
  for (const part of props.message.parts) {
    if (part.type === 'text') {
      const last = out[out.length - 1];
      if (last?.kind === 'text') last.text += part.content;
      else if (part.content.trim()) out.push({ kind: 'text', text: part.content });
    } else if (part.type === 'tool-call') {
      out.push({ kind: 'tool', part, result: results.get(part.id) });
    } else if (part.type === 'thinking' && part.content.trim()) {
      out.push({ kind: 'thinking', text: part.content });
    }
  }
  return [...out.filter((entry) => entry.kind !== 'text'), ...out.filter((entry) => entry.kind === 'text')];
});

const rows = computed<Row[]>(() => {
  const out: Row[] = [];
  for (const entry of entries.value) {
    const last = out[out.length - 1];
    if (entry.kind === 'tool' && last?.kind === 'tool') out[out.length - 1] = { kind: 'steps', items: [last, entry] };
    else if (entry.kind === 'tool' && last?.kind === 'steps') last.items.push(entry);
    else out.push(entry);
  }
  return out;
});

const answerText = computed(() =>
  entries.value
    .filter((entry) => entry.kind === 'text')
    .map((entry) => (entry.kind === 'text' ? entry.text : ''))
    .join('\n\n')
    .trim(),
);

const results = computed(() => {
  if (props.streaming || !answerText.value) return null;
  const images: ToolResultImage[] = [];
  const cards: DBAssistantCard[] = [];
  const references: AssistantReference[] = [];
  const settings: AssistantSettingKey[] = [];
  const notices: DBAssistantAttachmentNotice[] = [];
  const sources: AssistantSource[] = [];
  const seen = new Set<string>();
  for (const entry of entries.value) {
    if (entry.kind !== 'tool') continue;
    const own = [...(props.toolImages?.[entry.part.id] ?? []), ...resultImages(resultContentParts(entry.result), toolDisplayName(entry.part.name))];
    for (const image of own) if (!seen.has(image.src) && seen.add(image.src)) images.push(image);
    cards.push(...(props.toolCards?.[entry.part.id] ?? []));
    for (const setting of props.toolSettings?.[entry.part.id] ?? []) if (!settings.includes(setting)) settings.push(setting);
    for (const notice of props.toolNotices?.[entry.part.id] ?? []) {
      if (!notices.some((known) => known.capability === notice.capability && known.model === notice.model)) notices.push(notice);
    }
    for (const reference of props.toolReferences?.[entry.part.id] ?? []) {
      const key = `${reference.kind}:${reference.id}`;
      if (!seen.has(key) && seen.add(key)) references.push(reference);
    }
    for (const source of searchSources(entry.part)) if (!seen.has(source.url) && seen.add(source.url)) sources.push(source);
  }
  const linked = new Set(cards.flatMap((card) => card.items.flatMap((item) => [item.episodeId, item.eventId].filter(Boolean))));
  const downloads = references.filter((reference) => reference.kind === 'download');
  const rest = [...downloads, ...references.filter((reference) => reference.kind !== 'download' && !linked.has(reference.id)).slice(0, MAX_RESULT_REFERENCES)];
  return images.length || cards.length || rest.length || settings.length || notices.length || sources.length
    ? { images, cards, settings, notices, references: rest, all: references, sources: sources.slice(0, MAX_RESULT_SOURCES) }
    : null;
});

const workingLabel = computed(() => {
  const last = rows.value.at(-1);
  return last?.kind === 'tool' || last?.kind === 'steps' ? t('assistant.answer.working') : t('assistant.answer.thinking');
});

const usageLine = computed(() => {
  const usage = props.usage;
  if (!usage) return '';
  const seconds = usage.durationMs / 1000;
  const parts = [
    t('assistant.usage.tokens', { input: formatCompactNumber(usage.promptTokens), output: formatCompactNumber(usage.completionTokens) }),
    formatUnit(seconds, 'second', 'narrow'),
  ];
  if (usage.completionTokens && seconds > 0) parts.push(t('assistant.usage.speed', { rate: formatNumber(Math.round(usage.completionTokens / seconds)) }));
  if (usage.costUsd !== null) parts.push(t('assistant.usage.cost', { cost: formatCost(usage.costUsd) }));
  return parts.join(' · ');
});

const usageDetails = computed(() => {
  const usage = props.usage;
  if (!usage) return '';
  const details = t('assistant.usage.details', {
    model: usage.model,
    turns: usage.iterations,
    tools: usage.toolCalls,
    cached: formatCompactNumber(usage.cachedTokens),
    reasoning: formatCompactNumber(usage.reasoningTokens),
  });
  return usage.webSearches ? `${details}\n${t('assistant.usage.search_count', { count: usage.webSearches })}` : details;
});

function formatCost(usd: number): string {
  const digits = usd < 0.01 ? 4 : 3;
  return formatNumber(usd, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function stepsRunning(entry: { items: ToolEntry[] }): boolean {
  return Boolean(props.busy) && entry.items.some((item) => !item.result && !isProviderExecutedToolCall(item.part) && RUNNING_STATES.includes(item.part.state));
}

async function startEdit(): Promise<void> {
  draft.value = userText.value;
  editing.value = true;
  await nextTick();
  editRef.value?.$el.focus();
}

function saveEdit(): void {
  const text = draft.value.trim();
  if (!text) return;
  editing.value = false;
  if (text === userText.value) return;
  emit('edit', text);
  hapticImpact();
}

function openImage(image: ToolResultImage): void {
  openImageDialog({ data: { title: image.alt, src: image.src } });
}

async function copyAnswer(): Promise<void> {
  await copyToClipboard(answerText.value);
  hapticImpact();
}
</script>

<style scoped>
.message-actions {
  transition: opacity 0.2s;
}

@media (hover: none), (pointer: coarse) {
  .answer-footer {
    flex-direction: column-reverse;
    align-items: flex-start;
    gap: 0.25rem;
  }
}

@media (hover: hover) and (pointer: fine) {
  .message-actions {
    opacity: 0;
  }

  .group:hover .message-actions,
  .message-actions:focus-within {
    opacity: 1;
  }
}

.cui-assistant-steps {
  background: var(--card-background);
  border: 1px solid var(--border-color);
}

.cui-assistant-steps > summary::-webkit-details-marker {
  display: none;
}

.cui-assistant-steps > summary {
  list-style: none;
}

.cui-assistant-usage {
  opacity: 0.75;
}

.cui-assistant-thumb {
  border: 1px solid var(--border-color);
}

.cui-assistant-bubble {
  background: var(--card-background);
  border: 1px solid var(--border-color);
  box-shadow: var(--shadow-sm);
}

.cui-assistant-dot {
  background: var(--p-primary-color);
}

.cui-assistant-dot-live {
  animation: cui-assistant-live 1.4s ease-in-out infinite;
}

.cui-assistant-pulse > span {
  background: var(--p-primary-color);
  animation: cui-assistant-bounce 1.2s ease-in-out infinite;
}

.cui-assistant-pulse > span:nth-child(2) {
  animation-delay: 0.15s;
}

.cui-assistant-pulse > span:nth-child(3) {
  animation-delay: 0.3s;
}

.cui-assistant-caret {
  display: inline-block;
  width: 2px;
  height: 1em;
  margin-left: 2px;
  vertical-align: -0.14em;
  background: var(--p-primary-color);
  animation: cui-assistant-blink 1.05s steps(1) infinite;
}

@keyframes cui-assistant-blink {
  50% {
    opacity: 0;
  }
}

@keyframes cui-assistant-live {
  50% {
    transform: scale(1.6);
    opacity: 0.45;
  }
}

@keyframes cui-assistant-bounce {
  0%,
  80%,
  100% {
    transform: translateY(0);
    opacity: 0.35;
  }
  40% {
    transform: translateY(-3px);
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cui-assistant-caret,
  .cui-assistant-dot-live,
  .cui-assistant-pulse > span {
    animation: none;
  }
}
</style>
