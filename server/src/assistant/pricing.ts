import type { DBAssistantModel, DBAssistantProvider } from '../api/database/types.js';

export interface AssistantUsageTotals {
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  cacheWriteTokens: number;
  reasoningTokens: number;
}

type PricedModel = Pick<DBAssistantModel, 'provider' | 'model'> & Partial<Pick<DBAssistantModel, 'baseURL' | 'price'>>;

type PriceSource = DBAssistantProvider | 'mistral' | 'deepseek' | 'xai' | 'groq' | 'zai' | 'qwen' | 'kimi';

type Price = [input: number, cached: number | null, output: number, cacheWrite?: number];

const PRICES: Partial<Record<PriceSource, Record<string, Price>>> = {
  anthropic: {
    'claude-mythos-5-2': [8, 0.2, 40],
    'claude-mythos-5-1': [10, 0.25, 50],
    'claude-mythos-5': [10, 1, 50],
    'claude-fable-5-2': [8, 0.2, 40],
    'claude-fable-5-1': [10, 0.25, 50],
    'claude-fable-5': [10, 1, 50],
    'claude-opus-5-6': [4, 0.2, 20],
    'claude-opus-5-5': [4, 0.2, 20],
    'claude-opus-5': [5, 0.5, 25],
    'claude-sonnet-5-6': [2, 0.1, 10],
    'claude-sonnet-5-5': [2, 0.1, 10],
    'claude-sonnet-5': [2, 0.2, 10],
    'claude-opus-4-8': [5, 0.5, 25],
    'claude-opus-4-7': [5, 0.5, 25],
    'claude-opus-4-6': [5, 0.5, 25],
    'claude-opus-4-5': [5, 0.5, 25],
    'claude-sonnet-4-6': [3, 0.3, 15],
    'claude-haiku-5-5': [0.1, 0.01, 0.5],
    'claude-haiku-4-5': [1, 0.1, 5],
  },
  openai: {
    'gpt-6.3-astra': [8, 0.4, 40],
    'gpt-6.2-astra': [8, 0.4, 40],
    'gpt-6.2-sol': [2, 0.1, 10],
    'gpt-6.1-sol': [2, 0.1, 10],
    'gpt-6.1-terra': [1, 0.05, 5],
    'gpt-6-astra': [10, 1, 50],
    'gpt-6-sol': [2, 0.2, 10],
    'gpt-6-luna': [0.1, 0.01, 0.5],
    'gpt-6-rosalind': [10, 1, 50],
    'gpt-6.2-cyber': [40, 2, 200],
    'gpt-6-cyber': [20, 2, 100],
    'gpt-5.6-sol': [5, 0.5, 30],
    'gpt-5.6-terra': [2, 0.2, 12],
    'gpt-5.6-luna': [0.2, 0.02, 1.2],
    'gpt-5.6-cyber': [12.5, 1.25, 75],
    'gpt-5.5-cyber-preview': [12.5, 1.25, 75],
    'gpt-5.5-pro': [30, null, 180],
    'gpt-5.5': [5, 0.5, 30],
    'gpt-5.4-pro': [30, null, 180],
    'gpt-5.4-mini': [0.75, 0.075, 4.5],
    'gpt-5.4-nano': [0.2, 0.02, 1.25],
    'gpt-5.4': [2.5, 0.25, 15],
    'gpt-5.3-codex': [1.75, 0.175, 14],
    'gpt-5.2-pro': [21, null, 168],
    'gpt-5.2': [1.75, 0.175, 14],
    'gpt-5.1': [1.25, 0.125, 10],
    'gpt-5-search-api': [1.25, 0.125, 10],
    'gpt-rosalind-research': [5, 0.5, 25],
    'gpt-rosalind-discovery': [5, 0.5, 25],
    'gpt-chat-latest': [5, 0.5, 30],
    'chat-latest': [5, 0.5, 30],
    'gpt-4.1-mini': [0.4, 0.1, 1.6],
    'gpt-4.1': [2, 0.5, 8],
    'gpt-4o-mini': [0.15, 0.075, 0.6],
    'gpt-4o': [2.5, 1.25, 10],
  },
  gemini: {
    'gemini-4-carbon': [4, 0.2, 20],
    // google answers it with gemini-4-carbon
    'gemini-4-argon': [4, 0.2, 20],
    'gemini-4-neon': [3, 0.15, 15],
    'gemini-helium': [1.5, 0.075, 7.5],
    'gemini-4-hydrogen': [1.5, 0.075, 7.5],
    'gemini-3.8-flash': [1.5, 0.15, 7.5],
    'gemini-3.7-flash': [1.5, 0.15, 7.5],
    'gemini-3.6-flash': [1.5, 0.15, 7.5],
    'gemini-3.5-flash-lite': [0.3, 0.03, 2.5],
    // google answers it with gemini-3.6-flash
    'gemini-3.5-flash': [1.5, 0.15, 7.5],
    'gemini-3.1-pro': [2, 0.2, 12],
    'gemini-3.1-flash-lite': [0.25, 0.025, 1.5],
    'gemini-3-flash': [0.5, 0.05, 3],
    'gemini-omni-1.2-flash': [1.5, null, 9],
    'gemini-omni-1.1-flash': [1.5, null, 9],
    // google answers it with gemini-3.8-flash
    'gemini-2.5-pro': [1.5, 0.15, 7.5],
    'gemini-2.5-flash-lite': [0.1, 0.01, 0.4],
    'gemini-2.5-flash': [0.3, 0.03, 2.5],
  },
  mistral: {
    'mistral-large': [0.7, 0.07, 2.1],
    'mistral-large-4': [0.7, 0.07, 2.1],
    'mistral-large-4-0': [0.7, 0.07, 2.1],
    'mistral-5-flash': [0.21, 0.025, 0.6],
    'mistral-5-0-flash': [0.21, 0.025, 0.6],
    'mistral-5-nano': [0.105, 0.0125, 0.3],
    'mistral-5-0-nano': [0.105, 0.0125, 0.3],
    'mistral-small': [0.15, null, 0.6],
    'mistral-small-2603': [0.15, null, 0.6],
    'ministral-14b': [0.2, null, 0.2],
    'ministral-14b-2512': [0.2, null, 0.2],
    'ministral-8b': [0.15, null, 0.15],
    'ministral-8b-2512': [0.15, null, 0.15],
    'ministral-3b': [0.1, null, 0.1],
    'ministral-3b-2512': [0.1, null, 0.1],
    'zai-glm-5-4': [1.4, 0.18, 4.4],
    'zai-glm-5-3': [1.4, 0.14, 4.4],
    'zai-glm-5-3-flash': [0.15, 0.03, 0.5],
    'deepseek-v4-1-flash-1017': [0.3, 0.007, 1.2],
  },
  deepseek: {
    'deepseek-flash': [0.3, 0.006, 1.2],
    'deepseek-v4-flash': [0.3, 0.006, 1.2],
    'deepseek-v4-pro': [1.32, 0.044, 3.96],
  },
  xai: {
    // half the list price until the beta ends
    'grok-5-beta': [1, 0.1, 3],
    'grok-4.7': [2, 0.5, 6],
    'grok-4.6': [2, 0.5, 6],
    'grok-4.5': [2, 0.3, 6],
    'grok-4.3': [1.25, 0.2, 2.5],
    'grok-4.20-0309-reasoning': [1.25, 0.2, 2.5],
    'grok-4.20-0309-non-reasoning': [1.25, 0.2, 2.5],
    'grok-4.20-multi-agent-0309': [1.25, 0.2, 2.5],
  },
  groq: {
    'openai/gpt-oss-120b': [0.33, 0.17, 0.71],
    'openai/gpt-oss-20b': [0.17, 0.09, 0.36],
    'qwen/qwen3.8-27b': [0.8, null, 4],
  },
  zai: {
    'glm-5.4': [1.4, 0.26, 4.4],
    'glm-5.3': [1.4, 0.26, 4.4],
    'glm-5.3-flash': [0.15, 0.03, 0.5],
    'glm-5.3-flashx': [0.37, 0.075, 1.25],
    'glm-5.2': [1.4, 0.26, 4.4],
    'glm-5.1': [1.4, 0.26, 4.4],
    'glm-5': [1, 0.2, 3.2],
    'glm-4.7': [0.6, 0.11, 2.2],
    'glm-4.6': [0.6, 0.11, 2.2],
  },
  qwen: {
    'qwen4-max': [1.5, 0.15, 4.5],
    'qwen4-35b-a3b': [0.06, null, 0.36],
    'qwen3.8-max': [2, 0.25, 6],
    'qwen3.8-flash': [0.15, 0.016, 0.47],
    'qwen3.8-27b': [0.5, null, 3],
    'qwen3.7-max': [2.5, 0.5, 7.5],
    'qwen3.7-plus': [0.4, 0.08, 1.6],
    'qwen3.6-plus': [0.5, 0.05, 3],
    'qwen3.6-flash': [0.25, 0.025, 1.5],
  },
  kimi: {
    'kimi-k3.2-flash': [0.3, 0.006, 1.2],
    'kimi-k3.1-pro': [2, 0.2, 10],
    'kimi-k3.1-pro-highspeed': [4, 0.2, 20],
    'kimi-k3': [3, 0.3, 15],
  },
  // cloud models only, without the cloud tag
  ollama: {
    beam: [0.125, 0.015, 0.4],
    'deepseek-v4.1-flash': [0.3, 0.006, 1.2],
    'deepseek-v4-pro': [1.32, 0.044, 3.96],
    ergo: [1.1, 0.033, 3.3],
    gemma4: [0.14, 0.05, 0.4],
    'glm-5.4': [1.4, 0.26, 4.4],
    'glm-5.3': [1.4, 0.26, 4.4],
    'glm-5.3-flash': [0.15, 0.03, 0.5],
    'glm-5.2': [1.4, 0.26, 4.4],
    'gpt-oss:120b': [0.15, 0.014, 0.6],
    'gpt-oss:20b': [0.07, 0.035, 0.3],
    hy4: [0.834, 0.042, 2.501],
    'inkling-2-small': [0.3, 0.03, 1],
    'kimi-k3.2-flash': [0.3, 0.006, 1.2],
    'kimi-k3.1-pro': [2, 0.2, 10],
    'kimi-k3': [3, 0.3, 15],
    'kimi-k2.7-code': [0.95, 0.19, 4],
    'kimi-k2.6': [0.95, 0.16, 4],
    'mimo-v2.6-flash': [0.14, 0.0028, 0.28],
    'mimo-v2.6-pro': [0.435, 0.0036, 0.87],
    'minimax-m3.1-flash': [0.15, 0.015, 0.6],
    'minimax-m3': [0.6, 0.12, 2.4],
    'mistral-large-4': [0.7, 0.07, 2.1],
    'muse-spark-open': [1.25, 0.15, 4.25],
    'nemotron-3.5-super': [0.19, 0.025, 0.63],
    'nemotron-3-super': [0.015, 0.015, 0.6],
    'nemotron-3-ultra': [0.1, 0.1, 3],
  },
};

