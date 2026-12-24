import { Decoder } from 'node-av/api';

import { isDamagedFrame } from '../../../utils/image.js';
import { releaseHardwareContext } from '../hardware.js';
import { FrameHandle } from './frame-handle.js';
import { ReconnectLoop } from './reconnect-loop.js';
import { RtpIndex } from './rtp-index.js';
import { SnapshotFetcher } from './snapshot-fetcher.js';
import { configureLowDelayDecoder, createFrameFilter, FrameClock, openVideoInput } from './video-input.js';

import type { Logger } from '@camera.ui/common/logger';
import type { FrameWorkerDecoderSettings } from '@camera.ui/sdk';
import type { Demuxer, FilterAPI, HardwareContext } from 'node-av/api';
import type { Frame } from 'node-av/lib';
import type { AnalysisSource, FrameSnap } from './analysis-source.js';
import type { CycleOutcome } from './reconnect-loop.js';
import type { SnapshotConfig } from './snapshot-fetcher.js';

export { FrameHandle };
export type { FrameSnap };

export interface FrameSourceConfig extends SnapshotConfig {
  streamUrl: string;
  decoder?: FrameWorkerDecoderSettings;
}

type Waiter = (snap: FrameSnap | undefined) => void;

export class FrameSource implements AnalysisSource {
  private input?: Demuxer;
  private decoder?: Decoder;
  private filter?: FilterAPI;
  private clock?: FrameClock;
  private _hardwareContext?: HardwareContext | null;

  private connected = false;
  private _resolvedFps?: number;
  private shouldRun = false;
  private _generation = 0;

  private latest?: FrameSnap;
  private latestAt = 0;
  private nextId = 0;
  private waiter?: Waiter;
  private ended = false;
  private producerPromise?: Promise<void>;
  private producerError?: Error;

  private startCount = 0;
  private decodeMs = 0;
  private decodedFrames = 0;

  private readonly reconnect: ReconnectLoop;
  private readonly snapshots: SnapshotFetcher;
  private readonly rtpIndex = new RtpIndex(64);

  constructor(
    private readonly config: FrameSourceConfig,
    private readonly logger: Logger,
  ) {
    this.reconnect = new ReconnectLoop(logger, 'Stream');
    this.snapshots = new SnapshotFetcher(config, logger);
  }

  public get hardwareContext(): HardwareContext | null {
    return this._hardwareContext ?? null;
  }

  public get isRunning(): boolean {
    return this.shouldRun;
  }

  public get generation(): number {
    return this._generation;
  }

  public get fps(): number {
    return this._resolvedFps ?? 20;
  }

  public get lastError(): Error | undefined {
    return this.producerError;
  }

  public get videoWidth(): number | undefined {
    return this.connected ? this.input?.video()?.codecpar.width : undefined;
  }

  public async start(): Promise<void> {
    if (this.shouldRun) {
      this.logger.warn('start() called while already streaming — skipped');
      return;
    }

    this.shouldRun = true;
    this.ended = false;
    this.producerError = undefined;

    this.producerPromise = this.reconnect.run(
      () => this.shouldRun,
      () => this.runCycle(),
    );
  }

  public async detach(): Promise<void> {
    await this.stop();
  }

  public retryNow(): void {
    if (this.shouldRun) this.reconnect.retryNow();
  }

  public async stop(): Promise<void> {
    if (!this.shouldRun && !this.producerPromise) return;
    this.shouldRun = false;

    // wake waiting consumers before awaiting the producer, otherwise they hold it up
    this.ended = true;
    this.wakeWaiter();
    this.reconnect.cancel();
    this.input?.interrupt();

    if (this.producerPromise) {
      try {
        await this.producerPromise;
      } catch (error) {
        this.logger.debug('Frame producer exited with error:', error);
      }
      this.producerPromise = undefined;
    }

    this._resolvedFps = undefined;

    if (this._hardwareContext) {
      releaseHardwareContext(this._hardwareContext);
      this._hardwareContext = undefined;
    }

    this.logger.debug('Stream stopped');
  }

  public nextFrame(lastId: number): Promise<FrameSnap | undefined> {
    if (this.ended) return Promise.resolve(undefined);
    if (this.latest && this.latest.id !== lastId) {
      return Promise.resolve(this.handOut(this.latest));
    }
    return new Promise<FrameSnap | undefined>((resolve) => {
      this.waiter = resolve;
    });
  }

  public async getFrame(maxAgeMs: number): Promise<FrameHandle | null> {
    return (await this.streamFrame(maxAgeMs)) ?? this.snapshots.fetch();
  }

  public async streamFrame(maxAgeMs: number): Promise<FrameHandle | null> {
    if (maxAgeMs <= 0 || !this.connected || !this.latest || Date.now() - this.latestAt > maxAgeMs) return null;
    const cloned = this.latest.frame.clone();
    return cloned ? FrameHandle.fromClonedFrame(cloned, this.latest.rtp) : null;
  }

