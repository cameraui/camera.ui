import { hasInterface, PluginInterface, Severity } from '@camera.ui/sdk';
import {
  chat,
  chatParamsFromRequestBody,
  convertMessagesToModelMessages,
  DISCOVERY_TOOL_NAME,
  EventType,
  getProviderExecutedMetadata,
  maxIterations,
  modelMessagesToUIMessages,
  toolDefinition,
  toServerSentEventsResponse,
} from '@tanstack/ai';
import { clearToolResults, composeStrategies, evictOldest, withCompaction } from '@tanstack/ai-compaction';
import { memoryMiddleware } from '@tanstack/ai-memory';
import { withPersistence } from '@tanstack/ai-persistence';
import { withSkills } from '@tanstack/ai-skills';
import { toolCacheMiddleware } from '@tanstack/ai/middlewares';
import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import * as zod from 'zod';

import { accessOf, accessOfUser } from '../access/grants.js';
import { readsPost } from '../access/notifications.js';
import { CamerasService } from '../api/services/cameras.service.js';
import { PluginsService } from '../api/services/plugins.service.js';
import { RoomsService } from '../api/services/rooms.service.js';
import { decryptPassword, encryptPassword } from '../api/utils/encryption.js';
import { inject, provide } from '../container.js';
import { instanceLanguage } from '../i18n/index.js';
import { pushRefusal } from '../manager/pushRefusal.js';
import { DRAFT_SCHEMA, draftPrompt, toDraft } from './automation-draft.js';
import { ALWAYS_EAGER, planRun, promote, toolTokens } from './budget.js';
import { clearDiscoveryResults, estimateMessage, keepQuestion, keepSkills, PICTURE_TOKENS, trimToolResults } from './compaction.js';
import { secretGuard } from './guard.js';
import { flattenToolHistory, repairHistory } from './history.js';
import { ASK_USER_INTERRUPT, pendingQuestions } from './interrupts.js';
import { AssistantMcp } from './mcp.js';
import { AssistantMemoryStore, memoryAdapter } from './memory.js';
import { abortStaleRuns, lmdbPersistence } from './persistence.js';
import { pluginOfProvider } from './plugin-models.js';
import { estimateCost, warmPrices } from './pricing.js';
import { AssistantProfileStore } from './profiles.js';
import { composePrompt, promptSections } from './prompt.js';
import { createAdapter, listModels, listsModel, ollamaCapabilities, providerNeedsKey, webSearchTool } from './providers.js';
import { contextFor, defaultWindow, reasoningFor } from './reasoning.js';
import { RECAP_TOOL, recapCard } from './recap.js';
import { AssistantToolRegistry, toolGroup } from './registry.js';
import { retryOnOverflow, withEmptyTurnRetry, withMalformedCallRetry } from './retry.js';
import { questionText, ROUTE_TIMEOUT_MS, ROUTED_TOOLS, routeTools } from './router.js';
import { AssistantScheduler, deliveryPrompt, pushBody } from './scheduler.js';
import { SEARCH_SCHEMA, searchPrompt, toSearchResult } from './search.js';
import { skillSources, toolsNamedBySkills, withNextSteps } from './skills.js';
import { AssistantThreadStore, contentParts } from './threads.js';
import { withToolNameRepair } from './tool-names.js';
import { leanTools } from './tool-schema.js';
import { isBrowserTool, isChatOnlyTool } from './tools/index.js';
import { ASSISTANT_CARD_EVENT } from './tools/shared.js';
import { describeUploads, extractUploads, messagesForModel } from './uploads.js';
import { AssistantUsageStore } from './usage.js';

import type { AssistantAccess, AssistantAskResult, AssistantModelSpec } from '@camera.ui/sdk';
import type { ChatMiddleware, ChatMiddlewareConfig, FetchWrapper, Interrupt, ModelMessage, RunErrorEvent, StreamChunk, StreamDurability, UIMessage } from '@tanstack/ai';
import type { MemoryAdapter, MemoryTurn } from '@tanstack/ai-memory';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Access } from '../access/access.js';
import type { Database } from '../api/database/index.js';
import type {
  DBAssistant,
  DBAssistantAttachment,
  DBAssistantAttachmentNotice,
  DBAssistantAttachmentReference,
  DBAssistantCard,
  DBAssistantMcpServer,
  DBAssistantModel,
  DBAssistantProfile,
  DBAssistantProvider,
  DBAssistantScheduleDelivery,
  DBUser,
} from '../api/database/types.js';
import type { ConfigService } from '../services/config/index.js';
import type { LoggerService } from '../services/logger/index.js';
import type { AutomationDraft } from './automation-draft.js';
import type { PromptSections, RunPlan } from './budget.js';
import type { ExternalServer } from './external.js';
import type { AssistantQuestion } from './interrupts.js';
import type { MemoryChange } from './memory.js';
import type { WebSearchState } from './prompt.js';
import type { AssistantAdapter } from './providers.js';
import type { ThreadViewer } from './threads.js';
import type { CoreTool, ToolImage } from './tools/shared.js';
import type {
  AssistantAskRequest,
  AssistantHydration,
  AssistantInfo,
  AssistantModelsResult,
  AssistantPost,
  AssistantRunContext,
  AssistantRunStats,
  AssistantSearchResult,
  AssistantSettings,
  AssistantStatus,
  AssistantTestResult,
  AssistantToolInfo,
  AssistantUsageEvent,
} from './types.js';

export interface AssistantRunRequest {
  body: unknown;
  user: DBUser;
  access: Access;
  authorization?: string;
  language?: string;
  timezone?: string;
  browser?: string;
  signal?: AbortSignal;
  durability?: StreamDurability<string>;
}

const DEFAULT_CONTEXT_TOKENS = 48_000;
// an openai-compatible server often lists only the loaded model or takes any name
const LISTED_PROVIDERS: DBAssistantProvider[] = ['openai', 'anthropic', 'gemini', 'openrouter', 'ollama'];
const DEFAULT_HISTORY_THREADS = 50;
const DEFAULT_HISTORY_IMAGES = 24;
const TERMINAL_GROUP = 'terminal';
const WEB_GROUP = 'web';
const WEB_TOOL_INFO: AssistantToolInfo = {
  name: 'web_search',
  description: 'Searches the internet through the model provider',
  source: { kind: 'core' },
  group: WEB_GROUP,
  approval: false,
  adminOnly: false,
  rights: [],
};
const TOOL_CACHE_TTL_MS = 45_000;

const CACHED_TOOLS = [
  'list_cameras',
  'get_system_status',
  'get_floor_plan',
  'plugin_capabilities',
  'docs_search',
  'docs_read',
  'api_search',
  'list_scheduled_prompts',
  'automation_catalog',
];

const USAGE_EVENT = 'assistant.usage';
const MIN_CONTEXT_TOKENS = 2_000;
// a tool result gets at most a third of the history budget
const TOOL_RESULT_SHARE = 3;
const MIN_TOOL_RESULT_TOKENS = 600;
const SKILL_TOOLS_SHARE = 0.25;
const SKILL_TOOLS_TOKENS = 1_200;
const DISCOVERY_ITERATIONS = 4;
const MODEL_REFRESH_MS = 5_000;
const ASK_TIMEOUT_MS = 45_000;
const ASK_TIMEOUT_MAX_MS = 300_000;
const ASK_CONCURRENCY = 4;
const EMPTY_TURN_LOG = 'Assistant: the model ended a turn without text or tool call, asking once more';
const MALFORMED_CALL_LOG = 'Assistant: the provider could not read the tool call of the model, asking again';
const EXTRACT_TIMEOUT_MS = 30_000;
const EXTRACT_MAX_CHARS = 1500;
// smaller models store the questions themselves as facts and crowd their window
const EXTRACT_MIN_CONTEXT_TOKENS = 16_000;

// prettier-ignore
const EXTRACT_PROMPT =
  'You maintain a short list of durable facts about the user of a home camera system: names of people and pets, which camera watches what, ' +
  'how they want answers, routines. From the exchange you get, output JSON {"add": [...], "remove": [...]}: add = new facts as short third-person ' +
  'statements in the language of the user (at most 3), remove = existing facts the exchange proves wrong or outdated, copied verbatim. ' +
  'A fact comes from what the user wrote about themselves or their home and would still be true next month. The assistant text is context only: ' +
  'what the cameras saw, who left or arrived, what happened this week are events, never facts, even when they name a person. ' +
  'A question ("what were the highlights", "is the garage closed") yields no fact. Never passwords or tokens. ' +
  'Output {"add":[],"remove":[]} when nothing qualifies, which is the usual case. JSON only, no prose.';

// matches the eviction window of the in-memory durability log
const REPLAY_RETENTION_MS = 5 * 60_000;
const NO_MIDDLEWARE: ChatMiddleware = { name: 'camera.ui-memory-off' };
const SEARCH_TIMEOUT_MS = 45_000;
const DRAFT_TIMEOUT_MS = 120_000;
const REFERENCE_KINDS = new Set(['event', 'episode', 'camera', 'download']);
// prettier-ignore
const FINAL_TURN_PROMPT =
  'The tool budget of this run is used up and no tool is available anymore. Write the answer now as plain text from what the tools already returned, ' +
  'and say plainly what you could not check. Do not write a tool call or a tool name with arguments into the answer.';
