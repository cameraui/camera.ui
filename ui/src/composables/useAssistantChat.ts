import { ASK_USER_INTERRUPT, ASSISTANT_CLIENT_TOOLS, ASSISTANT_PAGES } from '@shared/types';
import { EventType, toolDefinition } from '@tanstack/ai';
import { fetchServerSentEvents, useChat } from '@tanstack/ai-vue';

import { hydrateAssistantThread } from '@/api/routes/assistant.js';
import { BROWSER_HEADER } from '@/common/browserId.js';
import { CONTINUE_MARK } from '@/components/CuiAssistantMessage/types.js';
import { ASSISTANT_SETTING_KEYS } from '@/components/CuiAssistantSetting/types.js';
import { fetchAuthHeaders } from '@/connection/fetchAuth.js';
import { getConnection } from '@/connection/instance.js';

import type { AssistantReference } from '@/components/CuiAssistantReferences/types.js';
import type { AssistantStop } from '@/components/CuiAssistantMessage/types.js';
import type { ToolResultImage } from '@/components/CuiAssistantToolCall/types.js';
import type { InterfaceTexts } from '@camera.ui/locales/interface';
import type {
  AssistantQuestion,
  AssistantSettingKey,
  AssistantToolInfo,
  AssistantUsageEvent,
  DBAssistantAttachment,
  DBAssistantAttachmentNotice,
  DBAssistantCard,
} from '@shared/types';
import type { JSONSchema, RunErrorEvent, RunFinishedEvent } from '@tanstack/ai';
import type { UIMessage } from '@tanstack/ai-vue';
import type { Ref } from 'vue';
import type { RouteLocationRaw } from 'vue-router';

export interface AssistantQuestionInterrupt {
  id: string;
  payload: AssistantQuestion | undefined;
  canResolve: boolean;
  resolveInterrupt: (response: { answer: string }) => void;
  cancel: () => void;
}

export interface AssistantApproval {
  id: string;
  toolName: string;
  originalArgs: unknown;
  canResolve: boolean;
  resolveInterrupt: (approved: boolean, extra?: { editedArgs?: Record<string, unknown> }) => void;
}

export interface UseAssistantChatOptions {
  threadId: Ref<string>;
  initialMessages?: UIMessage[];
  initialAttachments?: Record<string, DBAssistantAttachment>;
  disabledGroups?: Ref<string[]>;
  instructions?: Ref<string>;
  modelId?: Ref<string | null>;
  approvalTools?: AssistantToolInfo[];
  onFinish?: () => void;
  onError?: (error: Error) => void;
}

const PROVIDER_FAILURES: Record<string, keyof InterfaceTexts['assistant']['failure']> = {
  overloaded_error: 'overloaded',
  529: 'overloaded',
  503: 'overloaded',
  insufficient_quota: 'billing',
  billing_error: 'billing',
  402: 'billing',
  rate_limit_error: 'rate_limit',
  rate_limit_exceeded: 'rate_limit',
  429: 'rate_limit',
  authentication_error: 'auth',
  permission_error: 'auth',
  invalid_api_key: 'auth',
  401: 'auth',
  403: 'auth',
  not_found_error: 'model',
  model_not_found: 'model',
  404: 'model',
  request_too_large: 'too_long',
  context_overflow: 'too_long',
  413: 'too_long',
  api_error: 'provider',
  server_error: 'provider',
  timeout_error: 'provider',
  'truncated-stream': 'provider',
  'incomplete-stream': 'incomplete',
  500: 'provider',
  502: 'provider',
  504: 'provider',
};

function isSettingKey(value: unknown): value is AssistantSettingKey {
  return typeof value === 'string' && (ASSISTANT_SETTING_KEYS as string[]).includes(value);
}

async function authedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers ?? {});
  for (const [key, value] of Object.entries({ ...(await fetchAuthHeaders()), ...BROWSER_HEADER })) headers.set(key, value);
  headers.set('X-Cui-Timezone', Intl.DateTimeFormat().resolvedOptions().timeZone);
  return fetch(input, { ...init, headers });
}

function chatUrl(): string {
  const target = getConnection().target.value;
  const origin = (target?.endpoint.url ?? window.location.origin).replace(/\/+$/, '');
  return `${origin}/api/assistant/chat`;
}

function leave(router: ReturnType<typeof useRouter>, to: RouteLocationRaw): { ok: boolean; message?: string } {
  try {
    router.resolve(to);
  } catch {
    return { ok: false, message: 'unknown page' };
  }
  setTimeout(() => router.push(to), 0);
  return { ok: true };
}

