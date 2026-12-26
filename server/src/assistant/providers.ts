import { createAnthropicChat } from '@tanstack/ai-anthropic';
import { webSearchTool as anthropicWebSearch } from '@tanstack/ai-anthropic/tools';
import { createGeminiChat } from '@tanstack/ai-gemini';
import { googleSearchTool } from '@tanstack/ai-gemini/tools';
import { createOllamaChat } from '@tanstack/ai-ollama';
import { createOpenaiChat } from '@tanstack/ai-openai';
import { openaiCompatibleText } from '@tanstack/ai-openai/compatible';
import { webSearchTool as openaiWebSearch } from '@tanstack/ai-openai/tools';
import { createOpenRouterText } from '@tanstack/ai-openrouter';
import { webSearchTool as openrouterWebSearch } from '@tanstack/ai-openrouter/tools';

import { dropEarlierThinking } from './history.js';
import { isMistral, mistralFetch } from './mistral.js';
import { wrapChatStream } from './retry.js';

import type { StreamChunk, Tool } from '@tanstack/ai';
import type { DBAssistantBuiltinProvider, DBAssistantModel, DBAssistantProvider } from '../api/database/types.js';

export type AssistantAdapter = ReturnType<typeof createOllamaChat>;

const DEFAULT_BASE_URLS: Record<DBAssistantBuiltinProvider, string | null> = {
  ollama: 'http://127.0.0.1:11434',
  'openai-compatible': 'http://127.0.0.1:1234/v1',
  openai: null,
  anthropic: null,
  gemini: null,
  openrouter: null,
};

const MODELS_TIMEOUT_MS = 10_000;

const SEARCHES_PER_CALL = 5;

const SEARCH_RESULTS_PER_CALL = 15;

const OPENROUTER_RETRY = {
  retryCodes: ['429', '5XX'],
  retryConfig: {
    strategy: 'backoff' as const,
    backoff: { initialInterval: 1_000, maxInterval: 10_000, exponent: 2, maxElapsedTime: 30_000 },
    retryConnectionErrors: true,
  },
};

export function defaultBaseURL(provider: DBAssistantProvider): string | null {
  return DEFAULT_BASE_URLS[provider as DBAssistantBuiltinProvider] ?? null;
}

export function providerNeedsKey(provider: DBAssistantProvider): boolean {
  return provider === 'openai' || provider === 'anthropic' || provider === 'gemini' || provider === 'openrouter';
}

export function webSearchTool(provider: DBAssistantProvider): Tool | null {
  switch (provider) {
    case 'anthropic':
      return anthropicWebSearch({ type: 'web_search_20250305', name: 'web_search', max_uses: SEARCHES_PER_CALL });
    case 'openai':
      return openaiWebSearch({ type: 'web_search' });
    case 'gemini':
      return googleSearchTool();
    case 'openrouter':
      return openrouterWebSearch({ maxTotalResults: SEARCH_RESULTS_PER_CALL });
    default:
      return null;
  }
}

export function createAdapter(settings: Pick<DBAssistantModel, 'provider' | 'baseURL' | 'model'>, apiKey: string | null): AssistantAdapter {
  const baseURL = nonEmpty(settings.baseURL) ?? defaultBaseURL(settings.provider) ?? undefined;
  const key = apiKey ?? '';

  switch (settings.provider) {
    case 'ollama':
      return createOllamaChat(settings.model, { baseURL });
    case 'openai-compatible':
      return replayTurnThinking(
        openaiCompatibleText(settings.model, {
          baseURL: baseURL!,
          apiKey: key || 'none',
          api: 'chat-completions',
          replayReasoningAs: 'reasoning_content',
          fetch: isMistral(baseURL!) ? mistralFetch : undefined,
        }) as unknown as AssistantAdapter,
      );
    case 'openai':
      return createOpenaiChat(settings.model as never, key, baseURL ? { baseURL } : undefined) as unknown as AssistantAdapter;
    case 'anthropic':
      return createAnthropicChat(settings.model as never, key, baseURL ? { baseURL } : undefined) as unknown as AssistantAdapter;
    case 'gemini':
      return createGeminiChat(settings.model as never, key, baseURL ? { baseURL } : undefined) as unknown as AssistantAdapter;
    case 'openrouter':
      return createOpenRouterText(settings.model as never, key, OPENROUTER_RETRY) as unknown as AssistantAdapter;
    default:
      throw new Error(`No adapter for the provider ${settings.provider}`);
  }
}

