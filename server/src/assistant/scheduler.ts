import { Severity } from '@camera.ui/sdk';
import { Cron } from 'croner';
import { randomUUID } from 'node:crypto';

import { accessOf } from '../access/grants.js';
import { UsersService } from '../api/services/users.service.js';
import { inject } from '../container.js';
import { pushRefusal } from '../manager/pushRefusal.js';

import type { Access } from '../access/access.js';
import type { Database } from '../api/database/index.js';
import type { DBAssistantAttachment, DBAssistantSchedule, DBAssistantScheduleDelivery } from '../api/database/types.js';
import type { CreateAssistantScheduleInput, PatchAssistantScheduleInput } from '../api/schemas/assistant.schema.js';
import type { LoggerService } from '../services/logger/index.js';
import type { AssistantManager } from './manager.js';

const MAX_SCHEDULES_PER_USER = 20;

export const PUSH_BODY_MAX = 1500;

export function deliveryPrompt(delivery?: DBAssistantScheduleDelivery): string {
  switch (delivery) {
    case 'push':
      return 'The answer goes out as a push notification, and the lock screen shows about four lines: plain text without markdown or lists, two short sentences at most.';
    case 'both':
      // prettier-ignore
      return 'The answer is a report the user reads later on the phone, no markdown headings. ' +
        'Open it with one plain sentence that sums it up and leave a blank line after it: that sentence alone goes out as the push notification.';
    default:
      return 'The answer is a report the user reads later on the phone, no markdown headings.';
  }
}

