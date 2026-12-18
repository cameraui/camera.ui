import { getSourceBitrate, setSourceBitrate } from '../camera/codecCache.js';
import { inject, provide } from '../container.js';
import { createSourceName } from '../utils/camera.js';
import { StreamRates } from './stream-rates.js';

import type { VideoBitrate } from '@camera.ui/sdk';
import type { CameraUiAPI } from '../api.js';
import type { Go2RtcState, Go2RtcStreamStats } from './state.js';

const WINDOWS = 6;
const MIN_WINDOWS = 2;
const SAVE_INTERVAL_MS = 60_000;
const SAVE_CHANGE = 0.1;
const NOT_MEASURED: VideoBitrate = { bitrate: 0, minBitrate: 0, maxBitrate: 0, avgBitrate: 0 };

interface Measurement {
  rates: number[];
  savedAt?: number;
}

export class SourceBitrates {
  private api: CameraUiAPI;
  private go2rtcState: Go2RtcState;
  private streamRates = new StreamRates();
  private measurements = new Map<string, Measurement>();

  constructor() {
    provide('sourceBitrates', this);

    this.api = inject('api');
    this.go2rtcState = inject('go2rtcState');

    this.go2rtcState.on('stats', (stats) => this.update(stats));
  }

  public videoBitrate(sourceId: string): VideoBitrate {
    const rates = this.measurements.get(sourceId)?.rates;
    if (rates && rates.length >= MIN_WINDOWS) return bitrateOf(rates);
    return getSourceBitrate(sourceId) ?? NOT_MEASURED;
  }

  private update(stats: Record<string, Go2RtcStreamStats>, now = Date.now()): void {
    const rates = this.streamRates.update(stats, (name) => this.go2rtcState.get(name), now);
    const running = new Map<string, Measurement>();

    for (const camera of this.api.getCameras()) {
      for (const source of camera.sources) {
        const videoIn = rates.get(createSourceName(camera.name, source.name))?.videoIn;
        const measurement = this.measurements.get(source._id);

        if (videoIn === undefined) {
          if (measurement) this.save(source._id, measurement);
          continue;
        }

        const next: Measurement = { rates: [...(measurement?.rates ?? []), videoIn].slice(-WINDOWS), savedAt: measurement?.savedAt };
        if ((next.savedAt === undefined || now - next.savedAt >= SAVE_INTERVAL_MS) && this.save(source._id, next)) {
          next.savedAt = now;
        }
        running.set(source._id, next);
      }
    }

    this.measurements = running;
  }

  private save(sourceId: string, measurement: Measurement): boolean {
    if (measurement.rates.length < MIN_WINDOWS) return false;

    const bitrate = bitrateOf(measurement.rates);
    const saved = getSourceBitrate(sourceId);
    if (saved && Math.abs(bitrate.maxBitrate - saved.maxBitrate) <= saved.maxBitrate * SAVE_CHANGE) return false;

    setSourceBitrate(sourceId, bitrate);
    return true;
  }
}

function bitrateOf(rates: number[]): VideoBitrate {
  return {
    bitrate: Math.round(rates.at(-1)!),
    minBitrate: Math.round(Math.min(...rates)),
    maxBitrate: Math.round(Math.max(...rates)),
    avgBitrate: Math.round(rates.reduce((sum, rate) => sum + rate, 0) / rates.length),
  };
}