const DUPLICATE_CALL_RESULT = 'Same call as the one before in this answer, its result is above.';
const TEST_TIMEOUT_MS = 45_000;
const MODEL_RETRY = { maxRetries: 2, maxWaitMs: 30_000 };
const PROBE_IMAGE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

export class AssistantManager {
  public readonly registry: AssistantToolRegistry;
  public readonly scheduler: AssistantScheduler;
  public readonly threads: AssistantThreadStore;
  public readonly profiles: AssistantProfileStore;
  public readonly usage: AssistantUsageStore;
  public readonly memory: AssistantMemoryStore;

  private mcp: AssistantMcp;
  private runs = new Map<string, { userId: string; threadId: string; abort: AbortController; finishedAt?: number }>();
  private askSlots = new Map<string, { active: number; waiters: (() => void)[] }>();
  private modelProvidersCheckedAt = 0;
  private memoryAdapter: MemoryAdapter;
  private memoryMiddleware: ChatMiddleware;
  private logger: LoggerService;
  private dbs: Database;
  private configService: ConfigService;

  constructor() {
    provide('assistantManager', this);

    this.logger = inject('logger');
    this.dbs = inject('dbs');
    this.configService = inject('configService');
    this.registry = new AssistantToolRegistry();
    this.threads = new AssistantThreadStore();
    this.profiles = new AssistantProfileStore();
    this.usage = new AssistantUsageStore();
    this.memory = new AssistantMemoryStore();
    this.memoryAdapter = memoryAdapter(this.memory, (userId, turn, existing) => this.extractFacts(userId, turn, existing), this.logger);
    this.memoryMiddleware = memoryMiddleware({
      adapter: this.memoryAdapter,
      scope: (ctx) => ({ threadId: ctx.threadId, userId: (ctx.context as AssistantRunContext).userId }),
    });
    this.scheduler = new AssistantScheduler(this);
    this.mcp = new AssistantMcp(this.registry);
  }

  public async start(): Promise<void> {
    this.registry.loadApi(inject('server').app?.swagger());
    this.registry.loadDocs();
    const stale = await abortStaleRuns(this.dbs).catch(() => 0);
    if (stale) this.logger.debug(`Assistant: ${stale} runs were still marked running from before the restart`);
    await this.registry.start();
    this.registry.syncExternal(this.externalServers(this.settings()));
    this.scheduler.start();
  }

  public async stop(): Promise<void> {
    this.scheduler.stop();
    await this.registry.stop();
  }

  public settings(): AssistantSettings {
    const record: DBAssistant = Object.assign(
      {
        models: [],
        defaultModelId: null,
        plugins: [],
        mcpEnabled: false,
        mcpWrites: false,
        reasoning: 'default' as const,
        mcpServers: [],
        contextTokens: DEFAULT_CONTEXT_TOKENS,
        memoryEnabled: true,
        historyThreads: DEFAULT_HISTORY_THREADS,
        historyImages: DEFAULT_HISTORY_IMAGES,
        terminalEnabled: false,
        webSearchEnabled: false,
      },
      this.dbs.assistantDB.get('assistant')!,
    );
    const entry = defaultEntry(record);
    return {
      ...record,
      mcpServers: record.mcpServers.map((server) => ({ ...server, userAccess: server.userAccess ?? false, toolApproval: server.toolApproval ?? {} })),
      provider: entry?.provider ?? 'ollama',
      baseURL: entry?.baseURL ?? null,
      apiKey: entry?.apiKey ?? null,
      model: entry?.model ?? '',
      price: entry?.price ?? null,
      sendImages: entry ? sendsImages(entry) : false,
    };
  }

  public resolveModel(userId: string, access: Access, pick: { modelId?: string; profileId?: string } = {}): DBAssistantModel | undefined {
    const settings = this.settings();
    const models = modelsFor(settings.models, access).filter((entry) => entry.enabled);
    const profile = pick.profileId ? this.profiles.get(userId, pick.profileId) : undefined;
    return (
      models.find((entry) => entry._id === pick.modelId) ??
      models.find((entry) => entry._id === profile?.modelId) ??
      models.find((entry) => entry._id === defaultEntry(settings)?._id) ??
      models[0]
    );
  }

  public defaultModel(): DBAssistantModel | undefined {
    return defaultEntry(this.settings());
  }

  public status(access?: Access): AssistantStatus {
    const settings = this.settings();
    const entry = defaultEntry({ models: modelsFor(settings.models, access), defaultModelId: settings.defaultModelId });
    const configured = entry !== undefined && entryConfigured(entry);
    return {
      state: !settings.enabled ? 'disabled' : configured ? 'ready' : 'unconfigured',
      provider: entry?.provider ?? settings.provider,
      model: entry?.model ?? '',
      toolCount: this.registry.toolCount,
      pluginToolCount: this.registry.pluginToolCount,
    };
  }

  public async refreshModelProviders(): Promise<void> {
    if (Date.now() - this.modelProvidersCheckedAt < MODEL_REFRESH_MS) return;
    this.modelProvidersCheckedAt = Date.now();
    await this.registry.refreshModels();
  }

  public info(access?: Access): AssistantInfo {
    const { apiKey: _apiKey, provider: _provider, baseURL: _baseURL, model: _model, sendImages: _sendImages, mcpServers, models, ...settings } = this.settings();
    const servers = serversFor(mcpServers, access).map(({ token, ...server }) => ({ ...server, tokenSet: token !== null }));
    const views = modelsFor(models, access).map(({ apiKey, ...entry }) => ({ ...entry, apiKeySet: apiKey !== null }));
    return {
      settings: { ...settings, mcpServers: servers, models: views },
      status: this.status(access),
      plugins: new PluginsService()
        .listPlugins()
        .filter((plugin) => hasInterface(plugin.contract, PluginInterface.AssistantTools))
        .map((plugin) => ({ id: plugin.id, name: plugin.displayName, pluginName: plugin.pluginName })),
      modelProviders: this.registry.modelProviders,
      tools: [
        ...this.registry.describe(access).filter((tool) => settings.terminalEnabled || tool.group !== TERMINAL_GROUP),
        ...(settings.webSearchEnabled ? [WEB_TOOL_INFO] : []),
      ],
      external: this.registry.externalStatus(servers),
    };
  }

  public reloadExternal(): void {
    this.registry.syncExternal(this.externalServers(this.settings()));
  }

  public async post(post: AssistantPost): Promise<void> {
    if (!readsPost(accessOfUser(post.userId), post)) return;

    const now = Date.now();
    const key = `post-${now.toString(36)}`;
    const messages = [
      {
        id: `${now}-post`,
        role: 'assistant',
        parts: [
          { type: 'tool-call', id: key, name: post.label ?? 'update', state: 'output-available', arguments: '{}' },
          { type: 'tool-result', toolCallId: key, content: post.text, state: 'output-available' },
          { type: 'text', content: post.text },
        ],
      },
    ];
    const attachments: Record<string, DBAssistantAttachment> = {
      [key]: { images: post.image ? [{ data: post.image.data, mimeType: post.image.mimeType }] : [], references: post.references ?? [] },
    };
    const count = await this.threads.append(post.userId, post.threadId, post.title ?? post.text.slice(0, 60), messages, attachments);
    this.signalThread(post.userId, post.threadId, count);
  }

  public async deliver(
    user: DBUser,
    input: {
      title: string;
      prompt: string;
      text: string;
      image?: ToolImage;
      attachments: Record<string, DBAssistantAttachment>;
      push: boolean;
      thread: boolean;
    },
  ): Promise<void> {
    if (input.thread) {
      const now = Date.now();
      const messages = [
        { id: `${now}-user`, role: 'user', parts: [{ type: 'text', content: input.prompt }] },
        { id: `${now}-assistant`, role: 'assistant', parts: [{ type: 'text', content: input.text }] },
      ];
      const threadId = await this.threads.create(user._id, input.title, messages, input.attachments);
      this.signalThread(user._id, threadId, messages.length);
    }
    if (input.push) {
      const manager = inject('proxy').notificationManager;
      const targets = await manager.ownActiveDeviceIds(user._id);
      if (!targets.length) throw new Error('The user has no active notification devices');
      const results = await manager.notify({
        notification: {
          title: input.title,
          body: pushBody(input.text, input.thread),
          severity: Severity.Info,
          thumbnail: input.image ? new Uint8Array(Buffer.from(input.image.data, 'base64')) : undefined,
        },
        source: { kind: 'system', id: 'assistant' },
        targets,
      });
      const refusal = pushRefusal(results);
      if (refusal) this.logger.warn(`Assistant: the push "${input.title}" was not delivered: ${refusal}`);
    }
  }

  private signalThread(userId: string, threadId: string, messageCount: number): void {
    try {
      inject('socketService').io.of('/notifications').to(`user:${userId}`).emit('assistant-thread', { threadId, messageCount });
    } catch (error: any) {
      this.logger.warn(`Assistant: could not signal the thread update: ${error.message}`);
    }
  }

  public runOwner(runId: string): string | undefined {
    return this.runs.get(runId)?.userId;
  }