  private wakeWaiter(): void {
    if (!this.waiter) return;
    const w = this.waiter;
    this.waiter = undefined;
    if (this.ended) {
      w(undefined);
      return;
    }
    w(this.latest ? this.handOut(this.latest) : undefined);
  }

  private handOut(snap: FrameSnap): FrameSnap {
    // latest stays for streamFrame, the loop disposes its own reference
    const frame = snap.frame.clone();
    if (frame) return { ...snap, frame };
    this.latest = undefined;
    return snap;
  }

  private async runCycle(): Promise<CycleOutcome> {
    this.startCount++;
    this.logger.debug(`Connecting to stream (start #${this.startCount}):`, this.config.streamUrl);

    try {
      await this.connect();
    } catch (error) {
      await this.teardown();
      throw error;
    }

    this.reconnect.connected();
    this.connected = true;
    this._generation++;
    this.logger.debug('Stream connected, processing frames...');

    try {
      return await this.consume();
    } finally {
      this.connected = false;
      await this.teardown();
    }
  }

  private async connect(): Promise<void> {
    const { input, videoStream, hardwareContext, fps } = await openVideoInput(this.config.streamUrl, this.logger, {
      decoder: this.config.decoder,
      hardwareContext: this._hardwareContext,
      signal: this.reconnect.signal,
    });

    this.input = input;
    this._hardwareContext = hardwareContext;
    this._resolvedFps = fps;

    this.decoder = await Decoder.create(videoStream, {
      hardware: this._hardwareContext,
      exitOnError: false,
      configure: configureLowDelayDecoder,
    });

    this.logger.debug(`Detection stream: ${videoStream.codecpar.width}x${videoStream.codecpar.height} @ ${fps}fps`);

    this.clock = new FrameClock(fps);
    this.filter = createFrameFilter(this._hardwareContext ?? null);
  }

  private async consume(): Promise<CycleOutcome> {
    const videoStream = this.input?.video();
    if (!this.input || !this.decoder || !videoStream) {
      return { delivered: false };
    }

    const packets = this.input.packets(videoStream.index);

    let delivered = false;
    let firstFrame = true;

    try {
      for await (using packet of packets) {
        if (!this.shouldRun) break;
        if (!packet) continue;

        this.rtpIndex.remember(packet);
        const decodeStart = Date.now();
        for await (const decoded of this.decoder.frames(packet)) {
          if (!decoded) continue;
          if (isDamagedFrame(decoded)) {
            decoded[Symbol.dispose]?.();
            continue;
          }

          const rtp = this.rtpIndex.lookup(decoded);
          const frame = await this.applyFilter(decoded);
          this.decodeMs += Date.now() - decodeStart;
          this.decodedFrames++;

          if (firstFrame) {
            this.logger.trace('First frame received');
            firstFrame = false;
          }

          this.dropLatest();
          this.latest = { frame, id: this.nextId++, rtp };
          this.latestAt = Date.now();
          delivered = true;

          this.wakeWaiter();
        }
      }
    } catch (error) {
      const failure = error instanceof Error ? error : new Error(String(error));
      this.producerError = failure;
      return { delivered, error: this.shouldRun ? failure : undefined };
    }

    return { delivered };
  }

  public takeDecodeStats(): { ms: number; frames: number } {
    const stats = { ms: this.decodeMs, frames: this.decodedFrames };
    this.decodeMs = 0;
    this.decodedFrames = 0;
    return stats;
  }

  private async applyFilter(frame: Frame): Promise<Frame> {
    this.clock?.stamp(frame);
    if (!this.filter) return frame;

    let outputs: Frame[];
    try {
      outputs = await this.filter.processAll(frame);
    } catch (error) {
      this.logger.debug('Stream filter failed:', error);
      return frame;
    }

    const newest = outputs.pop();
    for (const extra of outputs) extra[Symbol.dispose]?.();
    if (!newest) return frame;

    frame[Symbol.dispose]?.();
    return newest;
  }

  private dropLatest(): void {
    if (!this.latest) return;
    try {
      this.latest.frame[Symbol.dispose]?.();
    } catch {
      // ignore
    }
    this.latest = undefined;
    this.latestAt = 0;
  }

  private async teardown(): Promise<void> {
    this.dropLatest();
    this.rtpIndex.clear();

    if (this.filter) {
      this.filter[Symbol.dispose]();
      this.filter = undefined;
    }

    if (this.decoder) {
      this.decoder[Symbol.dispose]();
      this.decoder = undefined;
    }

    if (this.input) {
      try {
        await this.input[Symbol.asyncDispose]();
      } catch {
        // ignore
      }
      this.input = undefined;
    }
  }
}
