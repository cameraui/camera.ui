import { inject } from '../container.js';

import type { Database } from '../api/database/index.js';
import type { DBAssistantUsageMonth, DBUser } from '../api/database/types.js';
import type { AssistantUsageEvent } from './types.js';

const KEY_END = '\uffff';
const MONTHS_KEPT = 24;
const BURST_MS = 60_000;
const BURST_RUNS = 10; // the cost of a run is known when it ends, until then many at once would slip through

export class AssistantUsageStore {
  private dbs: Database;
  private starts = new Map<string, number[]>();

  constructor() {
    this.dbs = inject('dbs');
  }

  public list(userId: string): DBAssistantUsageMonth[] {
    const prefix = `${userId}/`;
    return Array.from(this.dbs.assistantUsageDB.getRange({ start: prefix, end: `${prefix}${KEY_END}` }))
      .map((entry) => entry.value)
      .sort(byMonthOwnerModel)
      .slice(0, MONTHS_KEPT);
  }

  public listAll(): DBAssistantUsageMonth[] {
    return Array.from(this.dbs.assistantUsageDB.getRange({}))
      .map((entry) => entry.value)
      .sort(byMonthOwnerModel);
  }

  public usedUp({ _id, assistantLimit }: Pick<DBUser, '_id' | 'assistantLimit'>): boolean {
    if (!assistantLimit) return false;
    const spent = this.dbs.assistantSpendingDB.get(_id);
    const day = today();
    const usd = assistantLimit.period === 'day' ? spent?.day === day && spent.dayUsd : spent?.month === day.slice(0, 7) && spent.monthUsd;
    return (usd || 0) >= assistantLimit.usd;
  }

  public admit(user: DBUser): void {
    if (!user.assistantLimit) return;
    if (this.usedUp(user)) throw Object.assign(new Error('The cost limit of this account is used up'), { statusCode: 402 });

    const now = Date.now();
    const recent = (this.starts.get(user._id) ?? []).filter((at) => now - at < BURST_MS);
    if (recent.length >= BURST_RUNS) throw Object.assign(new Error('Too many questions at once, try again in a minute'), { statusCode: 429 });
    this.starts.set(user._id, [...recent, now]);
  }

  public async record(userId: string, event: AssistantUsageEvent): Promise<void> {
    const month = new Date().toISOString().slice(0, 7);
    const key = `${userId}/${month}/${event.provider}/${event.model}`;
    await this.dbs.commit(this.dbs.assistantUsageDB, key, (current) => ({
      userId,
      month,
      provider: event.provider,
      model: event.model,
      runs: (current?.runs ?? 0) + 1,
      promptTokens: (current?.promptTokens ?? 0) + event.promptTokens,
      completionTokens: (current?.completionTokens ?? 0) + event.completionTokens,
      cachedTokens: (current?.cachedTokens ?? 0) + event.cachedTokens,
      reasoningTokens: (current?.reasoningTokens ?? 0) + event.reasoningTokens,
      costUsd: Math.round(((current?.costUsd ?? 0) + (event.costUsd ?? 0)) * 1_000_000) / 1_000_000,
      updatedAt: Date.now(),
    }));
    if (event.costUsd) await this.spend(userId, event.costUsd);
  }

  public async removeAll(userId: string): Promise<void> {
    const prefix = `${userId}/`;
    await this.remove(this.dbs.assistantUsageDB.getKeys({ start: prefix, end: `${prefix}${KEY_END}` }));
    await this.dbs.assistantSpendingDB.remove(userId);
  }

  public async clear(): Promise<void> {
    await this.remove(this.dbs.assistantUsageDB.getKeys({}));
  }

  private async spend(userId: string, usd: number): Promise<void> {
    const day = today();
    const month = day.slice(0, 7);
    await this.dbs.commit(this.dbs.assistantSpendingDB, userId, (current) => ({
      day,
      dayUsd: (current?.day === day ? current.dayUsd : 0) + usd,
      month,
      monthUsd: (current?.month === month ? current.monthUsd : 0) + usd,
    }));
  }

  private async remove(range: Iterable<string>): Promise<void> {
    const keys = Array.from(range);
    await this.dbs.assistantUsageDB.transaction(() => {
      for (const key of keys) this.dbs.assistantUsageDB.remove(key);
    });
  }
}

function today(): string {
  return new Date().toLocaleDateString('sv-SE');
}

function byMonthOwnerModel(a: DBAssistantUsageMonth, b: DBAssistantUsageMonth): number {
  return b.month.localeCompare(a.month) || a.userId.localeCompare(b.userId) || a.model.localeCompare(b.model);
}