  public cancelRun(runId: string, userId: string): boolean {
    const run = this.runs.get(runId);
    if (run?.userId !== userId || run.finishedAt) return false;
    run.abort.abort();
    return true;
  }

  public async hydrate(userId: string, threadId: string): Promise<AssistantHydration> {
    const persistence = lmdbPersistence(this.dbs, this.threads, userId);
    const active = await persistence.stores.runs.findActiveRun(threadId);
    const thread = this.threads.get(userId, threadId);
    const pending = await persistence.stores.interrupts.listPending(threadId);
    const live = active ? this.runs.get(active.runId) : undefined;
    const alive = live ? live.finishedAt === undefined : false;

    const open = [];
    for (const record of pending) {
      if (!alive && isClientToolInterrupt(record.payload)) await persistence.stores.interrupts.cancel(record.interruptId);
      else open.push(record);
    }

    return {
      messages: (thread?.messages ?? []) as UIMessage[],
      attachments: thread?.attachments ?? {},
      activeRun: active && alive ? { runId: active.runId } : null,
      interrupts: open[0] ? { runId: open[0].runId, pending: open.map((record) => record.payload as unknown as Interrupt) } : null,
    };
  }

  public runningRun(threadId: string): string | undefined {
    for (const [runId, run] of this.runs) if (run.threadId === threadId && !run.finishedAt) return runId;
    return undefined;
  }

  public async forgetUser(userId: string): Promise<void> {
    await this.scheduler.removeAll(userId);
    await this.threads.removeAll(userId);
    await this.profiles.removeAll(userId);
    await this.usage.removeAll(userId);
    await this.memory.removeAll(userId);
  }

  public access(pluginId: string): AssistantAccess {
    const entry = this.pluginModel(pluginId);
    return {
      allowed: entry !== undefined,
      model: entry?.model ?? null,
      vision: entry?.capabilities?.vision ?? null,
      language: this.settings().language ?? instanceLanguage(),
    };
  }

  public announceAccess(pluginIds: Iterable<string> = this.settings().plugins.map((row) => row.pluginId)): void {
    const coreManager = inject('proxy').coreManager;
    for (const pluginId of new Set(pluginIds)) {
      const access = this.access(pluginId);
      coreManager?.publishCoreManagerEvent('assistantModelChanged', { pluginId, configured: access.allowed && access.model !== null });
    }
  }

  public async ask(request: AssistantAskRequest): Promise<AssistantAskResult> {
    const settings = this.settings();
    const entry = this.pluginModel(request.pluginId, request.modelId);
    await this.ensureModel(entry);
    if (!entry) return { ok: false, reason: 'not_allowed', message: `Plugin ${request.pluginId} may not use the assistant model, allow it under Settings, Assistant` };
    if (!settings.enabled || !entryConfigured(entry)) return { ok: false, reason: 'unconfigured', message: 'The assistant model is not configured' };

    const release = await this.askSlot(request.pluginId);
    const timeoutMs = Math.min(Math.max(request.timeoutMs ?? ASK_TIMEOUT_MS, 1000), ASK_TIMEOUT_MAX_MS);
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    const stats = newStats();
    const model = this.modelSettings(settings, entry);

    const images =
      entry.capabilities?.vision !== false
        ? (request.images ?? []).map((img) => ({ type: 'image', source: { type: 'data', value: Buffer.from(img.data).toString('base64'), mimeType: img.mimeType } }))
        : [];

    try {
      const base = {
        adapter: this.baseAdapter(model, entry, 'en', timeoutMs),
        threadId: randomUUID(),
        systemPrompts: request.system ? [request.system] : [],
        messages: [{ role: 'user', content: [{ type: 'text', content: request.prompt }, ...images] }],
        ...reasoningFor(model),
        retry: MODEL_RETRY,
        middleware: [countUsage(stats)],
        abortController: abort,
      };

      if (request.outputSchema) {
        const json = await (chat({ ...base, outputSchema: request.outputSchema } as never) as unknown as Promise<unknown>);
        return { ok: true, text: JSON.stringify(json), json, usage: { promptTokens: stats.promptTokens, completionTokens: stats.completionTokens } };
      }

      let text = '';
      for await (const chunk of chat({ ...base, agentLoopStrategy: maxIterations(1) } as never) as AsyncIterable<StreamChunk>) {
        if (chunk.type === EventType.TEXT_MESSAGE_CONTENT) text += chunk.delta ?? '';
        else if (chunk.type === EventType.RUN_ERROR) throw new Error(withProviderDetails(chunk.message, chunk));
      }

      return { ok: true, text: text.trim(), usage: { promptTokens: stats.promptTokens, completionTokens: stats.completionTokens } };
    } catch (error: unknown) {
      return { ok: false, reason: abort.signal.aborted ? 'timeout' : 'error', message: describeError(error) };
    } finally {
      clearTimeout(timer);
      release();
      this.recordUsage(`plugin:${request.pluginId}`, model, stats);
    }
  }

  public encryptKey(apiKey: string): DBAssistantModel['apiKey'] {
    return encryptPassword(apiKey, this.configService.SECRETS.jwtAccessKey);
  }

  public async test(entry: Pick<DBAssistantModel, 'provider' | 'baseURL' | 'model' | 'apiKey'>, rawKey?: string | null): Promise<AssistantTestResult> {
    const started = Date.now();
    const model = entry.model.trim();
    if (!model) return { ok: false, toolCalling: false, vision: null, latencyMs: 0, model, error: 'No model configured' };

    const apiKey = rawKey ?? this.decryptKey(entry);
    if (providerNeedsKey(entry.provider) && !apiKey) {
      return { ok: false, toolCalling: false, vision: null, latencyMs: 0, model, error: 'This provider needs an API key' };
    }

    await this.ensureModel({ provider: entry.provider, model });
    // ollama knows what a model supports, a live probe of a small thinking model fails at random and takes minutes on a cpu
    const declared = entry.provider === 'ollama' ? await ollamaCapabilities(entry.baseURL, model).catch(() => undefined) : undefined;
    if (declared) return { ok: true, toolCalling: declared.includes('tools'), vision: declared.includes('vision'), latencyMs: Date.now() - started, model };

    const spec = this.modelSpec(entry.provider, model);
    let adapter: AssistantAdapter;
    try {
      adapter = this.baseAdapter({ ...entry, model } as AssistantSettings, { ...entry, model } as DBAssistantModel, 'en', TEST_TIMEOUT_MS);
    } catch (error: unknown) {
      return { ok: false, toolCalling: false, vision: null, latencyMs: 0, model, error: describeError(error) };
    }
    let toolCalled = false;
    const probe = toolDefinition({
      name: 'assistant_probe',
      description: 'Echo the given number. Call it exactly once when asked.',
      inputSchema: zod.object({ value: zod.number() }),
    }).server(({ value }) => {
      toolCalled = true;
      return { echoed: value };
    });

    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TEST_TIMEOUT_MS);

    const probeTools = spec?.toolCalling !== false;
    const threadId = randomUUID();

    try {
      await this.drain(
        chat({
          adapter,
          threadId,
          systemPrompts: ['You are a connectivity probe. Follow the instruction literally.'],
          messages: [
            {
              role: 'user',
              content: probeTools ? 'Call the tool assistant_probe with value 42, then answer with the single word OK.' : 'Answer with the single word OK.',
            },
          ],
          tools: probeTools ? [probe] : [],
          agentLoopStrategy: maxIterations(3),
          abortController: abort,
        }),
      );
    } catch (error: any) {
      clearTimeout(timer);
      return { ok: false, toolCalling: false, vision: null, latencyMs: Date.now() - started, model, error: describeError(error) };
    }

    let vision: boolean | null = spec?.vision === false ? false : null;

