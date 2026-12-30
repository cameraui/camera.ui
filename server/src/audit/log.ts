import { open } from 'lmdb';

import { inject, provide } from '../container.js';

import type { RootDatabase } from 'lmdb';
import type { ConfigService } from '../services/config/index.js';
import type { LoggerService } from '../services/logger/index.js';
import type { AuditEntry, AuditItem, AuditPage, AuditRecord } from './types.js';

type AuditKey = [time: number, seq: number];

export interface AuditRange {
  from?: number;
  to?: number;
  cursor?: string;
  limit: number;
}

interface Recent {
  key: AuditKey;
  entry: AuditEntry;
}

export const AUDIT_RETENTION_DAYS = { default: 90, min: 30, max: 3650 };

const DAY_MS = 24 * 60 * 60 * 1000;
const MERGE_GAP_MS = 60 * 1000;
const MERGE_SPAN_MS = 60 * 60 * 1000;
const MAX_RECENT = 1000;
const MAX_ANONYMOUS_PER_DAY = 1000;
const MAX_SCANNED = 20_000;
const FAILURE_WARNING_MS = 60 * 1000;

export class AuditLog {
  private readonly configService: ConfigService;
  private readonly logger: LoggerService;

  private db?: RootDatabase<AuditEntry, AuditKey>;
  private sweepTimer?: NodeJS.Timeout;
  private seq = 0;
  private anonymous = { since: 0, count: 0 };
  private warnedAt = 0;

  private readonly recent = new Map<string, Recent>();

  constructor() {
    provide('auditLog', this);

    this.configService = inject('configService');
    this.logger = inject('logger');
  }

  public get retentionDays(): number {
    return inject('dbs').settingsDB.get('settings')?.audit?.retentionDays ?? AUDIT_RETENTION_DAYS.default;
  }

  public open(): void {
    this.db ??= open<AuditEntry, AuditKey>({ path: this.configService.AUDIT_PATH });
  }

  public startSweep(): void {
    const run = () => {
      this.sweep().catch((error) => this.logger.warn(`Could not clear old entries of the audit log: ${error.message}`));
    };
    run();
    this.sweepTimer = setInterval(run, DAY_MS);
    this.sweepTimer.unref();
  }

  public async close(): Promise<void> {
    clearInterval(this.sweepTimer);
    this.recent.clear();
    const { db } = this;
    this.db = undefined;
    await db?.close();
  }

  public record(given: AuditRecord): void {
    if (!this.db) return;

    const now = Date.now();
    const record = given.user || !this.floodedByAnonymous(now) ? given : { action: given.action, result: given.result };
    const kind = JSON.stringify(record);
    const last = record.change ? undefined : this.recent.get(kind);

    if (last && now - (last.entry.until ?? last.entry.time) < MERGE_GAP_MS && now - last.entry.time < MERGE_SPAN_MS) {
      last.entry = { ...last.entry, until: now, count: (last.entry.count ?? 1) + 1 };
      this.write(last);
      return;
    }

    const added: Recent = { key: [now, this.seq++], entry: { time: now, ...record } };
    this.write(added);
    this.recent.delete(kind);
    this.recent.set(kind, added);
    if (this.recent.size > MAX_RECENT) this.recent.delete(this.recent.keys().next().value!);
  }

  public page({ from = 0, to = Infinity, cursor, limit }: AuditRange, wanted: (entry: AuditEntry) => boolean): AuditPage {
    const entries: AuditItem[] = [];
    if (!this.db) return { entries };

    const start: AuditKey = cursor ? cursorKey(cursor) : [Math.min(to, Number.MAX_SAFE_INTEGER), Infinity];
    let scanned = 0;
    let id: string | undefined;

    for (const { key, value } of this.db.getRange({ start, end: [from, 0], reverse: true, exclusiveStart: !!cursor, inclusiveEnd: true })) {
      // a filter that rarely matches must not block the server
      if (entries.length === limit || scanned === MAX_SCANNED) return { entries, next: id };
      scanned++;
      id = key.join('-');
      if (wanted(value)) entries.push({ id, ...value });
    }
    return { entries };
  }

  public async sweep(now = Date.now()): Promise<number> {
    const { db } = this;
    if (!db) return 0;

    const outdated = [...db.getKeys({ start: [0, 0], end: [now - this.retentionDays * DAY_MS, 0] })];
    await db.transaction(() => {
      for (const key of outdated) db.remove(key);
    });
    return outdated.length;
  }

  private write({ key, entry }: Recent): void {
    this.db?.put(key, entry).catch((error) => {
      const now = Date.now();
      if (now - this.warnedAt < FAILURE_WARNING_MS) return;
      this.warnedAt = now;
      this.logger.error(`Could not write to the audit log: ${error.message}`);
    });
  }

  private floodedByAnonymous(now: number): boolean {
    if (now - this.anonymous.since >= DAY_MS) this.anonymous = { since: now, count: 0 };
    return ++this.anonymous.count > MAX_ANONYMOUS_PER_DAY;
  }
}

function cursorKey(cursor: string): AuditKey {
  const [time, seq] = cursor.split('-').map(Number);
  return [time, seq];
}