export function pushBody(text: string, lead: boolean): string {
  const plain = text
    .replace(/\*\*(.+?)\*\*|__(.+?)__/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#+[ \t]*/gm, '')
    .replace(/^[ \t]*[-*][ \t]+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const body = lead ? plain.split(/\n\s*\n/)[0] : plain;
  return body.length > PUSH_BODY_MAX ? `${body.slice(0, PUSH_BODY_MAX - 1)}…` : body;
}

function assertWholeAccount(access: Access): void {
  if (access.account) throw Object.assign(new Error('Scheduled prompts run with the rights of the whole account, this token has fewer'), { statusCode: 403 });
}

export function validateCron(expression: string, timezone?: string): string | undefined {
  try {
    const job = new Cron(expression, { timezone, paused: true });
    const next = job.nextRun();
    job.stop();
    return next ? undefined : 'The expression never fires';
  } catch (error: any) {
    return error?.message ?? 'Invalid cron expression';
  }
}

export class AssistantScheduler {
  private jobs = new Map<string, Cron>();
  private running = new Set<string>();
  private logger: LoggerService;
  private dbs: Database;

  constructor(private manager: AssistantManager) {
    this.logger = inject('logger');
    this.dbs = inject('dbs');
  }

  public start(): void {
    for (const schedule of this.all()) this.arm(schedule);
  }

  public stop(): void {
    for (const job of this.jobs.values()) job.stop();
    this.jobs.clear();
  }

  public list(userId: string): DBAssistantSchedule[] {
    return this.all()
      .filter((schedule) => schedule.userId === userId)
      .sort((a, b) => a.createdAt - b.createdAt);
  }

  public get(userId: string, scheduleId: string): DBAssistantSchedule | undefined {
    const schedule = this.dbs.assistantSchedulesDB.get(scheduleId);
    return schedule?.userId === userId ? schedule : undefined;
  }

  public nextRun(schedule: DBAssistantSchedule): number | null {
    const job = this.jobs.get(schedule._id);
    return job?.nextRun()?.getTime() ?? null;
  }

  public async create(userId: string, access: Access, input: CreateAssistantScheduleInput): Promise<DBAssistantSchedule> {
    assertWholeAccount(access);
    if (this.list(userId).length >= MAX_SCHEDULES_PER_USER) throw new Error(`At most ${MAX_SCHEDULES_PER_USER} scheduled prompts per user`);
    const timezone = input.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    const problem = validateCron(input.cron, timezone);
    if (problem) throw new Error(`Invalid schedule: ${problem}`);

    const now = Date.now();
    const schedule: DBAssistantSchedule = {
      _id: randomUUID(),
      userId,
      title: input.title,
      prompt: input.prompt,
      cron: input.cron,
      timezone,
      profileId: input.profileId ?? null,
      modelId: input.modelId ?? null,
      deliver: input.deliver,
      enabled: input.enabled,
      createdAt: now,
      updatedAt: now,
    };
    await this.dbs.assistantSchedulesDB.put(schedule._id, schedule);
    this.arm(schedule);
    return schedule;
  }

  public async update(userId: string, access: Access, scheduleId: string, patch: PatchAssistantScheduleInput): Promise<DBAssistantSchedule | undefined> {
    assertWholeAccount(access);
    const existing = this.get(userId, scheduleId);
    if (!existing) return undefined;

    const cron = patch.cron ?? existing.cron;
    const timezone = patch.timezone ?? existing.timezone;
    const problem = validateCron(cron, timezone);
    if (problem) throw new Error(`Invalid schedule: ${problem}`);

    await this.dbs.commit(this.dbs.assistantSchedulesDB, scheduleId, (current) =>
      current ? { ...current, ...patch, cron, timezone, updatedAt: Date.now() } : undefined,
    );
    const updated = this.get(userId, scheduleId);
    if (updated) this.arm(updated);
    return updated;
  }

  public async remove(userId: string, scheduleId: string): Promise<boolean> {
    if (!this.get(userId, scheduleId)) return false;
    this.disarm(scheduleId);
    await this.dbs.assistantSchedulesDB.remove(scheduleId);
    return true;
  }

  public async removeAll(userId: string): Promise<void> {
    const owned = this.list(userId);
    for (const schedule of owned) this.disarm(schedule._id);
    await this.dbs.assistantSchedulesDB.transaction(() => {
      for (const schedule of owned) this.dbs.assistantSchedulesDB.remove(schedule._id);
    });
  }

  public async runNow(userId: string, access: Access, scheduleId: string): Promise<DBAssistantSchedule | undefined> {
    assertWholeAccount(access);
    const schedule = this.get(userId, scheduleId);
    if (!schedule) return undefined;
    await this.run(schedule);
    return this.get(userId, scheduleId);
  }

  private all(): DBAssistantSchedule[] {
    return Array.from(this.dbs.assistantSchedulesDB.getRange({}))
      .map((entry) => entry.value)
      .filter((schedule): schedule is DBAssistantSchedule => !!schedule);
  }

  private arm(schedule: DBAssistantSchedule): void {
    this.disarm(schedule._id);
    if (!schedule.enabled) return;

    try {
      const job = new Cron(schedule.cron, { name: `assistant-${schedule._id}`, timezone: schedule.timezone, protect: true }, () => {
        this.run(schedule);
      });
      this.jobs.set(schedule._id, job);
      this.logger.debug(`Assistant: scheduled prompt "${schedule.title}" next at ${job.nextRun()?.toISOString() ?? 'never'}`);
    } catch (error: any) {
      this.logger.warn(`Assistant: scheduled prompt "${schedule.title}" has an invalid cron "${schedule.cron}": ${error.message}`);
    }
  }

  private disarm(scheduleId: string): void {
    this.jobs.get(scheduleId)?.stop();
    this.jobs.delete(scheduleId);
  }

  private async run(schedule: DBAssistantSchedule): Promise<void> {
    if (this.running.has(schedule._id)) return;
    this.running.add(schedule._id);

    const started = Date.now();
    try {
      // the schedule may have been edited since the job was armed, always read the stored version
      const current = this.dbs.assistantSchedulesDB.get(schedule._id) ?? schedule;
      const user = new UsersService().findById(current.userId);
      if (!user) throw new Error('The owner of this schedule no longer exists');
      if (user.shared) throw new Error('Several people share the account of the owner, scheduled prompts are off there');
      if (!accessOf(user).can('assistant:write')) throw new Error('The owner of this schedule may no longer use the assistant');

      const profile = current.profileId ? this.manager.profiles.get(user._id, current.profileId) : undefined;
      const result = await this.manager.runPrompt(user, current.prompt, {
        timezone: current.timezone,
        profile,
        modelId: current.modelId ?? undefined,
        delivery: current.deliver,
      });
      if (!result.text.trim()) throw new Error('The model returned no text');

      if (current.deliver !== 'push') await this.storeThread(current, result.text, result.attachments);
      if (current.deliver !== 'thread') await this.push(current, result.text, result.image);

      await this.setLastRun(current._id, { at: started, status: 'success' });
      this.logger.debug(`Assistant: scheduled prompt "${current.title}" ran in ${Date.now() - started}ms`);
    } catch (error: any) {
      this.logger.warn(`Assistant: scheduled prompt "${schedule.title}" failed: ${error.message}`);
      await this.setLastRun(schedule._id, { at: started, status: 'error', message: String(error.message ?? error).slice(0, 300) });
    } finally {
      this.running.delete(schedule._id);
    }
  }

  private async push(schedule: DBAssistantSchedule, text: string, image?: { data: string; mimeType: string }): Promise<void> {
    const manager = inject('proxy').notificationManager;
    const user = new UsersService().findById(schedule.userId);
    if (!user) return;

    const targets = await manager.ownActiveDeviceIds(user._id);
    if (!targets.length) throw new Error('The user has no active notification devices');

    const results = await manager.notify({
      notification: {
        title: schedule.title,
        body: pushBody(text, schedule.deliver === 'both'),
        severity: Severity.Info,
        thumbnail: image ? new Uint8Array(Buffer.from(image.data, 'base64')) : undefined,
      },
      source: { kind: 'system', id: 'assistant' },
      targets,
    });
    const refusal = pushRefusal(results);
    if (refusal) throw new Error(refusal);
  }

  private async storeThread(schedule: DBAssistantSchedule, text: string, attachments: Record<string, DBAssistantAttachment>): Promise<void> {
    const now = Date.now();
    const dateLabel = new Date(now).toLocaleDateString('sv-SE', { timeZone: schedule.timezone });
    const messages = [
      { id: `${now}-user`, role: 'user', parts: [{ type: 'text', content: schedule.prompt }] },
      { id: `${now}-assistant`, role: 'assistant', parts: [{ type: 'text', content: text }] },
    ];
    await this.manager.threads.create(schedule.userId, `${schedule.title} ${dateLabel}`, messages, attachments);
  }

  private async setLastRun(scheduleId: string, lastRun: DBAssistantSchedule['lastRun']): Promise<void> {
    await this.dbs.commit(this.dbs.assistantSchedulesDB, scheduleId, (current) => (current ? { ...current, lastRun } : undefined));
  }
}
