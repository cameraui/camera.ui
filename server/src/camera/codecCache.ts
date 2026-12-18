import { inject } from '../container.js';

import type { AudioCodec, VideoBitrate, VideoCodec } from '@camera.ui/sdk';
import type { Database as DB } from 'lmdb';

export interface SourceCodecInfo {
  videoCodec?: VideoCodec;
  audioCodecs?: AudioCodec[];
  hasAudio?: boolean;
  backchannelAudioCodec?: AudioCodec;
}

class SourceValues<T> {
  private values?: Map<string, T>;

  constructor(private db: () => DB<T, string>) {}

  public get(sourceId: string): T | undefined {
    return this.known().get(sourceId);
  }

  public set(sourceId: string, value: T): void {
    this.known().set(sourceId, value);
    this.db()
      .put(sourceId, value)
      .catch(() => {});
  }

  public delete(sourceId: string): void {
    this.known().delete(sourceId);
    this.db()
      .remove(sourceId)
      .catch(() => {});
  }

  public clear(): void {
    this.known().clear();
    this.db()
      .clearAsync()
      .catch(() => {});
  }

  private known(): Map<string, T> {
    this.values ??= new Map([...this.db().getRange()].map(({ key, value }) => [key, value]));
    return this.values;
  }
}

const sourceCodecs = new SourceValues(() => inject('dbs').sourceCodecsDB);
const sourceBitrates = new SourceValues(() => inject('dbs').sourceBitratesDB);

export function getSourceCodecInfo(sourceId: string): SourceCodecInfo | undefined {
  return sourceCodecs.get(sourceId);
}

export function setSourceCodecInfo(sourceId: string, info: SourceCodecInfo): void {
  sourceCodecs.set(sourceId, info);
}

export function getSourceBitrate(sourceId: string): VideoBitrate | undefined {
  return sourceBitrates.get(sourceId);
}

export function setSourceBitrate(sourceId: string, bitrate: VideoBitrate): void {
  sourceBitrates.set(sourceId, bitrate);
}

export function forgetSourceStream(sourceId: string): void {
  sourceCodecs.delete(sourceId);
  sourceBitrates.delete(sourceId);
}

export function forgetAllSourceStreams(): void {
  sourceCodecs.clear();
  sourceBitrates.clear();
}