const LONG_PROMPT: Partial<Record<PriceSource, Record<string, { above: number; price: Price }>>> = {
  anthropic: {
    'claude-haiku-5-5': { above: 100_000, price: [0.5, 0.05, 2.5] },
  },
  openai: {
    'gpt-6.3-astra': { above: 272_000, price: [16, 0.8, 60] },
    'gpt-6.2-astra': { above: 272_000, price: [16, 0.8, 60] },
    'gpt-6.2-sol': { above: 272_000, price: [4, 0.2, 15] },
    'gpt-6.1-sol': { above: 272_000, price: [4, 0.2, 15] },
    'gpt-6.1-terra': { above: 272_000, price: [2, 0.1, 7.5] },
    'gpt-6-astra': { above: 272_000, price: [20, 2, 75] },
    'gpt-6-sol': { above: 272_000, price: [4, 0.4, 15] },
    'gpt-6-luna': { above: 272_000, price: [0.2, 0.02, 0.75] },
    'gpt-6-rosalind': { above: 272_000, price: [20, 2, 75] },
    'gpt-6.2-cyber': { above: 272_000, price: [80, 4, 300] },
    'gpt-6-cyber': { above: 272_000, price: [40, 4, 150] },
    'gpt-5.6-sol': { above: 272_000, price: [10, 1, 45] },
    'gpt-5.6-terra': { above: 272_000, price: [4, 0.4, 18] },
    'gpt-5.6-luna': { above: 272_000, price: [0.4, 0.04, 1.8] },
    'gpt-5.5-pro': { above: 272_000, price: [60, null, 270] },
    'gpt-5.5': { above: 272_000, price: [10, 1, 45] },
    'gpt-5.4-pro': { above: 272_000, price: [60, null, 270] },
    'gpt-5.4': { above: 272_000, price: [5, 0.5, 22.5] },
  },
  gemini: {
    'gemini-3.1-pro': { above: 200_000, price: [4, 0.4, 18] },
  },
  xai: {
    'grok-5-beta': { above: 255_999, price: [2, 0.2, 6] },
    'grok-4.7': { above: 199_999, price: [4, 1, 12] },
    'grok-4.6': { above: 199_999, price: [4, 1, 12] },
    'grok-4.5': { above: 199_999, price: [4, 0.6, 12] },
    'grok-4.3': { above: 199_999, price: [2.5, 0.4, 5] },
    'grok-4.20-0309-reasoning': { above: 199_999, price: [2.5, 0.4, 5] },
    'grok-4.20-0309-non-reasoning': { above: 199_999, price: [2.5, 0.4, 5] },
    'grok-4.20-multi-agent-0309': { above: 199_999, price: [2.5, 0.4, 5] },
  },
  qwen: {
    'qwen3.7-plus': { above: 256_000, price: [1.2, 0.24, 4.8] },
    'qwen3.6-plus': { above: 256_000, price: [2, 0.2, 6] },
    'qwen3.6-flash': { above: 256_000, price: [1, 0.1, 4] },
  },
};