async function navigate(
  router: ReturnType<typeof useRouter>,
  actions: ReturnType<typeof useAssistantActions>,
  name: string,
  args: Record<string, unknown>,
): Promise<{ ok: boolean; message?: string; actions?: { name: string; description: string }[] }> {
  const camera = typeof args.camera === 'string' ? args.camera.trim() : '';
  switch (name) {
    case 'open_camera':
      if (!camera) return { ok: false, message: 'camera name is missing' };
      return leave(router, `/cameras/${encodeURIComponent(camera)}`);
    case 'open_recording': {
      const time = Date.parse(String(args.time ?? ''));
      if (!camera || Number.isNaN(time)) return { ok: false, message: 'camera name or time is missing' };
      const result = leave(router, { path: `/cameras/${encodeURIComponent(camera)}`, query: { startTs: String(time) } });
      return result.ok ? { ok: true, message: `showing ${camera} at ${new Date(time).toLocaleString()}` } : result;
    }
    case 'open_camview':
      return leave(router, '/camview');
    case 'open_page': {
      const page = ASSISTANT_PAGES[String(args.page ?? '')];
      if (!page) return { ok: false, message: 'unknown page' };
      return leave(router, page.path);
    }
    case 'open_settings': {
      const page = String(args.page ?? '');
      if (!page) return { ok: false, message: 'page is missing' };
      return leave(router, { name: `Settings${page.charAt(0).toUpperCase()}${page.slice(1)}` });
    }
    case 'ui_actions': {
      const list = actions.list();
      return list.length ? { ok: true, actions: list } : { ok: true, message: 'this page offers no actions', actions: [] };
    }
    case 'ui_action': {
      try {
        const message = await actions.run(String(args.name ?? ''), (args.args ?? {}) as Record<string, unknown>);
        return { ok: true, message };
      } catch (error: any) {
        return { ok: false, message: error?.message ?? String(error) };
      }
    }
    default:
      return { ok: false, message: 'unknown tool' };
  }
}