    if (vision === null) {
      try {
        await this.drain(
          chat({
            adapter,
            threadId,
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', content: 'Answer with one word: what color is this image?' },
                  { type: 'image', source: { type: 'data', value: PROBE_IMAGE, mimeType: 'image/png' } },
                ],
              },
            ],
            agentLoopStrategy: maxIterations(1),
            abortController: abort,
          }),
        );
        vision = true;
      } catch {
        vision = false;
      }
    }

    clearTimeout(timer);
    return { ok: true, toolCalling: probeTools && toolCalled, vision, latencyMs: Date.now() - started, model };
  }

  public async models(entry: Pick<DBAssistantModel, 'provider' | 'baseURL' | 'apiKey'>, rawKey?: string | null): Promise<AssistantModelsResult> {
    try {
      const models = await listModels(entry, rawKey ?? this.decryptKey(entry));
      return { models: Array.from(new Set(models)).sort((a, b) => a.localeCompare(b)) };
    } catch (error: any) {
      return { models: [], error: describeError(error) };
    }
  }

  public async unavailableModels(): Promise<string[]> {
    const lists = new Map<string, Promise<string[] | undefined>>();
    const checked = this.settings().models.filter((entry) => LISTED_PROVIDERS.includes(entry.provider));
    const missing = await Promise.all(
      checked.map(async (entry) => {
        const account = `${entry.provider} ${entry.baseURL ?? ''} ${entry.apiKey?.encrypted ?? ''}`;
        if (!lists.has(account))
          lists.set(
            account,
            listModels(entry, this.decryptKey(entry)).catch(() => undefined),
          );
        const offered = await lists.get(account);
        return offered && !listsModel(entry.provider, offered, entry.model) ? entry._id : undefined;
      }),
    );
    return missing.filter((id) => id !== undefined);
  }

  public async run(request: AssistantRunRequest): Promise<Response> {
    const settings = this.settings();
    if (!settings.enabled) throw new Error('The assistant is disabled');
    if (this.status(request.access).state !== 'ready') throw new Error('The assistant is not configured');
    this.usage.admit(request.user);

    const params = await chatParamsFromRequestBody(request.body);
    const forwarded = (params as { forwardedProps?: Record<string, unknown> }).forwardedProps ?? {};
    const entry = this.resolveModel(request.user._id, request.access, { modelId: pickString(forwarded.modelId), profileId: pickString(forwarded.profileId) })!;
    await this.ensureModel(entry);
    const model = this.modelSettings(settings, entry);
    const ctx: AssistantRunContext = {
      userId: request.user._id,
      role: request.user.role,
      access: request.access,
      shared: request.user.shared,
      language: request.language ?? settings.language ?? instanceLanguage(),
      timezone: pickString(forwarded.timezone) ?? request.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      sendImages: model.sendImages,
      authorization: request.authorization,
      visionMissing: entry.capabilities?.vision === false ? entry.name : undefined,
    };
    ctx.uploads = extractUploads(params.messages);
    ctx.instructions = pickString(forwarded.instructions)?.slice(0, 2000);
    ctx.answers = new Map();
    ctx.calledTools = [];

    const viewer: ThreadViewer = { access: request.access, browser: request.browser };
    const persistence = lmdbPersistence(this.dbs, this.threads, ctx.userId);
    const openInterrupts = new Set<string>();
    for (const item of params.resume ?? []) {
      const record = await persistence.stores.interrupts.get(item.interruptId);
      if (record?.status === 'pending') openInterrupts.add(item.interruptId);
    }
    const resume = (params.resume ?? []).filter((item) => openInterrupts.has(item.interruptId));
    if (params.threadId && !this.threads.opens(ctx.userId, params.threadId, viewer)) throw Object.assign(new Error('Thread not found'), { statusCode: 404 });
    const stored = params.threadId ? this.threads.get(ctx.userId, params.threadId) : undefined;
    if (params.resume?.length ? !resume.length : forwarded.regenerate !== true && repeatsStored(stored?.messages, params.messages)) {
      throw Object.assign(new Error('The conversation changed since this device loaded it'), { statusCode: 409 });
    }

    const adapter = this.chatAdapter(model, entry, ctx.language);
    const disabledGroups = new Set(Array.isArray(forwarded.disabledGroups) ? forwarded.disabledGroups.filter((group) => typeof group === 'string') : []);
    if (!settings.terminalEnabled) disabledGroups.add(TERMINAL_GROUP);
    const available =
      entry.capabilities?.toolCalling === false ? [] : this.registry.toolsFor(ctx.access, ctx.shared).filter((tool) => !disabledGroups.has(toolGroup(tool)));
    const web = webSearchFor(settings, entry, disabledGroups);
    const sections = promptSections(ctx, this.promptFacts(request.user, ctx.access, web.state));
    const plan = this.plan(settings, entry, sections, available);
    const stats = newStats();
    const picks = !resume.length && this.routesTools(entry) ? await this.route(model, entry, params.messages, available, plan, stats) : null;
    const routed = picks !== null;
    // a routed run has no catalog, what follows a search must be there from the start
    if (routed) promote(plan, available, [...ROUTED_TOOLS, ...picks]);
    const planned = applyPlan(available, plan);
    // a routed model never opens the catalog, it only calls what it sees
    const offered = routed ? planned.filter((tool) => !tool.lazy) : planned;
    const hiddenTools = planned.filter((tool) => tool.lazy).map((tool) => ({ ...tool, lazy: false }));
    // a resumed run executes the interrupted calls before any discovery, their tools must be listed
    const fetched = resume.length ? fetchedThisTurn(params.messages) : undefined;
    const listed = fetched ? offered.map((tool) => (tool.lazy && fetched.has(tool.name) ? { ...tool, lazy: false } : tool)) : offered;
    // an approval is bound to the hash of the lean schema, the resume checks it against these tools before any onConfig
    const tools = [...leanTools(listed), ...web.tools];
    const prompt = composePrompt(sections, routed ? { ...plan, demoted: 0, hidden: [], routed: picks } : plan);
    // a procedure names tools the router did not pick, the room for them comes off the history
    const skillRoom = routed && plan.skillsOnDemand ? Math.min(SKILL_TOOLS_TOKENS, Math.floor(plan.historyTokens * SKILL_TOOLS_SHARE)) : 0;
    const skillTools = skillRoom ? this.skillTools(model, entry, params.messages, hiddenTools, skillRoom, stats) : undefined;
    const contextBudget = Math.min(settings.contextTokens, plan.historyTokens - skillRoom);
    const rounds = settings.maxIterations + (plan.demoted && !routed ? DISCOVERY_ITERATIONS : 0);
    const thread = await this.threads.ensure(request.user._id, params.threadId || randomUUID(), params.messages, viewer);
    ctx.threadId = thread._id;
    await this.threads.setModel(ctx.userId, thread._id, entry._id);
    await this.storeUploads(ctx, thread._id, params.messages.length - 1);
    const abortController = new AbortController();
    request.signal?.addEventListener('abort', () => abortController.abort(), { once: true });
    warmPrices(model);
    const runId = params.runId ?? randomUUID();
    this.runs.set(runId, { userId: ctx.userId, threadId: thread._id, abort: abortController });

    const systemPrompts = [...prompt, describeUploads(ctx.uploads, ctx.sendImages)].filter(Boolean);
    const start = (budget: number): AsyncIterable<StreamChunk> =>
      chat({
        adapter,
        messages: params.messages,
        threadId: thread._id,
        runId,
        parentRunId: params.parentRunId,
        ...(resume.length ? { resume } : {}),
        tools,
        interrupts: [ASK_USER_INTERRUPT],
        context: ctx,
        systemPrompts,
        agentLoopStrategy: maxIterations(rounds + 1),
        lazyToolsConfig: { includeDescription: plan.catalogDescriptions },
        ...tuningOf(model),
        retry: MODEL_RETRY,
        middleware: [
          withPersistence(persistence),
          settings.memoryEnabled && !ctx.shared ? this.memoryMiddleware : NO_MIDDLEWARE,
          plan.skillsOnDemand ? (withSkills(skillSources()) as ChatMiddleware) : NO_MIDDLEWARE,
          withCompaction({
            maxTokens: budget,
            estimateTokens: estimateMessage,
            strategyKey: `discovery-trim-clear-evict-skills:${budget}`,
            strategy: composeStrategies(
              clearDiscoveryResults(),
              trimToolResults({ maxTokens: toolResultTokens(budget) }),
              keepSkills(clearToolResults({ keepRecentToolResults: 6 })),
              keepQuestion(keepSkills(evictOldest({ keepRecentTokens: Math.floor(budget / 2) }))),
            ),
          }),
          this.runMiddleware({ ...model, maxIterations: rounds }, ctx, thread._id, params.messages, stats, pictureLimit(budget), skillTools),
          toolCacheMiddleware({ ttl: TOOL_CACHE_TTL_MS, toolNames: CACHED_TOOLS }),
          secretGuard(this.logger),
        ],
        abortController,
      }) as AsyncIterable<StreamChunk>;
    // a resumed run executes approved tools first, a second start would run them twice
    const stream = resume.length
      ? start(contextBudget)
      : retryOnOverflow(start, contextBudget, (budget) =>
          this.logger.debug(`Assistant: ${entry.name} rejected the request as too long, trying with ${budget} history tokens`),
        );

    const attachments: Record<string, DBAssistantAttachment> = {};
    const recap = tools.some((tool) => tool.name === 'show_report') ? { language: ctx.language, timezone: ctx.timezone } : undefined;
    const observed = this.collectAttachments(
      stream,
      attachments,
      ctx.userId,
      thread._id,
      () => usageEvent(model, stats),
      () => {
        // here and not at the answer: a run that paused for an approval or a browser tool, failed or was stopped was billed too
        this.recordUsage(ctx.userId, model, stats);
        const run = this.runs.get(runId);
        if (run) run.finishedAt = Date.now();
        setTimeout(() => this.runs.delete(runId), REPLAY_RETENTION_MS).unref();
      },
      recap,
    );
    return toServerSentEventsResponse(observed, { abortController, ...(request.durability ? { durability: { adapter: request.durability } } : {}) });
  }

  public async runMcp(
    request: FastifyRequest,
    reply: FastifyReply,
    opts: { user: DBUser; access: Access; authorization?: string; language?: string; timezone?: string },
  ): Promise<void> {
    const settings = this.settings();
    const ctx: AssistantRunContext = {
      userId: opts.user._id,
      role: opts.user.role,
      access: opts.access,
      shared: opts.user.shared,
      language: opts.language ?? settings.language ?? instanceLanguage(),
      timezone: opts.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      sendImages: true,
      authorization: opts.authorization,
    };
    await this.mcp.handle(request, reply, ctx, settings.mcpWrites);
  }

  public async runPrompt(
    user: DBUser,
    prompt: string,
    opts: {
      timezone?: string;
      image?: ToolImage;
      instructions?: string;
      profile?: DBAssistantProfile;
      modelId?: string;
      delivery?: DBAssistantScheduleDelivery;
    },
  ): Promise<{ text: string; image?: ToolImage; attachments: Record<string, DBAssistantAttachment> }> {
    const settings = this.settings();
    const access = accessOf(user);
    if (!settings.enabled || this.status(access).state !== 'ready') throw new Error('The assistant is not ready');
    this.usage.admit(user);
    const entry = this.resolveModel(user._id, access, { modelId: opts.modelId, profileId: opts.profile?._id })!;
    await this.ensureModel(entry);
    const model = this.modelSettings(settings, entry);

    const ctx: AssistantRunContext = {
      userId: user._id,
      role: user.role,
      access,
      shared: user.shared,
      language: settings.language ?? instanceLanguage(),
      timezone: opts.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      sendImages: model.sendImages,
    };

    const disabledGroups = new Set(opts.profile?.disabledGroups ?? []);
    const available =
      entry.capabilities?.toolCalling === false
        ? []
        : this.registry
            .toolsFor(ctx.access, ctx.shared)
            .filter((tool) => !tool.needsApproval && !isBrowserTool(tool) && !isChatOnlyTool(tool) && !disabledGroups.has(toolGroup(tool)));
    const web = webSearchFor(settings, entry, disabledGroups);
    const sections = promptSections(ctx, this.promptFacts(user, access, web.state));
    const plan = this.plan(settings, entry, sections, available);
    const tools = [...applyPlan(available, plan), ...web.tools];
    const systemPrompts = [
      ...composePrompt(sections, plan),
      'This run is scheduled and unattended: nobody reads along and nobody can confirm anything. Answer completely in one go, no questions back.',
      deliveryPrompt(opts.delivery),
      ...(opts.profile?.instructions.trim() ? [opts.profile.instructions.trim()] : []),
      ...(opts.instructions ? [opts.instructions] : []),
    ];
    const parts =
      opts.image && ctx.sendImages
        ? [
            { type: 'text', content: prompt },
            { type: 'image', source: { type: 'data', value: opts.image.data, mimeType: opts.image.mimeType } },
          ]
        : [{ type: 'text', content: opts.image ? `${prompt}\n(A picture was attached but images are not sent to the model.)` : prompt }];

    const abortController = new AbortController();
    const timer = setTimeout(() => abortController.abort(), 5 * 60_000);
    let text = '';
    let afterTool = false;
    const attachments: Record<string, DBAssistantAttachment> = {};
    const stats = newStats();

    try {
      const stream = chat({
        adapter: this.chatAdapter(model, entry, ctx.language),
        threadId: randomUUID(),
        messages: [{ id: `${Date.now()}-user`, role: 'user', parts: parts as never }],
        tools,
        context: ctx,
        systemPrompts,
        agentLoopStrategy: maxIterations(settings.maxIterations + 1),
        lazyToolsConfig: { includeDescription: plan.catalogDescriptions },
        ...tuningOf(model),
        retry: MODEL_RETRY,
        middleware: [countUsage(stats), plan.skillsOnDemand ? (withSkills(skillSources()) as ChatMiddleware) : NO_MIDDLEWARE, lastRoundAnswers(settings.maxIterations)],
        abortController,
      });

      for await (const chunk of stream as AsyncIterable<StreamChunk>) {
        if (chunk.type === EventType.TEXT_MESSAGE_CONTENT) {
          // text before a tool call was a lead-in, the answer comes after the results
          if (afterTool && chunk.delta.trim()) {
            text = '';
            afterTool = false;
          }
          text += chunk.delta;
        } else if (chunk.type === EventType.RUN_ERROR) throw new Error(withProviderDetails(chunk.message, chunk));
        else if (chunk.type === EventType.RUN_FINISHED && finishReasonOf(chunk) === 'content_filter') throw new Error('The provider blocked the answer');
        else {
          if (chunk.type === EventType.TOOL_CALL_START) afterTool = true;
          collectAttachment(chunk, attachments);
        }
      }
    } finally {
      clearTimeout(timer);
      this.recordUsage(user._id, model, stats);
    }

    const image = Object.values(attachments).flatMap((entry) => entry.images)[0];
    return { text: text.trim(), image, attachments };
  }

  public async search(user: DBUser, access: Access, text: string, opts: { language?: string; timezone?: string }): Promise<AssistantSearchResult> {
    const settings = this.settings();
    if (!settings.enabled || this.status(access).state !== 'ready') throw new Error('The assistant is not ready');
    this.usage.admit(user);
    const entry = this.resolveModel(user._id, access)!;
    await this.ensureModel(entry);
    const model = this.modelSettings(settings, entry);

    const rooms = new RoomsService();
    const cameras = new CamerasService()
      .list()
      .filter((camera) => access.sees(camera._id))
      .map((camera) => ({ id: camera._id, name: camera.name, room: rooms.label(camera.roomId) ?? camera.room ?? undefined }));
    const ctx: AssistantRunContext = {
      userId: user._id,
      role: user.role,
      access,
      language: opts.language ?? settings.language ?? instanceLanguage(),
      timezone: opts.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      sendImages: false,
    };
    const abortController = new AbortController();
    const timer = setTimeout(() => abortController.abort(), SEARCH_TIMEOUT_MS);
    const stats = newStats();
    try {
      const output = await chat({
        adapter: this.baseAdapter(model, entry, 'en'),
        threadId: randomUUID(),
        systemPrompts: [searchPrompt(cameras, ctx.language === 'auto' ? 'en' : ctx.language, ctx.timezone)],
        messages: [{ role: 'user', content: text }],
        outputSchema: SEARCH_SCHEMA,
        ...contextOf(model),
        context: ctx,
        middleware: [countUsage(stats)],
        abortController,
      });
      return toSearchResult(output, cameras);
    } finally {
      clearTimeout(timer);
      this.recordUsage(user._id, model, stats);
    }
  }

  public async draftAutomation(user: DBUser, access: Access, text: string, opts: { language?: string }): Promise<AutomationDraft> {
    const settings = this.settings();
    if (!settings.enabled || this.status(access).state !== 'ready') throw new Error('The assistant is not ready');
    this.usage.admit(user);
    const entry = this.resolveModel(user._id, access)!;
    await this.ensureModel(entry);
    const model = this.modelSettings(settings, entry);

    const language = opts.language ?? settings.language ?? instanceLanguage();
    const ctx: AssistantRunContext = {
      userId: user._id,
      role: user.role,
      access,
      language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      sendImages: false,
    };
    const messages: ModelMessage[] = [{ role: 'user', content: text }];
    const abortController = new AbortController();
    const timer = setTimeout(() => abortController.abort(), DRAFT_TIMEOUT_MS);
    const stats = newStats();
    try {
      // one more round with the errors when the first draft does not validate
      for (let round = 0; ; round++) {
        const output = await chat({
          adapter: this.baseAdapter(model, entry, 'en'),
          threadId: randomUUID(),
          systemPrompts: [draftPrompt(language === 'auto' ? 'en' : language, access)],
          messages,
          outputSchema: DRAFT_SCHEMA,
          ...contextOf(model),
          context: ctx,
          middleware: [countUsage(stats)],
          abortController,
        });
        const result = toDraft(output);
        if ('draft' in result) return result.draft;
        if (round > 0) throw new Error(result.errors.join(' '));
        messages.push(
          { role: 'assistant', content: JSON.stringify(output) },
          { role: 'user', content: `Fix these problems and answer again: ${result.errors.join(' ')}` },
        );
      }
    } finally {
      clearTimeout(timer);
      this.recordUsage(user._id, model, stats);
    }
  }

  private runMiddleware(
    settings: AssistantSettings,
    runCtx: AssistantRunContext,
    threadId: string,
    incoming: (UIMessage | ModelMessage)[],
    stats: AssistantRunStats,
    maxPictures = Infinity,
    skillTools?: (messages: ModelMessage[]) => Promise<CoreTool[]>,
  ): ChatMiddleware<AssistantRunContext, typeof ASK_USER_INTERRUPT> {
    const log = this.logger;
    const userId = runCtx.userId;
    const calls = new Set<string>();
    let failure: RunErrorEvent | undefined;

    return {
      name: 'camera.ui-assistant',
      onInterruptBoundary: (ctx) => {
        if (ctx.phase !== 'beforeTools') return undefined;
        if (ctx.parentRunId && ctx.iteration === 0) return undefined;
        const pending = pendingQuestions(ctx.messages).filter((question) => !runCtx.answers?.has(question.toolCallId));
        if (!pending.length) return undefined;
        return {
          interrupts: pending.map((question) =>
            ASK_USER_INTERRUPT.interrupt({ key: question.toolCallId, reason: 'clarification', message: question.question, payload: question }),
          ),
        };
      },
      onInterruptResolution: (_ctx, resumed) => {
        for (const item of resumed.for(ASK_USER_INTERRUPT)) {
          const payload = item.request.payload as AssistantQuestion;
          runCtx.answers?.set(payload.toolCallId, item.status === 'resolved' ? String((item.response as { answer?: string }).answer ?? '') : '');
        }
        return undefined;
      },
      onConfig: async (ctx, config) => {
        const exhausted = ctx.iteration >= settings.maxIterations || stats.toolCalls >= settings.maxToolCalls;
        const providerMessages = messagesForModel(repairHistory(config.providerMessages ?? config.messages), settings.sendImages, maxPictures);
        if (exhausted && config.tools.length) return finalTurn(config, providerMessages);

        const offered = new Set(config.tools.map((tool) => tool.name));
        const named = ((await skillTools?.(config.messages)) ?? []).filter((tool) => !offered.has(tool.name));
        return { providerMessages: withNextSteps(providerMessages, offered), tools: leanTools([...config.tools, ...named] as CoreTool[]) };
      },
      onBeforeToolCall: (ctx, hook) => {
        // small models repeat the same call in one answer, each copy of the result would fill the window
        const key = `${ctx.iteration}:${hook.toolName}:${JSON.stringify(hook.args ?? {})}`;
        if (calls.has(key)) return { type: 'skip', result: DUPLICATE_CALL_RESULT };
        calls.add(key);
        stats.toolCalls += 1;
        if (stats.toolCalls > settings.maxToolCalls) {
          return { type: 'skip', result: { error: `Tool call budget of ${settings.maxToolCalls} per run is used up, answer with what you have.` } };
        }
        log.debug(`Assistant tool call ${hook.toolName} ${JSON.stringify(hook.args ?? {}).slice(0, 300)}`);
        return undefined;
      },
      onAfterToolCall: (_ctx, info) => {
        runCtx.calledTools?.push(info.toolName);
        log.debug(`Assistant tool ${info.toolName} ${info.ok ? 'ok' : 'failed'} in ${info.duration}ms`);
      },
      onUsage: countUsage(stats).onUsage,
      onFinish: async (ctx, info) => {
        log.debug(
          // prettier-ignore
          `Assistant run finished (${info.finishReason ?? 'unknown'}) after ${Date.now() - stats.startedAt}ms, ${stats.toolCalls} tool calls, ` +
          `${stats.promptTokens} prompt / ${stats.completionTokens} completion tokens in ${stats.iterations} turns`,
        );
        const ui = ctx.messages.length ? modelMessagesToUIMessages([...ctx.messages]) : [];
        await this.threads
          .saveMessages(userId, threadId, ui.length ? ui : incoming, incoming)
          .catch((error: any) => log.warn(`Assistant: could not store thread: ${error.message}`));
      },
      onChunk: (_ctx, chunk) => {
        if (chunk.type === EventType.RUN_ERROR) failure = chunk;
        stats.webSearches += searchesIn(chunk);
      },
      onError: (_ctx, info) => {
        log.warn(`Assistant run failed: ${withProviderDetails(describeError(info.error), failure)}`);
      },
    };
  }

  private async extractFacts(userId: string, turn: MemoryTurn, existing: string[]): Promise<MemoryChange> {
    const user = this.dbs.usersDB.get(userId);
    const entry = this.resolveModel(userId, accessOfUser(userId));
    await this.ensureModel(entry);
    if (!user || !entry || this.usage.usedUp(user)) return { add: [], remove: [] };
    const model = this.modelSettings(this.settings(), entry);
    if (model.contextTokens < EXTRACT_MIN_CONTEXT_TOKENS) return { add: [], remove: [] };
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), EXTRACT_TIMEOUT_MS);
    const stats = newStats();
    let text = '';
    try {
      const stream = chat({
        adapter: this.baseAdapter(model, entry, 'en'),
        threadId: randomUUID(),
        systemPrompts: [EXTRACT_PROMPT],
        messages: [
          {
            role: 'user',
            content: JSON.stringify({ existing, user: turn.user.slice(0, EXTRACT_MAX_CHARS) }),
          },
        ],
        agentLoopStrategy: maxIterations(1),
        ...contextOf(model),
        middleware: [countUsage(stats)],
        abortController: abort,
      });
      for await (const chunk of stream as AsyncIterable<StreamChunk>) {
        if (chunk.type === EventType.TEXT_MESSAGE_CONTENT) text += chunk.delta ?? '';
        else if (chunk.type === EventType.RUN_ERROR) throw new Error(withProviderDetails(chunk.message, chunk));
      }
    } finally {
      clearTimeout(timer);
      this.recordUsage(userId, model, stats);
    }
    const parsed = JSON.parse(text.replace(/^[\s\S]*?(\{)/, '$1').replace(/\}[\s\S]*$/, '}')) as Partial<MemoryChange>;
    const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : []);
    return { add: strings(parsed.add).slice(0, 3), remove: strings(parsed.remove) };
  }

  private recordUsage(owner: string, model: Pick<AssistantSettings, 'provider' | 'baseURL' | 'model' | 'price'>, stats: AssistantRunStats): void {
    if (!stats.calls.length) return;
    this.usage.record(owner, usageEvent(model, stats)).catch((error: any) => this.logger.warn(`Assistant: could not record usage: ${error.message}`));
  }

  private async storeUploads(ctx: AssistantRunContext, threadId: string, lastIndex: number): Promise<void> {
    const attachments: Record<string, DBAssistantAttachment> = {};
    for (const upload of ctx.uploads ?? []) {
      if (upload.kind !== 'image' || upload.tooLarge || upload.messageIndex !== lastIndex) continue;
      attachments[upload.key] = { images: [{ data: upload.data.toString('base64'), mimeType: upload.mimeType, caption: upload.id }], references: [] };
    }
    if (!Object.keys(attachments).length) return;
    await this.threads.addAttachments(ctx.userId, threadId, attachments).catch((error: any) => this.logger.warn(`Assistant: could not store uploads: ${error.message}`));
  }

  private async *collectAttachments(
    stream: AsyncIterable<StreamChunk>,
    attachments: Record<string, DBAssistantAttachment>,
    userId: string,
    threadId: string,
    usage: () => AssistantUsageEvent,
    done: () => void,
    recap?: { language: string; timezone: string },
  ): AsyncIterable<StreamChunk> {
    const names = new Map<string, string>();
    let summary: { toolCallId: string; card: DBAssistantCard } | undefined;
    let carded = false;
    try {
      for await (const chunk of stream) {
        collectAttachment(chunk, attachments);
        if (chunk.type === EventType.TOOL_CALL_START) names.set(chunk.toolCallId, chunk.toolCallName);
        else if (recap && chunk.type === EventType.TOOL_CALL_RESULT && names.get(chunk.toolCallId) === RECAP_TOOL) {
          // a later summary of an empty day must not replace one that had moments
          const card = recapCard(chunk.content, recap.language, recap.timezone);
          if (card) summary = { toolCallId: chunk.toolCallId, card };
        } else if (chunk.type === EventType.CUSTOM && chunk.name === ASSISTANT_CARD_EVENT) carded = true;

        if (chunk.type === EventType.RUN_FINISHED && finishReasonOf(chunk) !== 'tool_calls') {
          // many models answer a recap with a text list instead of the card, so it is built here
          if (summary && !carded) {
            const event: StreamChunk = {
              type: EventType.CUSTOM,
              name: ASSISTANT_CARD_EVENT,
              value: { toolCallId: summary.toolCallId, card: summary.card },
              timestamp: Date.now(),
            };
            collectAttachment(event, attachments);
            carded = true;
            yield event;
          }
          yield { type: EventType.CUSTOM, name: USAGE_EVENT, value: usage(), timestamp: Date.now() };
        }
        yield chunk;
      }
    } finally {
      done();
      if (Object.keys(attachments).length) {
        await this.threads
          .addAttachments(userId, threadId, attachments)
          .catch((error: any) => this.logger.warn(`Assistant: could not store attachments: ${error.message}`));
      }
    }
  }

  private promptFacts(user: DBUser, access: Access, webSearch: WebSearchState) {
    const api = inject('api');
    const rooms = new RoomsService();
    const cameras = new CamerasService()
      .list()
      .filter((camera) => access.sees(camera._id))
      .map((camera) => ({
        name: camera.name,
        room: rooms.label(camera.roomId) ?? camera.room ?? undefined,
        online: api.getCamera(camera._id)?.connected ?? false,
      }));
    const plugins = new PluginsService()
      .listPlugins()
      .filter((p) => p.worker.isRunning())
      .map((p) => p.displayName);

    return {
      instanceName: hostname(),
      userName: user.username,
      cameras,
      plugins,
      pluginToolCount: this.registry.pluginToolCount,
      external: this.registry
        .externalStatus(serversFor(this.settings().mcpServers, access))
        .filter((server) => server.state === 'connected' && server.toolCount > 0)
        .map((server) => server.name),
      extra: this.settings().systemPromptExtra,
      terminal: this.settings().terminalEnabled,
      webSearch,
    };
  }

  private externalServers(settings: DBAssistant): ExternalServer[] {
    return settings.mcpServers.map((server) => ({ ...server, plainToken: this.decryptSecret(server) }));
  }

  private decryptSecret(server: DBAssistantMcpServer): string | null {
    if (!server.token) return null;
    try {
      return decryptPassword(server.token.encrypted, server.token.iv, this.configService.SECRETS.jwtAccessKey);
    } catch {
      this.logger.warn(`Assistant: stored token for ${server.name} cannot be decrypted, enter it again`);
      return null;
    }
  }

  private pluginModel(pluginId: string, modelId?: string): DBAssistantModel | undefined {
    const settings = this.settings();
    const access = settings.plugins.find((row) => row.pluginId === pluginId);
    if (!access) return undefined;
    const models = settings.models.filter((entry) => entry.enabled);
    return models.find((entry) => entry._id === modelId) ?? models.find((entry) => entry._id === access.modelId) ?? defaultEntry(settings);
  }

  private chatAdapter(model: AssistantSettings, entry: DBAssistantModel, language = 'en'): AssistantAdapter {
    const base = withMalformedCallRetry(this.baseAdapter(model, entry, language), () => this.logger.debug(MALFORMED_CALL_LOG));
    const adapter = withEmptyTurnRetry(base, () => this.logger.debug(EMPTY_TURN_LOG));
    return withToolNameRepair(adapter, (from, to) => this.logger.debug(`Assistant: repaired tool name ${from} to ${to}`));
  }

  private modelSpec(provider: string, model: string): AssistantModelSpec | undefined {
    return this.registry.modelProvider(provider)?.models.find((candidate) => candidate.id === model);
  }

  private plan(settings: AssistantSettings, entry: DBAssistantModel, sections: PromptSections, tools: CoreTool[]): RunPlan {
    const plan = planRun(this.window(settings, entry), sections, tools);
    if (plan.compactPrompt || plan.demoted) {
      const steps = `${plan.demoted} tools behind discovery${plan.skillsOnDemand ? ', skills on demand' : ''}`;
      this.logger.debug(`Assistant: ${entry.name} holds ${plan.window} tokens, the request takes ${plan.overheadTokens} (${steps})`);
    }
    return plan;
  }

  private async route(
    model: AssistantSettings,
    entry: DBAssistantModel,
    messages: (UIMessage | ModelMessage)[],
    available: CoreTool[],
    plan: RunPlan,
    stats: AssistantRunStats,
  ): Promise<string[] | null> {
    const hidden = available.filter((tool) => !plan.eagerTools.has(tool.name) && !ROUTED_TOOLS.includes(tool.name));
    const adapter = this.baseAdapter(model, entry, 'en', ROUTE_TIMEOUT_MS);
    const inFront = available.filter(
      (tool) => tool.name === 'api_search' || (plan.eagerTools.has(tool.name) && !ROUTED_TOOLS.includes(tool.name) && !ALWAYS_EAGER.includes(tool.name)),
    );
    const picks = await routeTools({ adapter, ...contextOf(model) }, questionText(messages), hidden, inFront, [countUsage(stats)], (message) =>
      this.logger.debug(`Assistant: could not route tools for ${entry.name}: ${message}`),
    );
    if (picks?.length) this.logger.debug(`Assistant: routed ${picks.join(', ')} in front of ${entry.name}`);
    return picks;
  }

  private skillTools(
    model: AssistantSettings,
    entry: DBAssistantModel,
    messages: (UIMessage | ModelMessage)[],
    hidden: CoreTool[],
    room: number,
    stats: AssistantRunStats,
  ): (history: ModelMessage[]) => Promise<CoreTool[]> {
    const chosen = new Map<string, CoreTool[]>();

    return async (history) => {
      const named = toolsNamedBySkills(history, hidden);
      const key = named.map((tool) => tool.name).join();
      const known = chosen.get(key);
      if (known || !named.length) return known ?? [];

      let tools = named;
      if (toolTokens(named) > room) {
        const adapter = this.baseAdapter(model, entry, 'en', ROUTE_TIMEOUT_MS);
        const picks = await routeTools({ adapter, ...contextOf(model) }, questionText(messages), named, [], [countUsage(stats)], (message) =>
          this.logger.debug(`Assistant: could not pick the tools of a procedure for ${entry.name}: ${message}`),
        );
        tools = picks ? named.filter((tool) => picks.includes(tool.name)) : named.filter((_, index) => toolTokens(named.slice(0, index + 1)) <= room);
      }
      chosen.set(key, tools);
      return tools;
    };
  }

  private routesTools(entry: DBAssistantModel): boolean {
    // local models are mostly small, they keep to the right tools far better with a pick first
    return entry.toolRouting ?? this.modelSpec(entry.provider, entry.model)?.toolRouting ?? entry.provider === 'ollama';
  }

  private window(settings: AssistantSettings, entry: DBAssistantModel): number {
    const spec = this.modelSpec(entry.provider, entry.model);
    if (spec) return Math.max(MIN_CONTEXT_TOKENS, spec.contextTokens);
    return entry.contextTokens ?? defaultWindow(entry.provider, settings.contextTokens);
  }

  private async ensureModel(entry: Pick<DBAssistantModel, 'provider' | 'model'> | undefined): Promise<void> {
    if (!entry || !pluginOfProvider(entry.provider) || this.modelSpec(entry.provider, entry.model)) return;
    await this.refreshModelProviders();
  }

  private baseAdapter(model: AssistantSettings, entry: DBAssistantModel, language: string, timeoutMs?: number): AssistantAdapter {
    const provider = this.registry.modelProvider(entry.provider);
    const spec = this.modelSpec(entry.provider, entry.model);
    if (provider && spec) return this.registry.modelAdapter(provider, spec, language, timeoutMs) as unknown as AssistantAdapter;
    if (pluginOfProvider(entry.provider)) throw new Error(provider?.status?.message ?? `The plugin behind the model ${entry.name || entry.model} is not running`);
    return createAdapter(model, this.decryptKey(entry));
  }

  private modelSettings(settings: AssistantSettings, entry: DBAssistantModel): AssistantSettings {
    return {
      ...settings,
      provider: entry.provider,
      baseURL: entry.baseURL,
      apiKey: entry.apiKey,
      model: entry.model,
      price: entry.price,
      sendImages: sendsImages(entry),
      contextTokens: this.window(settings, entry),
    };
  }

  private askSlot(pluginId: string): Promise<() => void> {
    const slot = this.askSlots.get(pluginId) ?? { active: 0, waiters: [] };
    this.askSlots.set(pluginId, slot);
    const release = (): void => {
      slot.active -= 1;
      slot.waiters.shift()?.();
    };
    if (slot.active < ASK_CONCURRENCY) {
      slot.active += 1;
      return Promise.resolve(release);
    }
    return new Promise((resolve) => {
      slot.waiters.push(() => {
        slot.active += 1;
        resolve(release);
      });
    });
  }

  private decryptKey(entry: Pick<DBAssistantModel, 'apiKey'>): string | null {
    if (!entry.apiKey) return null;
    try {
      return decryptPassword(entry.apiKey.encrypted, entry.apiKey.iv, this.configService.SECRETS.jwtAccessKey);
    } catch {
      this.logger.warn('Assistant: stored API key cannot be decrypted, enter it again');
      return null;
    }
  }

  private async drain(stream: AsyncIterable<StreamChunk>): Promise<void> {
    for await (const chunk of stream) {
      if (chunk.type === EventType.RUN_ERROR) throw new Error(withProviderDetails(chunk.message, chunk));
    }
  }
}

