import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { PluginsService } from '../api/services/plugins.service.js';
import { inject, provide, tryInject } from '../container.js';
import { ConfigService } from '../services/config/index.js';
import { buildTrainSubmission, insideFrame, withProvenance } from './trainingSubmission.js';

import type { LoggerService } from '@camera.ui/sdk';
import type { Database } from '../api/database/index.js';
import type { DBTrainingCandidate, DBTrainingCandidateBox, DBTrainingCandidateMeta, DBTrainingSettings } from '../api/database/types.js';
import type { TrainingSubmissionsQuery } from '../api/schemas/training.schema.js';
import type { TrainingNamespace } from '../api/websocket/nsp/training.js';
import type { TrainingCandidateIngest, TrainingIngestResult } from '../rpc/interfaces/core.js';
import type { TrainingCandidatesChanged, TrainingSubmissionPage, TrainingSubmitProgress, TrainingSubmitResult } from './types.js';

const DEFAULT_SETTINGS: DBTrainingSettings = { enabled: true, secondLook: true, perCameraLimit: 200, minIntervalSeconds: 10, retentionDays: 14 };
const SUBMIT_ITEM_DELAY_MS = 750;
const RETENTION_SWEEP_INTERVAL_MS = 6 * 60 * 60 * 1000;
const RARE_FIRST = ['license_plate', 'animal', 'package', 'face', 'vehicle', 'person'];

function sceneKind({ boxes, meta }: DBTrainingCandidate): string {
  const rarest = RARE_FIRST.find((label) => boxes.some((box) => box.label === label));
  return `${meta?.infrared ? 'infrared' : 'color'}:${rarest}`;
}

export class TrainingCandidateManager {
  private logger: LoggerService;
  private dbs: Database;
  private imagesDir: string;
  private lastIngestAt = new Map<string, number>();
  private submitQueue: string[] = [];
  private submitQueued = new Set<string>();
  private submitWorker?: Promise<void>;
  private submitProgress = { total: 0, done: 0, failed: 0 };
  private retentionTimer?: NodeJS.Timeout;

  constructor() {
    provide('trainingCandidateManager', this);

    this.logger = inject('logger');
    this.dbs = inject('dbs');
    this.imagesDir = join(inject('configService').STORAGE_PATH, 'training-candidates');
  }

  public async register(): Promise<void> {
    await mkdir(this.imagesDir, { recursive: true }).catch(() => {});
    this.pruneOrphanImages().catch(() => {});
    this.resetUploadLeftovers().catch(() => {});
    this.pruneExpired().catch(() => {});
    this.retentionTimer = setInterval(() => this.pruneExpired().catch(() => {}), RETENTION_SWEEP_INTERVAL_MS);
  }

  public async destroy(): Promise<void> {
    clearInterval(this.retentionTimer);
  }

  public getSettings(): DBTrainingSettings {
    return { ...DEFAULT_SETTINGS, ...this.dbs.settingsDB.get('settings')?.training };
  }

  public async updateSettings(patch: Partial<DBTrainingSettings>): Promise<DBTrainingSettings> {
    const next = { ...this.getSettings(), ...patch };
    await this.dbs.commit(this.dbs.settingsDB, 'settings', (settings) => (settings ? { ...settings, training: next } : undefined));
    if (patch.enabled !== undefined || patch.secondLook !== undefined) {
      inject('proxy').coreManager?.publishCoreManagerEvent('trainingSettingsChanged', { enabled: next.enabled, secondLook: next.secondLook });
    }
    return next;
  }

  public list(filter?: { cameraId?: string; status?: DBTrainingCandidate['status'] }): DBTrainingCandidate[] {
    const items: DBTrainingCandidate[] = [];
    for (const { value } of this.dbs.trainingCandidatesDB.getRange()) {
      if (filter?.cameraId && value.cameraId !== filter.cameraId) continue;
      if (filter?.status && value.status !== filter.status) continue;
      items.push(value);
    }
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }

  public get(id: string): DBTrainingCandidate | undefined {
    return this.dbs.trainingCandidatesDB.get(id);
  }

  public imagePath(id: string): string | null {
    return this.dbs.trainingCandidatesDB.get(id) ? join(this.imagesDir, `${id}.jpg`) : null;
  }

  public async update(id: string, patch: Pick<Partial<DBTrainingCandidate>, 'boxes' | 'status' | 'reviewMs'>): Promise<DBTrainingCandidate | undefined> {
    if (!this.dbs.trainingCandidatesDB.get(id)) return undefined;
    await this.dbs.commit(this.dbs.trainingCandidatesDB, id, (candidate) => {
      if (!candidate) return undefined;
      const boxes = patch.boxes?.map((box) => withProvenance(box, candidate.proposals)) ?? candidate.boxes;
      const reviewMs = patch.reviewMs !== undefined ? (candidate.reviewMs ?? 0) + patch.reviewMs : candidate.reviewMs;
      return { ...candidate, boxes, status: patch.status ?? candidate.status, reviewMs, upload: undefined, uploadError: undefined };
    });
    const updated = this.dbs.trainingCandidatesDB.get(id);
    this.emitChanged({ cameraId: updated?.cameraId });
    return updated;
  }