export function useAssistantChat(options: UseAssistantChatOptions) {
  const { t } = useI18n();
  const router = useRouter();
  const actions = useAssistantActions();

  const tools = [
    ...(options.approvalTools ?? [])
      .filter((tool) => tool.approval && tool.inputSchema)
      .map((tool) => toolDefinition({ name: tool.name, description: tool.description, inputSchema: tool.inputSchema!, needsApproval: true })),
    ...ASSISTANT_CLIENT_TOOLS.map((spec) =>
      toolDefinition({ name: spec.name, description: spec.description, inputSchema: spec.inputSchema as unknown as JSONSchema }).client((args: unknown) =>
        navigate(router, actions, spec.name, (args ?? {}) as Record<string, unknown>),
      ),
    ),
  ];

  const forwardedProps: Record<string, unknown> = {
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };

  const toolImages = ref<Record<string, ToolResultImage[]>>({});
  const toolReferences = ref<Record<string, AssistantReference[]>>({});
  const toolCards = ref<Record<string, DBAssistantCard[]>>({});
  const toolSettings = ref<Record<string, AssistantSettingKey[]>>({});
  const toolNotices = ref<Record<string, DBAssistantAttachmentNotice[]>>({});
  const usage = ref<Record<string, AssistantUsageEvent>>({});
  const stopped = ref<{ id: string; reason: AssistantStop } | null>(null);
  const blocked = ref(false);
  let failure: RunErrorEvent | undefined;

  function syncForwarded(regenerate = false): void {
    forwardedProps.regenerate = regenerate;
    forwardedProps.disabledGroups = [...(options.disabledGroups?.value ?? [])];
    forwardedProps.instructions = options.instructions?.value?.trim() || undefined;
    forwardedProps.modelId = options.modelId?.value ?? undefined;
  }

  function seedAttachments(attachments: Record<string, DBAssistantAttachment>): void {
    for (const [key, entry] of Object.entries(attachments)) {
      if (entry.images.length) toolImages.value[key] = entry.images.map((image) => ({ src: `data:${image.mimeType};base64,${image.data}`, alt: image.caption ?? '' }));
      if (entry.references.length) toolReferences.value[key] = entry.references.map((reference) => ({ ...reference }));
      if (entry.cards?.length) toolCards.value[key] = entry.cards.map((card) => ({ ...card }));
      if (entry.settings?.length) toolSettings.value[key] = entry.settings.filter(isSettingKey);
      if (entry.notices?.length) toolNotices.value[key] = entry.notices.map((notice) => ({ ...notice }));
    }
    toolImages.value = { ...toolImages.value };
    toolReferences.value = { ...toolReferences.value };
    toolCards.value = { ...toolCards.value };
    toolSettings.value = { ...toolSettings.value };
    toolNotices.value = { ...toolNotices.value };
  }

  seedAttachments(options.initialAttachments ?? {});

  const transport = fetchServerSentEvents(chatUrl, { fetchClient: authedFetch, cancelUrl: () => `${chatUrl()}/cancel` });
  const connection = {
    ...transport,
    hydrate: async (threadId: string) => {
      const result = await hydrateAssistantThread(threadId).catch(() => {
        throw new Error(t('assistant.chat.load_failed'));
      });
      seedAttachments(result.attachments);
      return result;
    },
  };

  const chat = useChat({
    connection,
    persistence: true,
    tools,
    interrupts: [ASK_USER_INTERRUPT],
    queue: { whenBusy: 'queue', maxSize: 5 },
    threadId: options.threadId.value,
    initialMessages: options.initialMessages,
    forwardedProps,
    onFinish: options.onFinish,
    onError: options.onError,
    onChunk: (chunk) => {
      if (chunk.type === EventType.RUN_ERROR) failure = chunk;
      else if (chunk.type === EventType.RUN_FINISHED) noteFinish(chunk);
    },
    onCustomEvent: (eventType, data, context) => {
      if (eventType === 'assistant.usage') {
        const answer = chat.messages.value.findLast((message) => message.role === 'assistant');
        if (answer) usage.value = { ...usage.value, [answer.id]: data as AssistantUsageEvent };
        return;
      }
      const payload = data as { toolCallId?: string | null };
      const key = context.toolCallId ?? payload.toolCallId;
      if (!key) return;

      if (eventType === 'assistant.image') {
        const image = data as { data?: string; mimeType?: string; caption?: string | null };
        if (!image.data) return;
        const list = toolImages.value[key] ?? [];
        list.push({ src: `data:${image.mimeType ?? 'image/jpeg'};base64,${image.data}`, alt: image.caption ?? '' });
        toolImages.value = { ...toolImages.value, [key]: list };
      } else if (eventType === 'assistant.card') {
        const card = (data as { card?: DBAssistantCard }).card;
        if (!card) return;
        toolCards.value = { ...toolCards.value, [key]: [...(toolCards.value[key] ?? []), card] };
      } else if (eventType === 'assistant.setting') {
        const setting = (data as { setting?: string }).setting;
        if (!isSettingKey(setting)) return;
        toolSettings.value = { ...toolSettings.value, [key]: [...(toolSettings.value[key] ?? []), setting] };
      } else if (eventType === 'assistant.notice') {
        const notice = (data as { notice?: DBAssistantAttachmentNotice }).notice;
        if (!notice?.model) return;
        toolNotices.value = { ...toolNotices.value, [key]: [...(toolNotices.value[key] ?? []), notice] };
      } else if (eventType === 'assistant.reference') {
        const reference = data as AssistantReference;
        if (!reference.id || !reference.kind) return;
        const list = toolReferences.value[key] ?? [];
        list.push(reference);
        toolReferences.value = { ...toolReferences.value, [key]: list };
      }
    },
  });

  const approvals = computed(
    () =>
      (chat.interrupts.value as readonly { kind: string }[]).filter(
        (interrupt) => interrupt.kind === 'tool-approval' || interrupt.kind === 'server-tool-approval',
      ) as unknown as AssistantApproval[],
  );

  const questions = computed(
    () =>
      (chat.interrupts.value as readonly { kind: string; definitionId?: string }[]).filter(
        (interrupt) => interrupt.kind === 'generic' && interrupt.definitionId === 'ask-user',
      ) as unknown as AssistantQuestionInterrupt[],
  );

  const pausedElsewhere = computed(() => (chat.interrupts.value as readonly { kind: string }[]).some((interrupt) => interrupt.kind === 'unbound'));

  const busy = computed(() => chat.isLoading.value || chat.resuming.value);

  async function sendMessage(content: Parameters<typeof chat.sendMessage>[0]): Promise<void> {
    clearStop();
    syncForwarded();
    await chat.sendMessage(content);
  }

  async function reload(): Promise<void> {
    clearStop();
    syncForwarded(true);
    await chat.reload();
  }

  function stop(): void {
    chat.stop();
    const last = chat.messages.value.at(-1);
    stopped.value = last?.role === 'assistant' ? { id: last.id, reason: 'user' } : null;
  }

  function noteFinish(chunk: RunFinishedEvent): void {
    blocked.value = chunk.finishReason === 'content_filter';
    const last = chat.messages.value.at(-1);
    if (chunk.finishReason === 'length' && last?.role === 'assistant') stopped.value = { id: last.id, reason: 'length' };
  }

  function clearStop(): void {
    stopped.value = null;
    blocked.value = false;
  }

  async function continueAnswer(): Promise<void> {
    await sendMessage(CONTINUE_MARK);
  }

  function replaceFromStore(messages: UIMessage[], attachments: Record<string, DBAssistantAttachment>): void {
    seedAttachments(attachments);
    chat.setMessages(messages);
  }

  function failureText(error: Error): string {
    // the client error keeps only message and code, the provider's error type comes with the run error event
    if (failure?.message !== error.message) return error.message;
    const kind = PROVIDER_FAILURES[failure.metadata?.tanstack?.errorType ?? ''] ?? PROVIDER_FAILURES[failure.code ?? ''];
    return kind ? t(`assistant.failure.${kind}`) : error.message;
  }

  return {
    ...chat,
    sendMessage,
    reload,
    stop,
    continueAnswer,
    replaceFromStore,
    failureText,
    approvals,
    questions,
    pausedElsewhere,
    busy,
    toolImages,
    toolReferences,
    toolCards,
    toolSettings,
    toolNotices,
    usage,
    stopped,
    blocked,
  };
}