// oldest step first
const RAISED: Partial<Record<PriceSource, Record<string, { from: number; price: Price }[]>>> = {
  gemini: {
    // from then on google bills uncached input as a cache write
    'gemini-4-carbon': [{ from: Date.UTC(2027, 0, 12), price: [5, 0.2, 20] }],
    'gemini-4-argon': [{ from: Date.UTC(2027, 0, 12), price: [5, 0.2, 20] }],
    'gemini-4-neon': [{ from: Date.UTC(2027, 0, 12), price: [3.75, 0.15, 15] }],
    'gemini-4-hydrogen': [{ from: Date.UTC(2027, 0, 12), price: [1.875, 0.075, 7.5] }],
    'gemini-helium': [{ from: Date.UTC(2027, 0, 12), price: [1.875, 0.075, 7.5] }],
  },
};

// half price outside these utc hours and on weekends
const PEAK_HOURS: Partial<Record<PriceSource, { models: RegExp; hours: [from: number, to: number][] }>> = {
  deepseek: {
    models: /^deepseek-/,
    hours: [
      [1, 4],
      [6, 10],
    ],
  },
  ollama: { models: /^deepseek-/, hours: [[12, 18]] },
};

const COMPATIBLE_HOSTS: [host: string, source: PriceSource][] = [
  ['mistral.ai', 'mistral'],
  ['deepseek.com', 'deepseek'],
  ['x.ai', 'xai'],
  ['grok.com', 'xai'],
  ['groq.com', 'groq'],
  ['z.ai', 'zai'],
  ['moonshot.ai', 'kimi'],
  ['dashscope-intl.aliyuncs.com', 'qwen'],
  // other regions have other prices
  ['ap-southeast-1.maas.aliyuncs.com', 'qwen'],
  ['ollama.com', 'ollama'],
  ['openai.com', 'openai'],
  ['anthropic.com', 'anthropic'],
  ['generativelanguage.googleapis.com', 'gemini'],
  ['openrouter.ai', 'openrouter'],
];