function finalTurn(config: ChatMiddlewareConfig, providerMessages: ModelMessage[]): Partial<ChatMiddlewareConfig> {
  return { providerMessages: flattenToolHistory(providerMessages), tools: [], systemPrompts: [...config.systemPrompts, FINAL_TURN_PROMPT] };
}

function lastRoundAnswers(rounds: number): ChatMiddleware {
  return {
    name: 'camera.ui-last-round',
    onConfig: (ctx, config) => (ctx.iteration >= rounds && config.tools.length ? finalTurn(config, config.providerMessages ?? config.messages) : undefined),
  };
}

function finishReasonOf(chunk: StreamChunk): string | undefined {
  return (chunk as { metadata?: { tanstack?: { finishReason?: string } } }).metadata?.tanstack?.finishReason;
}

function tuningOf(model: AssistantSettings): { reasoning?: never; modelOptions?: never; wrapFetch?: FetchWrapper } {
  return reasoningFor(model) as { reasoning?: never; modelOptions?: never; wrapFetch?: FetchWrapper };
}

function contextOf(model: AssistantSettings): { modelOptions?: never } {
  return contextFor(model) as { modelOptions?: never };
}

function countUsage(stats: AssistantRunStats): Pick<Required<ChatMiddleware>, 'name' | 'onUsage' | 'onChunk'> {
  return {
    name: 'camera.ui-usage',
    onChunk: (_ctx, chunk) => {
      stats.webSearches += searchesIn(chunk);
    },
    onUsage: (_ctx, usage) => {
      const promptTokens = usage.promptTokens ?? 0;
      const reasoningTokens = usage.completionTokensDetails?.reasoningTokens ?? 0;
      let completionTokens = usage.completionTokens ?? 0;
      // xai reports reasoning apart from the answer and bills it as output
      if (usage.totalTokens === promptTokens + completionTokens + reasoningTokens) completionTokens += reasoningTokens;
      const call = {
        promptTokens,
        completionTokens,
        cachedTokens: usage.promptTokensDetails?.cachedTokens ?? 0,
        cacheWriteTokens: usage.promptTokensDetails?.cacheWriteTokens ?? 0,
        reasoningTokens,
      };
      stats.iterations += 1;
      stats.promptTokens += call.promptTokens;
      stats.completionTokens += call.completionTokens;
      stats.cachedTokens += call.cachedTokens;
      stats.cacheWriteTokens += call.cacheWriteTokens;
      stats.reasoningTokens += call.reasoningTokens;
      stats.calls.push(call);
    },
  };
}

