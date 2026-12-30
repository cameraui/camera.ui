import { managesAccount } from '../../access/authority.js';
import { AUDIT_RETENTION_DAYS } from '../../audit/log.js';
import { inject } from '../../container.js';
import { actionSummary } from '../plugins/audit.plugin.js';
import { ACCOUNT_AREA } from '../schemas/audit.schema.js';

import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Access } from '../../access/access.js';
import type { AuditLog } from '../../audit/log.js';
import type { AuditEntry } from '../../audit/types.js';
import type { Database } from '../database/index.js';
import type { AuditQuery, PatchAuditSettingsInput } from '../schemas/audit.schema.js';
import type { AuditSettingsView, AuthLoginRequest } from '../types/index.js';

export class AuditController {
  private auditLog: AuditLog;
  private dbs: Database;

  constructor() {
    this.auditLog = inject('auditLog');
    this.dbs = inject('dbs');
  }

  public list(req: FastifyRequest<AuthLoginRequest & { Querystring: AuditQuery }>, reply: FastifyReply): FastifyReply {
    try {
      const { from, to, cursor, limit, ...filter } = req.query;
      const readable = readableBy(req.locals.access);
      const { entries, next } = this.auditLog.page({ from, to, cursor, limit }, (entry) => matches(entry, filter) && readable(entry));

      return reply.code(200).send({ entries: entries.map((entry) => ({ ...entry, summary: actionSummary(entry.action) })), next });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public settings(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    return reply.code(200).send(this.settingsView());
  }

  public async patchSettings(req: FastifyRequest<AuthLoginRequest & { Body: PatchAuditSettingsInput }>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { retentionDays } = req.body;
      await this.dbs.commit(this.dbs.settingsDB, 'settings', (current) => current && { ...current, audit: { retentionDays } });
      await this.auditLog.sweep();
      return reply.code(200).send(this.settingsView());
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  private settingsView(): AuditSettingsView {
    const { min, max } = AUDIT_RETENTION_DAYS;
    return { retentionDays: this.auditLog.retentionDays, min, max };
  }
}

function matches(entry: AuditEntry, { user, camera, area, result, search }: Pick<AuditQuery, 'user' | 'camera' | 'area' | 'result' | 'search'>): boolean {
  if (user && entry.user?.id !== user && !entry.targets?.some(({ type, id }) => type === 'user' && id === user)) return false;
  if (camera && !entry.cameras?.some(({ id }) => id === camera)) return false;
  if (area && (entry.right?.split(':')[0] ?? ACCOUNT_AREA) !== area) return false;
  if (search && !mentions(entry, search)) return false;
  return !result || entry.result === result;
}

function mentions({ user, via, address, cameras = [], targets = [] }: AuditEntry, search: string): boolean {
  return [user?.name, via?.name, address, ...[...cameras, ...targets].map(({ name }) => name)].some((text) => text?.toLowerCase().includes(search));
}

function readableBy(access: Access): (entry: AuditEntry) => boolean {
  if (access.full) return () => true;

  const managed = new Map<string, boolean>();
  const manages = (userId: string) => {
    if (!managed.has(userId)) managed.set(userId, managesAccount(access, userId));
    return managed.get(userId)!;
  };

  return ({ cameras, user, targets }) => {
    if (cameras?.length) return cameras.every(({ id }) => access.sees(id));
    const userId = user?.id ?? targets?.find(({ type }) => type === 'user')?.id;
    return !!userId && manages(userId);
  };
}