const OLLAMA_CLOUD_TAG = /[:-]cloud$/;

const CACHE_WRITE_FACTOR = 1.25;
const OPENAI_PAID_WRITES = /^gpt-(?:5\.6|[6-9])/;

const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';
const OPENROUTER_TTL_MS = 6 * 60 * 60_000;

let openrouterPrices: { at: number; prices: Record<string, Price> } | undefined;
let openrouterLoading: Promise<void> | undefined;

export function estimateCost(entry: PricedModel, calls: AssistantUsageTotals[], webSearches = 0): number | null {
  if (!priceOf(entry, 0)) return null;
  const paidWrites = entry.provider === 'anthropic' || OPENAI_PAID_WRITES.test(entry.model);
  let cost = webSearches * searchPrice(entry.provider, entry.model) * 1_000_000;
  for (const usage of calls) {
    const price = priceOf(entry, usage.promptTokens);
    if (!price) return null;
    const [input, cached, output, cacheWrite] = price;
    const written = cacheWrite ?? (paidWrites ? input * CACHE_WRITE_FACTOR : input);
    const uncached = Math.max(0, usage.promptTokens - usage.cachedTokens - usage.cacheWriteTokens);
    cost += uncached * input + usage.cachedTokens * (cached ?? input) + usage.cacheWriteTokens * written + usage.completionTokens * output;
  }
  return Math.round(cost) / 1_000_000;
}

