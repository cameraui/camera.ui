import { coerce, gte } from 'semver';

import { ConfigService } from '../../services/config/index.js';
import { TtlCache } from '../ttl-cache.js';

export interface AutomationCatalogEntry {
  title: string;
  description?: string;
  category?: string;
  author?: string;
  featured?: boolean;
  tags?: string[];
  requiredPlugins?: string[];
  requiredInputs?: { type: string; count?: number }[];
  minVersion?: string;
  blueprint: string;
}

const BASE_URL = 'https://raw.githubusercontent.com/cameraui/automations/main/';

const CATALOG_TTL_MS = 60 * 60 * 1000;
const BLUEPRINT_TTL_MS = 60 * 60 * 1000;

const catalogCache = new TtlCache<string, unknown>({ max: 8, ttl: CATALOG_TTL_MS });
const blueprintCache = new TtlCache<string, unknown>({ max: 100, ttl: BLUEPRINT_TTL_MS });

let lastGoodCatalog: Record<string, AutomationCatalogEntry> = {};

export function invalidateAutomationRegistry(): void {
  catalogCache.clear();
  blueprintCache.clear();
}

async function fetchJson<T>(url: string): Promise<T | undefined> {
  const response = await fetch(url);
  if (!response.ok) {
    return undefined;
  }
  return (await response.json()) as T;
}

export async function getAutomationCatalog(): Promise<Record<string, AutomationCatalogEntry>> {
  const cached = catalogCache.get('catalog') as Record<string, AutomationCatalogEntry> | undefined;
  if (cached) {
    return cached;
  }

  try {
    // store.json lists every blueprint with the version it needs, catalog.json only those every server can import
    const data =
      (await fetchJson<Record<string, AutomationCatalogEntry>>(`${BASE_URL}store.json`)) ??
      (await fetchJson<Record<string, AutomationCatalogEntry>>(`${BASE_URL}catalog.json`));
    if (data) {
      const supported = supportedEntries(data, ConfigService.RUNNING_VERSION);
      lastGoodCatalog = supported;
      catalogCache.set('catalog', supported, { ttl: CATALOG_TTL_MS });
      return supported;
    }
  } catch {
    // fail open to the last good copy
  }

  return lastGoodCatalog;
}

export function supportedEntries(catalog: Record<string, AutomationCatalogEntry>, version: string): Record<string, AutomationCatalogEntry> {
  const running = coerce(version);
  return Object.fromEntries(Object.entries(catalog).filter(([, entry]) => !entry.minVersion || !running || gte(running, entry.minVersion)));
}

export async function getAutomationBlueprint(file: string): Promise<unknown | undefined> {
  // path traversal guard, a bare basename only
  if (!file || file.includes('/') || file.includes('..')) {
    return undefined;
  }

  const cached = blueprintCache.get(file);
  if (cached) {
    return cached;
  }

  try {
    const data = await fetchJson<unknown>(`${BASE_URL}blueprints/${file}`);
    if (data) {
      blueprintCache.set(file, data, { ttl: BLUEPRINT_TTL_MS });
      return data;
    }
  } catch {
    // fail open, undefined means unreachable or missing
  }

  return undefined;
}