function newStats(): AssistantRunStats {
  return {
    startedAt: Date.now(),
    promptTokens: 0,
    completionTokens: 0,
    cachedTokens: 0,
    cacheWriteTokens: 0,
    reasoningTokens: 0,
    iterations: 0,
    toolCalls: 0,
    webSearches: 0,
    calls: [],
  };
}

function webSearchFor(
  settings: Pick<DBAssistant, 'webSearchEnabled'>,
  entry: DBAssistantModel,
  disabledGroups: ReadonlySet<string>,
): { state: WebSearchState; tools: CoreTool[] } {
  const tool = entry.capabilities?.toolCalling === false || disabledGroups.has(WEB_GROUP) ? null : webSearchTool(entry.provider);
  if (!tool) return { state: 'none', tools: [] };
  return settings.webSearchEnabled ? { state: 'on', tools: [tool as CoreTool] } : { state: 'off', tools: [] };
}

function searchesIn(chunk: StreamChunk): number {
  if (chunk.type !== EventType.TOOL_CALL_START) return 0;
  const metadata = getProviderExecutedMetadata(chunk);
  if (!metadata) return 0;
  // gemini runs several queries under one call and bills each
  const queries = (metadata.gemini as { groundingMetadata?: { webSearchQueries?: unknown[] } } | undefined)?.groundingMetadata?.webSearchQueries;
  return Math.max(queries?.length ?? 0, 1);
}

