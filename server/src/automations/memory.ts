import { createHash } from 'node:crypto';

import type { Database as DB } from 'lmdb';

export type MemoryScope = 'automation' | 'global';

export interface StoredVariable {
  scope: MemoryScope;
  flowId?: string;
  name: string;
  value: string;
  updatedAt: number;
  expiresAt?: number;
}

const VARIABLE_PREFIX = 'var:';
const COOLDOWN_PREFIX = 'cooldown:';
const MAX_COOLDOWN_KEY_LENGTH = 200;
const MAX_COOLDOWNS_PER_NODE = 1000;
export const MAX_VARIABLE_NAME_LENGTH = 200;
export const MAX_VARIABLE_VALUE_LENGTH = 1024 * 1024;

export class FlowMemory {
  private variables = new Map<string, StoredVariable>();
  private cooldowns = new Map<string, number>();

  constructor(private db: DB<unknown, string>) {}

  public load(): void {
    for (const { key, value } of this.db.getRange({ start: VARIABLE_PREFIX, end: `${VARIABLE_PREFIX}￿` })) {
      this.variables.set(key, value as StoredVariable);
      this.read(key);
    }
    for (const { key, value } of this.db.getRange({ start: COOLDOWN_PREFIX, end: `${COOLDOWN_PREFIX}￿` })) {
      this.cooldowns.set(key, value as number);
    }
  }

  public get(scope: MemoryScope, flowId: string, name: string): string | undefined {
    return this.read(variableKey(scope, flowId, name))?.value;
  }

  public set(scope: MemoryScope, flowId: string, name: string, value: string, ttlMs?: number): void {
    const now = Date.now();
    const entry: StoredVariable = { scope, ...(scope === 'automation' ? { flowId } : {}), name, value, updatedAt: now, ...(ttlMs ? { expiresAt: now + ttlMs } : {}) };
    const key = variableKey(scope, flowId, name);
    this.variables.set(key, entry);
    this.db.put(key, entry);
  }

  public clear(scope: MemoryScope, flowId: string, name: string): boolean {
    return this.remove(variableKey(scope, flowId, name));
  }

  public seed(flowId: string, variables: Map<string, string>): void {
    for (const entry of this.list('automation', flowId)) variables.set(`state.${entry.name}`, entry.value);
    for (const entry of this.list('global')) variables.set(`global.${entry.name}`, entry.value);
  }

  public entries(): StoredVariable[] {
    return [...this.variables.keys()].flatMap((key) => this.read(key) ?? []);
  }

  public list(scope: MemoryScope, flowId = ''): StoredVariable[] {
    const prefix = variableKey(scope, flowId, '');
    return [...this.variables.keys()].filter((key) => key.startsWith(prefix)).flatMap((key) => this.read(key) ?? []);
  }

  public pass(flowId: string, nodeId: string, key: string, periodMs: number): boolean {
    if (periodMs <= 0) return true;

    const node = `${COOLDOWN_PREFIX}${flowId}:${nodeId}:`;
    const id = node + (key.length > MAX_COOLDOWN_KEY_LENGTH ? createHash('sha256').update(key).digest('hex') : key);
    const now = Date.now();
    const last = this.cooldowns.get(id);
    if (last !== undefined && now - last < periodMs) return false;

    if (last === undefined) this.makeRoom(node, now - periodMs);
    this.db.put(id, now);
    this.cooldowns.set(id, now);
    return true;
  }

  public forget(flowId: string): void {
    const prefixes = [variableKey('automation', flowId, ''), `${COOLDOWN_PREFIX}${flowId}:`];
    for (const key of [...this.variables.keys(), ...this.cooldowns.keys()]) {
      if (prefixes.some((prefix) => key.startsWith(prefix))) this.remove(key);
    }
  }

  private makeRoom(node: string, endedBefore: number): void {
    const entries = [...this.cooldowns].filter(([id]) => id.startsWith(node));
    if (entries.length < MAX_COOLDOWNS_PER_NODE) return;

    const ended = entries.filter(([, at]) => at <= endedBefore);
    const drop = ended.length ? ended : entries.sort((a, b) => a[1] - b[1]).slice(0, entries.length - MAX_COOLDOWNS_PER_NODE + 1);
    for (const [id] of drop) this.remove(id);
  }

  private read(key: string): StoredVariable | undefined {
    const entry = this.variables.get(key);
    if (entry?.expiresAt && entry.expiresAt <= Date.now()) {
      this.remove(key);
      return undefined;
    }
    return entry;
  }

  private remove(key: string): boolean {
    const known = this.variables.delete(key) || this.cooldowns.delete(key);
    if (known) this.db.remove(key);
    return known;
  }
}

function variableKey(scope: MemoryScope, flowId: string, name: string): string {
  return scope === 'global' ? `${VARIABLE_PREFIX}g:${name}` : `${VARIABLE_PREFIX}a:${flowId}:${name}`;
}