export function warmPrices(entry: PricedModel): void {
  if (priceSource(entry) !== 'openrouter' || openrouterLoading || (openrouterPrices && Date.now() - openrouterPrices.at < OPENROUTER_TTL_MS)) return;
  openrouterLoading = fetch(OPENROUTER_MODELS_URL, { signal: AbortSignal.timeout(10_000) })
    .then(async (response) => {
      if (!response.ok) return;
      const data = (await response.json()) as {
        data?: { id: string; pricing?: { prompt?: string; completion?: string; input_cache_read?: string; input_cache_write?: string } }[];
      };
      const prices: Record<string, Price> = {};
      for (const entry of data.data ?? []) {
        const input = Number(entry.pricing?.prompt);
        const output = Number(entry.pricing?.completion);
        // routers such as openrouter/auto publish -1, the price depends on the model they pick
        if (!(input >= 0 && output >= 0)) continue;
        const cached = perMillion(entry.pricing?.input_cache_read);
        const cacheWrite = perMillion(entry.pricing?.input_cache_write);
        prices[entry.id] = [input * 1_000_000, cached ?? null, output * 1_000_000, ...(cacheWrite === undefined ? [] : [cacheWrite])] as Price;
      }
      openrouterPrices = { at: Date.now(), prices };
    })
    .catch(() => undefined)
    .finally(() => (openrouterLoading = undefined));
}

function priceOf(entry: PricedModel, promptTokens: number): Price | undefined {
  if (entry.price) return [entry.price.input, entry.price.cachedInput, entry.price.output];
  const source = priceSource(entry);
  if (source === 'openrouter') return openrouterPrices?.prices[entry.model];
  const price = source === 'ollama' ? ollamaCloudPrice(entry) : listPrice(source, entry.model, promptTokens);
  return price && isOffPeak(source, entry.model) ? [price[0] / 2, price[1] === null ? null : price[1] / 2, price[2] / 2] : price;
}

function priceSource({ provider, baseURL, model }: PricedModel): PriceSource {
  if (provider !== 'openai-compatible') return provider;
  const host = URL.parse(baseURL ?? '')?.hostname ?? '';
  const known = COMPATIBLE_HOSTS.find(([name]) => host === name || host.endsWith(`.${name}`));
  return known?.[1] ?? (OLLAMA_CLOUD_TAG.test(model) ? 'ollama' : provider);
}

function listPrice(source: PriceSource, model: string, promptTokens: number): Price | undefined {
  const raised = longestPrefix(RAISED[source], model)?.findLast((step) => Date.now() >= step.from);
  const price = raised?.price ?? longestPrefix(PRICES[source], model);
  const long = longestPrefix(LONG_PROMPT[source], model);
  return long && price && promptTokens > long.above ? long.price : price;
}

function ollamaCloudPrice({ provider, model }: PricedModel): Price | undefined {
  if (provider === 'ollama' && !OLLAMA_CLOUD_TAG.test(model)) return undefined;
  const name = model.replace(OLLAMA_CLOUD_TAG, '');
  return PRICES.ollama?.[name] ?? PRICES.ollama?.[name.split(':')[0]];
}

function isOffPeak(source: PriceSource, model: string): boolean {
  const peak = PEAK_HOURS[source];
  if (!peak?.models.test(model)) return false;
  const now = new Date();
  const weekend = now.getUTCDay() === 0 || now.getUTCDay() === 6;
  return weekend || !peak.hours.some(([from, to]) => now.getUTCHours() >= from && now.getUTCHours() < to);
}

function searchPrice(provider: DBAssistantProvider, model: string): number {
  if (provider === 'anthropic' || provider === 'openai') return 0.01;
  // the free monthly allowance is not known here, every search counts
  if (provider === 'gemini') return model.startsWith('gemini-2.5-flash-lite') ? 0.035 : 0.014;
  return 0;
}

function perMillion(value: string | undefined): number | undefined {
  const price = Number(value);
  return value && Number.isFinite(price) ? price * 1_000_000 : undefined;
}

function longestPrefix<T>(table: Record<string, T> | undefined, model: string): T | undefined {
  if (!table) return undefined;
  let best: string | undefined;
  for (const name of Object.keys(table)) {
    if (model.startsWith(name) && samePricing(model.slice(name.length)) && (!best || name.length > best.length)) best = name;
  }
  return best ? table[best] : undefined;
}

function samePricing(suffix: string): boolean {
  if (/^-(?:pro|mini|nano|lite|fast|flash|air)/i.test(suffix)) return false;
  return suffix === '' || /^-\d{8}$/.test(suffix) || /^-\d{4}-\d{2}-\d{2}$/.test(suffix) || /^-[a-z]/i.test(suffix);
}