  public async queueSubmit(ids: string[]): Promise<TrainingSubmitResult> {
    let queued = 0;
    for (const id of ids) {
      const candidate = this.dbs.trainingCandidatesDB.get(id);
      if (candidate?.status !== 'verified' || this.isUploadLocked(candidate) || this.submitQueued.has(id)) continue;
      await this.dbs.commit(this.dbs.trainingCandidatesDB, id, (c) => (c ? { ...c, upload: 'queued' as const, uploadError: undefined } : undefined));
      this.submitQueued.add(id);
      this.submitQueue.push(id);
      queued++;
    }

    if (queued > 0) {
      this.submitProgress.total += queued;
      this.emitChanged();
      this.emitSubmitProgress(true);
      this.submitWorker ??= this.runSubmitQueue().finally(() => {
        this.submitWorker = undefined;
      });
    }
    return { queued };
  }

  public isUploadLocked(candidate: DBTrainingCandidate): boolean {
    return candidate.upload === 'queued' || candidate.upload === 'uploading';
  }

  public currentSubmitProgress(): TrainingSubmitProgress {
    return { active: this.submitWorker !== undefined, ...this.submitProgress };
  }

  public async listSubmissions(query: TrainingSubmissionsQuery): Promise<TrainingSubmissionPage> {
    const page = await inject('cloudApi').trainRoute.list(query);
    return {
      items: page.items.map((s) => ({
        id: s.id,
        labels: s.labels,
        imageBytes: s.image_bytes,
        createdAt: s.created_at,
        usedInWave: s.used_in_wave,
        imageUrl: s.image_url,
        serverId: s.server_id,
        serverName: s.server_name,
      })),
      nextCursor: page.next_cursor,
      total: page.total,
      servers: page.servers,
      removed: page.removed,
    };
  }

  public async removeSubmission(id: string): Promise<void> {
    await inject('cloudApi').trainRoute.remove(id);
  }

  public async remove(id: string): Promise<boolean> {
    const candidate = this.dbs.trainingCandidatesDB.get(id);
    if (!candidate) return false;
    await this.dbs.trainingCandidatesDB.remove(id);
    await unlink(join(this.imagesDir, `${id}.jpg`)).catch(() => {});
    this.emitChanged({ cameraId: candidate.cameraId, removed: [id] });
    return true;
  }

  public async ingest(payload: TrainingCandidateIngest): Promise<TrainingIngestResult> {
    const settings = this.getSettings();
    if (!settings.enabled) return 'disabled';
    if (payload.boxes.length === 0 || payload.scene.length === 0) return 'skip';

    const last = this.lastIngestAt.get(payload.cameraId) ?? 0;
    if (payload.capturedAt - last < settings.minIntervalSeconds * 1000) return 'skip';
    this.lastIngestAt.set(payload.cameraId, payload.capturedAt);

    const id = randomUUID();
    const proposals: DBTrainingCandidateBox[] = payload.boxes.flatMap(({ label, x, y, width, height, source, score }) => {
      const framed = insideFrame({ x, y, width, height });
      return framed ? [{ label, ...framed, source, score }] : [];
    });
    await writeFile(join(this.imagesDir, `${id}.jpg`), payload.scene);
    this.dbs.trainingCandidatesDB.put(id, {
      id,
      cameraId: payload.cameraId,
      eventId: payload.eventId,
      createdAt: payload.capturedAt,
      status: 'new',
      boxes: proposals.flatMap((box, proposal) => (box.source === 'suggestion' ? [] : [{ ...box, proposal }])),
      proposals,
      meta: {
        appVersion: ConfigService.RUNNING_VERSION,
        detector: this.detector(payload.detectorPluginId),
        selection: payload.selection,
        selectionScore: payload.selectionScore,
        source: payload.source,
        infrared: payload.infrared,
      },
    });

    const evicted = await this.enforceCameraLimit(payload.cameraId, settings.perCameraLimit);
    this.emitChanged({ cameraId: payload.cameraId, removed: evicted });
    return 'stored';
  }

  private async enforceCameraLimit(cameraId: string, limit: number): Promise<string[]> {
    const candidates = this.list({ cameraId });
    const evictable = candidates.filter((c) => c.status !== 'verified');
    const evicted: string[] = [];
    while (candidates.length - evicted.length > limit && evictable.length > 0) {
      // the oldest of the most common kind goes, a busy day must not push out the night
      const [crowd] = [...Map.groupBy(evictable, sceneKind).values()].sort((a, b) => b.length - a.length);
      const candidate = crowd[crowd.length - 1];
      evictable.splice(evictable.indexOf(candidate), 1);
      await this.dbs.trainingCandidatesDB.remove(candidate.id);
      await unlink(join(this.imagesDir, `${candidate.id}.jpg`)).catch(() => {});
      evicted.push(candidate.id);
    }
    return evicted;
  }