function usageEvent(settings: Pick<AssistantSettings, 'provider' | 'baseURL' | 'model' | 'price'>, stats: AssistantRunStats): AssistantUsageEvent {
  const { startedAt, calls, ...totals } = stats;
  return {
    ...totals,
    durationMs: Date.now() - startedAt,
    provider: settings.provider,
    model: settings.model,
    costUsd: estimateCost(settings, calls, stats.webSearches),
  };
}

function attachmentOf(attachments: Record<string, DBAssistantAttachment>, key: string): DBAssistantAttachment {
  if (!Object.hasOwn(attachments, key)) {
    Object.defineProperty(attachments, key, { value: { images: [], references: [] }, enumerable: true, writable: true, configurable: true });
  }
  return attachments[key];
}

function collectAttachment(chunk: StreamChunk, attachments: Record<string, DBAssistantAttachment>): void {
  if (chunk.type === EventType.CUSTOM) {
    const value = chunk.value as { toolCallId?: string | null; data?: string; mimeType?: string; caption?: string | null; kind?: string; id?: string } | undefined;
    const key = value?.toolCallId;
    if (!key) return;
    const entry = attachmentOf(attachments, key);
    if (chunk.name === 'assistant.setting' && typeof (value as { setting?: unknown }).setting === 'string') {
      (entry.settings ??= []).push((value as { setting: string }).setting);
    } else if (chunk.name === 'assistant.notice' && typeof (value as { notice?: { model?: unknown } }).notice?.model === 'string') {
      (entry.notices ??= []).push((value as { notice: DBAssistantAttachmentNotice }).notice);
    } else if (chunk.name === 'assistant.card' && value && typeof (value as { card?: unknown }).card === 'object') {
      (entry.cards ??= []).push((value as { card: DBAssistantCard }).card);
    } else if (chunk.name === 'assistant.image' && typeof value.data === 'string') {
      entry.images.push({ data: value.data, mimeType: value.mimeType ?? 'image/jpeg', caption: value.caption ?? undefined });
    } else if (chunk.name === 'assistant.reference' && typeof value.id === 'string' && REFERENCE_KINDS.has(value.kind ?? '')) {
      const reference = value as {
        kind: DBAssistantAttachmentReference['kind'];
        id: string;
        label?: string | null;
        cameraId?: string | null;
        timestamp?: number | null;
        url?: string | null;
      };
      entry.references.push({
        kind: reference.kind,
        id: reference.id,
        label: reference.label ?? undefined,
        cameraId: reference.cameraId ?? undefined,
        timestamp: reference.timestamp ?? undefined,
        url: reference.url ?? undefined,
      });
    }
  } else if (chunk.type === EventType.TOOL_CALL_RESULT) {
    const images = imageParts(chunk.content);
    if (!images.length || !chunk.toolCallId) return;
    const entry = attachmentOf(attachments, chunk.toolCallId);
    if (!entry.images.length) entry.images.push(...images);
  }
}