export async function listModels(settings: Pick<DBAssistantModel, 'provider' | 'baseURL'>, apiKey: string | null): Promise<string[]> {
  const baseURL = (nonEmpty(settings.baseURL) ?? defaultBaseURL(settings.provider) ?? '').replace(/\/+$/, '');

  switch (settings.provider) {
    case 'ollama': {
      const data = await fetchJson<{ models?: { name: string }[] }>(`${baseURL}/api/tags`);
      return (data.models ?? []).map((m) => m.name);
    }
    case 'openai-compatible': {
      const data = await fetchJson<{ data?: { id: string }[] }>(`${baseURL}/models`, { headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {} });
      return (data.data ?? []).map((m) => m.id);
    }
    case 'openai': {
      const data = await fetchJson<{ data?: { id: string }[] }>(`${baseURL || 'https://api.openai.com/v1'}/models`, {
        headers: { Authorization: `Bearer ${apiKey ?? ''}` },
      });
      return (data.data ?? []).map((m) => m.id).filter((id) => /^(ft:)?(gpt|o\d|chatgpt)/.test(id));
    }
    case 'anthropic': {
      const data = await fetchJson<{ data?: { id: string }[] }>(`${baseURL || 'https://api.anthropic.com'}/v1/models?limit=100`, {
        headers: { 'x-api-key': apiKey ?? '', 'anthropic-version': '2023-06-01' },
      });
      return (data.data ?? []).map((m) => m.id);
    }
    case 'gemini': {
      const data = await fetchJson<{ models?: { name: string; supportedGenerationMethods?: string[] }[] }>(
        `${baseURL || 'https://generativelanguage.googleapis.com'}/v1beta/models?pageSize=200&key=${encodeURIComponent(apiKey ?? '')}`,
      );
      return (data.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace(/^models\//, ''));
    }
    case 'openrouter': {
      const data = await fetchJson<{ data?: { id: string }[] }>('https://openrouter.ai/api/v1/models', { headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {} });
      return (data.data ?? []).map((m) => m.id);
    }
    default:
      throw new Error(`No model list for the provider ${settings.provider}`);
  }
}

export function listsModel(provider: DBAssistantProvider, offered: string[], model: string): boolean {
  if (offered.includes(model)) return true;
  // ollama lists a model without a tag as name:latest, anthropic lists the dated id behind an alias
  if (provider === 'ollama') return !model.includes(':') && offered.includes(`${model}:latest`);
  if (provider === 'anthropic') return offered.some((id) => id.startsWith(`${model}-`) && /^\d{8}$/.test(id.slice(model.length + 1)));
  if (provider === 'gemini') return offered.includes(model.replace(/^models\//, ''));
  return false;
}

export async function ollamaCapabilities(baseURL: string | null, model: string): Promise<string[] | undefined> {
  const base = (nonEmpty(baseURL) ?? DEFAULT_BASE_URLS.ollama!).replace(/\/+$/, '');
  const data = await fetchJson<{ capabilities?: string[] }>(`${base}/api/show`, { method: 'POST', body: JSON.stringify({ model }) });
  return data.capabilities;
}

function replayTurnThinking(adapter: AssistantAdapter): AssistantAdapter {
  // eslint-disable-next-line @stylistic/generator-star-spacing
  async function* chatStream(options: Parameters<AssistantAdapter['chatStream']>[0]): AsyncGenerator<StreamChunk> {
    yield* adapter.chatStream({ ...options, messages: dropEarlierThinking(options.messages) }) as AsyncIterable<StreamChunk>;
  }

  return wrapChatStream(adapter, chatStream);
}

function nonEmpty(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed;
}

async function fetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(MODELS_TIMEOUT_MS) });
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`);
  }
  return (await response.json()) as T;
}
