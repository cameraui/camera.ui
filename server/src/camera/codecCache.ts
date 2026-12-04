import { inject } from '../container.js';

import type { AudioCodec, VideoCodec } from '@camera.ui/sdk';

export interface SourceCodecInfo {
  videoCodec?: VideoCodec;
  audioCodecs?: AudioCodec[];
  hasAudio?: boolean;
  backchannelAudioCodec?: AudioCodec;
}

let sourceCodecs: Map<string, SourceCodecInfo> | undefined;

function knownCodecs(): Map<string, SourceCodecInfo> {
  sourceCodecs ??= new Map([...inject('dbs').sourceCodecsDB.getRange()].map(({ key, value }) => [key, value]));
  return sourceCodecs;
}

export function getSourceCodecInfo(sourceId: string): SourceCodecInfo | undefined {
  return knownCodecs().get(sourceId);
}

export function setSourceCodecInfo(sourceId: string, info: SourceCodecInfo): void {
  knownCodecs().set(sourceId, info);
  inject('dbs')
    .sourceCodecsDB.put(sourceId, info)
    .catch(() => {});
}

export function deleteSourceCodecInfo(sourceId: string): void {
  knownCodecs().delete(sourceId);
  inject('dbs')
    .sourceCodecsDB.remove(sourceId)
    .catch(() => {});
}

export function clearSourceCodecInfos(): void {
  knownCodecs().clear();
  inject('dbs')
    .sourceCodecsDB.clearAsync()
    .catch(() => {});
}