function imageParts(content: unknown): ToolImage[] {
  const parts = contentParts(content);
  if (!parts) return [];
  const images: ToolImage[] = [];
  for (const part of parts as { type?: string; source?: { type?: string; value?: string; mimeType?: string } }[]) {
    if (part?.type === 'image' && part.source?.type === 'data' && part.source.value) {
      images.push({ data: part.source.value, mimeType: part.source.mimeType ?? 'image/jpeg' });
    }
  }
  return images;
}

function applyPlan(tools: CoreTool[], plan: RunPlan): CoreTool[] {
  return tools.map((tool) => {
    const lazy = !plan.eagerTools.has(tool.name);
    return lazy === Boolean(tool.lazy) ? tool : { ...tool, lazy };
  });
}

function fetchedThisTurn(messages: (UIMessage | ModelMessage)[]): Set<string> {
  const history = convertMessagesToModelMessages(messages);
  const asked = history.findLastIndex((message) => message.role === 'user');
  const names = new Set<string>();
  for (const call of history.slice(asked + 1).flatMap((message) => message.toolCalls ?? [])) {
    if (call.function.name !== DISCOVERY_TOOL_NAME) names.add(call.function.name);
    else for (const name of discoveredNames(call.function.arguments)) names.add(name);
  }
  return names;
}

function discoveredNames(args: string): string[] {
  try {
    const names: unknown = JSON.parse(args || '{}').toolNames;
    return Array.isArray(names) ? names.filter((name) => typeof name === 'string') : [];
  } catch {
    return [];
  }
}

function pictureLimit(contextBudget: number): number {
  return Math.max(1, Math.floor(contextBudget / 2 / PICTURE_TOKENS));
}

function toolResultTokens(contextBudget: number): number {
  return Math.max(MIN_TOOL_RESULT_TOKENS, Math.floor(contextBudget / TOOL_RESULT_SHARE));
}

function modelsFor(models: DBAssistantModel[], access?: Access): DBAssistantModel[] {
  return managesAssistant(access) ? models : models.filter((entry) => entry.userAccess !== false);
}

function serversFor(servers: DBAssistantMcpServer[], access?: Access): DBAssistantMcpServer[] {
  return managesAssistant(access) ? servers : servers.filter((server) => server.userAccess);
}

function managesAssistant(access?: Access): boolean {
  return !access || access.can('assistant_settings:read');
}

function isClientToolInterrupt(payload: unknown): boolean {
  const reason = (payload as { reason?: unknown } | undefined)?.reason;
  return typeof reason === 'string' && reason.includes('client_tool');
}

function defaultEntry(record: Pick<DBAssistant, 'models' | 'defaultModelId'>): DBAssistantModel | undefined {
  const models = record.models.filter((entry) => entry.enabled);
  return models.find((entry) => entry._id === record.defaultModelId) ?? models[0];
}

function entryConfigured(entry: DBAssistantModel): boolean {
  return entry.model.trim().length > 0 && (!providerNeedsKey(entry.provider) || entry.apiKey !== null);
}

function sendsImages(entry: DBAssistantModel): boolean {
  return entry.sendImages && entry.capabilities?.vision !== false;
}

function repeatsStored(stored: readonly unknown[] | undefined, incoming: readonly unknown[]): boolean {
  if (!stored?.length || !incoming.length) return false;
  const known = new Set(stored.map(messageId));
  return incoming.every((message) => {
    const id = messageId(message);
    return id !== undefined && known.has(id);
  });
}

function messageId(message: unknown): string | undefined {
  const id = (message as { id?: unknown } | null)?.id;
  return typeof id === 'string' ? id : undefined;
}

function pickString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    const cause = error.cause instanceof Error ? error.cause.message : typeof error.cause === 'string' ? error.cause : undefined;
    return cause && !error.message.includes(cause) ? `${error.message} (${cause})` : error.message;
  }
  if (typeof error === 'string') return error;
  return 'Unknown error';
}

function withProviderDetails(message: string, failure: RunErrorEvent | undefined): string {
  // chat() moves both into metadata, a middleware sees them still on the event
  const errorType = failure?.metadata?.tanstack?.errorType ?? failure?.errorType;
  const requestId = failure?.metadata?.tanstack?.requestId ?? failure?.requestId;
  const details = [errorType, requestId && `request ${requestId}`].filter(Boolean);
  return details.length ? `${message} (${details.join(', ')})` : message;
}