  private async pruneExpired(): Promise<void> {
    const cutoff = Date.now() - this.getSettings().retentionDays * 24 * 60 * 60 * 1000;
    const removed: string[] = [];
    for (const { key, value } of this.dbs.trainingCandidatesDB.getRange()) {
      if (value.status !== 'new' || value.createdAt >= cutoff || this.isUploadLocked(value)) continue;
      const id = String(key);
      await this.dbs.trainingCandidatesDB.remove(id);
      await unlink(join(this.imagesDir, `${id}.jpg`)).catch(() => {});
      removed.push(id);
    }
    if (removed.length > 0) {
      this.logger.debug(`Training: pruned ${removed.length} expired candidates`);
      this.emitChanged({ removed });
    }
  }

  private async pruneOrphanImages(): Promise<void> {
    const files = await readdir(this.imagesDir).catch(() => [] as string[]);
    if (files.length === 0) return;
    const referenced = new Set<string>();
    for (const { key } of this.dbs.trainingCandidatesDB.getRange()) referenced.add(String(key));
    for (const file of files) {
      if (referenced.has(file.replace(/\.jpg$/, ''))) continue;
      await unlink(join(this.imagesDir, file)).catch(() => {});
    }
  }

  private async runSubmitQueue(): Promise<void> {
    const cloudApi = inject('cloudApi');

    for (;;) {
      const id = this.submitQueue.shift();
      if (!id) break;
      this.submitQueued.delete(id);
      const candidate = this.dbs.trainingCandidatesDB.get(id);
      if (candidate?.status !== 'verified') continue;

      await this.dbs.commit(this.dbs.trainingCandidatesDB, id, (c) => (c ? { ...c, upload: 'uploading' as const } : undefined));
      this.emitChanged({ cameraId: candidate.cameraId, upload: { id, upload: 'uploading' } });

      let change: TrainingCandidatesChanged;
      try {
        const image = await readFile(join(this.imagesDir, `${id}.jpg`));
        const instanceId = this.dbs.settingsDB.get('settings')?.instanceId ?? '';
        await cloudApi.trainRoute.submit(buildTrainSubmission(candidate, image, instanceId, ConfigService.RUNNING_VERSION), image);
        await this.dbs.trainingCandidatesDB.remove(id);
        await unlink(join(this.imagesDir, `${id}.jpg`)).catch(() => {});
        change = { removed: [id] };
        this.submitProgress.done++;
      } catch (error: any) {
        const message = error?.message ?? String(error);
        await this.dbs.commit(this.dbs.trainingCandidatesDB, id, (c) => (c ? { ...c, upload: 'failed' as const, uploadError: message } : undefined));
        change = { upload: { id, upload: 'failed', uploadError: message } };
        this.submitProgress.failed++;
      }
      this.emitChanged({ cameraId: candidate.cameraId, ...change });
      this.emitSubmitProgress(true);

      if (this.submitQueue.length > 0) await new Promise((resolve) => setTimeout(resolve, SUBMIT_ITEM_DELAY_MS));
    }

    this.emitSubmitProgress(false);
    this.submitProgress = { total: 0, done: 0, failed: 0 };
  }

  private async resetUploadLeftovers(): Promise<void> {
    for (const { key, value } of this.dbs.trainingCandidatesDB.getRange()) {
      const id = String(key);
      if (value.submittedAt || (value.status as string) === 'ignored') {
        await this.dbs.trainingCandidatesDB.remove(id);
        await unlink(join(this.imagesDir, `${id}.jpg`)).catch(() => {});
        continue;
      }
      if (this.isUploadLocked(value)) {
        await this.dbs.commit(this.dbs.trainingCandidatesDB, id, (c) => (c ? { ...c, upload: undefined } : undefined));
      }
    }
  }

  private detector(pluginId?: string): DBTrainingCandidateMeta['detector'] {
    const plugin = pluginId ? new PluginsService().getPluginById(pluginId) : undefined;
    return plugin ? { plugin: plugin.pluginName, pluginVersion: plugin.info.installedVersion } : undefined;
  }

  private emitSubmitProgress(active: boolean): void {
    this.trainingNamespace()?.emitSubmitProgress({ active, ...this.submitProgress });
  }

  private trainingNamespace(): TrainingNamespace | undefined {
    return tryInject('socketService')?.namespaces.get('/training') as TrainingNamespace | undefined;
  }

  private emitChanged(change: TrainingCandidatesChanged = {}): void {
    this.trainingNamespace()?.emitCandidatesChanged(change);
  }
}
