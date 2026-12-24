import { Scaler } from 'node-av/api';
import { SWS_AREA, SWS_BICUBIC } from 'node-av/constants';
import { Frame } from 'node-av/lib';

import { PrivacyMask } from '../privacy/mask.js';
import { OutputPool } from './output-pool.js';

import type { Logger } from '@camera.ui/common/logger';
import type { Detection, VideoFrameData, VideoInputSpec } from '@camera.ui/sdk';
import type { HardwareContext, ScaleOptions, ScalerCrop } from 'node-av/api';
import type { CroppedRegion } from '../../rpc/interfaces/detection.js';
import type { OutputLease } from './output-pool.js';

type ScaledFormat = 'rgb' | 'nv12' | 'gray';

type OutputScaleOptions = ScaleOptions & { resize: { width: number; height: number }; format: ScaledFormat };

export interface JpegCrop {
  index: number;
  jpeg: Buffer;
}

export type CropFit = 'stretch' | 'expand' | 'letterbox';

export interface ConsumerSpec {
  key: string;
  triggerLabels: string[];
  input: VideoInputSpec;
  fit: CropFit;
}

export interface ScaleTarget {
  key: string;
  width: number;
  height: number;
  format: ScaledFormat;
  fit?: CropFit;
}

export interface ScaledFrame {
  data: Buffer;
  width: number;
  height: number;
  format: ScaledFormat;
}

export interface LetterboxGeometry {
  padX: number;
  padY: number;
  innerWidth: number;
  innerHeight: number;
  targetWidth: number;
  targetHeight: number;
  window?: { x: number; y: number; width: number; height: number };
}

interface MaskedFrame {
  pts: bigint;
  width: number;
  height: number;
  revision: number;
  frame: Promise<Frame | null>;
  users: number;
  retired: boolean;
}

export interface LetterboxedFrame {
  padded: ScaledFrame;
  inner: ScaledFrame;
  geometry: LetterboxGeometry;
}

const LETTERBOX_FILL = 114;
const GRAPH_IDLE_MS = 30_000;

function packedBytes(width: number, height: number, format: ScaledFormat): number {
  if (format === 'nv12') return width * height + 2 * Math.ceil(width / 2) * Math.ceil(height / 2);
  return width * height * (format === 'gray' ? 1 : 3);
}

export class FrameScaler {
  private readonly MIN_THUMBNAIL_CROP = 64;

  private downScaler?: Scaler;
  private upScaler?: Scaler;
  private disposed = false;
  private privacy: PrivacyMask;
  private maskedFrame?: MaskedFrame;
  private readonly outputs = new OutputPool();

  constructor(
    private hardwareContext?: HardwareContext | null,
    private logger?: Logger,
    privacy?: PrivacyMask,
  ) {
    this.privacy = privacy ?? new PrivacyMask(logger);
  }

  public async scale(frame: Frame, targetWidth: number, targetHeight: number, format: ScaledFormat = 'rgb'): Promise<ScaledFrame | null> {
    if (targetWidth < 2 || targetHeight < 2) return null;
    const data = await this.withScaler(frame.width, targetWidth, (scaler) => scaler.toBuffer(frame, { resize: { width: targetWidth, height: targetHeight }, format }));
    return { data, width: targetWidth, height: targetHeight, format };
  }

  public async scaleToSpec(frame: Frame, spec: VideoInputSpec): Promise<ScaledFrame | null> {
    return this.scale(frame, spec.width, spec.height, spec.format);
  }

  public leaseOutputs(): OutputLease {
    return this.outputs.lease();
  }

  public async letterboxToSpec(frame: Frame, spec: VideoInputSpec, lease?: OutputLease): Promise<LetterboxedFrame | null> {
    // nv12 is semi-planar, padding it row by row would tear the chroma plane apart
    if (spec.format === 'nv12') {
      const stretched = await this.scaleToSpec(frame, spec);
      return stretched ? { padded: stretched, inner: stretched, geometry: this.identityGeometry(spec) } : null;
    }

    const ratio = Math.min(spec.width / frame.width, spec.height / frame.height);
    const innerWidth = Math.max(2, Math.round((frame.width * ratio) / 2) * 2);
    const innerHeight = Math.max(2, Math.round((frame.height * ratio) / 2) * 2);

    if (lease) {
      return this.letterboxPooled(frame, spec, Math.min(innerWidth, spec.width), Math.min(innerHeight, spec.height), lease);
    }

    const inner = await this.scale(frame, Math.min(innerWidth, spec.width), Math.min(innerHeight, spec.height), spec.format);
    if (!inner) return null;

    const geometry: LetterboxGeometry = {
      padX: Math.floor((spec.width - inner.width) / 2),
      padY: Math.floor((spec.height - inner.height) / 2),
      innerWidth: inner.width,
      innerHeight: inner.height,
      targetWidth: spec.width,
      targetHeight: spec.height,
    };

    if (geometry.padX === 0 && geometry.padY === 0 && inner.width === spec.width && inner.height === spec.height) {
      return { padded: inner, inner, geometry };
    }

    const data = this.padInto(inner, spec.width, spec.height, geometry.padX, geometry.padY);
    return { padded: { data, width: spec.width, height: spec.height, format: spec.format }, inner, geometry };
  }

  public static undoLetterbox(detections: Detection[], geometry: LetterboxGeometry): Detection[] {
    const identity = geometry.padX === 0 && geometry.padY === 0 && geometry.innerWidth === geometry.targetWidth && geometry.innerHeight === geometry.targetHeight;
    if (identity && !geometry.window) {
      return detections;
    }

    const clamp = (value: number): number => Math.min(1, Math.max(0, value));
    const window = geometry.window ?? { x: 0, y: 0, width: 1, height: 1 };

    return detections.map((detection) => {
      const cropX = clamp((detection.box.x * geometry.targetWidth - geometry.padX) / geometry.innerWidth);
      const cropY = clamp((detection.box.y * geometry.targetHeight - geometry.padY) / geometry.innerHeight);
      const cropWidth = clamp((detection.box.width * geometry.targetWidth) / geometry.innerWidth);
      const cropHeight = clamp((detection.box.height * geometry.targetHeight) / geometry.innerHeight);

      const x = clamp(window.x + cropX * window.width);
      const y = clamp(window.y + cropY * window.height);
      const width = Math.min(cropWidth * window.width, 1 - x);
      const height = Math.min(cropHeight * window.height, 1 - y);

      return { ...detection, box: { x, y, width, height } };
    });
  }

  public async cropToSpec(
    frame: Frame,
    window: { x: number; y: number; width: number; height: number },
    spec: VideoInputSpec,
    lease?: OutputLease,
  ): Promise<LetterboxedFrame | null> {
    const crop = this.quantizeCrop(
      {
        x: Math.round(window.x * frame.width),
        y: Math.round(window.y * frame.height),
        width: Math.round(window.width * frame.width),
        height: Math.round(window.height * frame.height),
      },
      frame.width,
      frame.height,
      2,
    );

    const options: OutputScaleOptions = { crop, resize: { width: spec.width, height: spec.height }, format: spec.format };
    const data = lease
      ? await this.scaleInto(frame, crop.width, options, this.takeRaw(lease, packedBytes(spec.width, spec.height, spec.format)))
      : await this.withScaler(crop.width, spec.width, (scaler) => scaler.toBuffer(frame, options));
    const scaled: ScaledFrame = { data, width: spec.width, height: spec.height, format: spec.format };

    return {
      padded: scaled,
      inner: scaled,
      geometry: {
        ...this.identityGeometry(spec),
        window: {
          x: crop.x / frame.width,
          y: crop.y / frame.height,
          width: crop.width / frame.width,
          height: crop.height / frame.height,
        },
      },
    };
  }

  public async scaleProportional(frame: Frame, maxWidth: number, format: ScaledFormat = 'gray'): Promise<ScaledFrame | null> {
    const { width, height } = this.proportionalSize(frame.width, frame.height, maxWidth);
    return this.scale(frame, width, height, format);
  }

  public toVideoFrameData(scaled: ScaledFrame, id = 'scaled'): VideoFrameData {
    return {
      id,
      data: scaled.data,
      width: scaled.width,
      height: scaled.height,
      format: scaled.format,
    };
  }

  public async cropToJPEG(
    frame: Frame,
    detections: Detection[],
    options: { maxWidth?: number; quality?: number; padding?: number; minCrop?: number } = {},
  ): Promise<JpegCrop[]> {
    const { maxWidth = 320, quality = 90, padding = 0.15, minCrop = this.MIN_THUMBNAIL_CROP } = options;
    const results: JpegCrop[] = [];

    for (const [index, detection] of detections.entries()) {
      const crop = this.paddedCrop(detection.box, frame.width, frame.height, padding, minCrop);
      if (!crop) continue;

      const resize = this.scaledSize(crop.width, crop.height, maxWidth);
      try {
        const jpeg = await this.encodeJpeg(frame, { crop, resize, quality });
        if (jpeg) results.push({ index, jpeg });
      } catch (error) {
        this.logger?.debug(`Thumbnail crop failed for ${detection.label}: ${error}`);
      }
    }

    return results;
  }

  public async cropWindowToJPEG(frame: Frame, crop: ScalerCrop, width: number, height: number, quality: number): Promise<Buffer | null> {
    try {
      return await this.encodeJpeg(frame, { crop, resize: { width, height }, quality });
    } catch (error) {
      this.logger?.debug(
        // eslint-disable-next-line @stylistic/max-len
        `Moment crop failed: ${error} (frame=${frame.width}x${frame.height} pts=${frame.pts} hw=${frame.isHwFrame()} crop=${crop.x},${crop.y},${crop.width}x${crop.height} out=${width}x${height})`,
      );
      return null;
    }
  }

  public async frameToJPEG(frame: Frame, maxWidth = 320, quality = 90): Promise<Buffer | null> {
    if (frame.width < 2 || frame.height < 2) return null;
    const resize = this.scaledSize(frame.width, frame.height, maxWidth);
    if (resize.width < 2 || resize.height < 2) return null;
    try {
      return await this.encodeJpeg(frame, { resize, quality });
    } catch (error) {
      this.logger?.debug(`Full-frame JPEG failed: ${error}`);
      return null;
    }
  }

  public async cropAndScaleMulti(frame: Frame, detection: Detection, targets: ScaleTarget[], padding = 0.1): Promise<Map<string, CroppedRegion>> {
    const results = new Map<string, CroppedRegion>();
    if (targets.length === 0) return results;

    const baseCrop = this.paddedCrop(detection.box, frame.width, frame.height, padding, 0, 32);
    if (!baseCrop) return results;

    for (const t of targets) {
      // nv12 is semi-planar, padding it row by row would tear the chroma plane apart
      const fit = t.fit === 'letterbox' && t.format === 'nv12' ? 'expand' : t.fit;
      if (fit === 'letterbox') {
        results.set(t.key, await this.letterboxCrop(frame, detection, baseCrop, t));
        continue;
      }
      const fitted = fit === 'expand' ? this.expandCropToAspect(baseCrop, frame.width, frame.height, t.width / t.height) : baseCrop;
      const crop = this.quantizeCrop(fitted, frame.width, frame.height);
      const data = await this.withScaler(crop.width, t.width, (scaler) =>
        scaler.toBuffer(frame, { crop, resize: { width: t.width, height: t.height }, format: t.format }),
      );
      results.set(t.key, {
        frame: { id: `crop:${detection.label}:${t.key}`, data, width: t.width, height: t.height, format: t.format },
        detection,
        offset: { x: crop.x, y: crop.y },
        cropSize: { width: crop.width, height: crop.height },
        originalSize: { width: frame.width, height: frame.height },
      });
    }

    return results;
  }

  private async encodeJpeg(frame: Frame, options: { crop?: ScalerCrop; resize: { width: number; height: number }; quality: number }): Promise<Buffer | null> {
    const region = options.crop ?? { x: 0, y: 0, width: frame.width, height: frame.height };

    if (!this.privacy.active) return this.withScaler(region.width, options.resize.width, (scaler) => scaler.toJpeg(frame, options));

    // a picture that would be black end to end is not worth encoding
    if (this.privacy.covers(region, frame.width, frame.height)) return null;

    const entry = this.maskedEntry(frame);
    entry.users++;
    try {
      const masked = await entry.frame;
      if (!masked) return await this.unmaskedFallback(frame, options);
      return await this.withScaler(region.width, options.resize.width, (scaler) => scaler.toJpeg(masked, options));
    } finally {
      entry.users--;
      if (entry.retired) this.freeUnused(entry);
    }
  }

  private maskedEntry(frame: Frame): MaskedFrame {
    const cached = this.maskedFrame;
    if (cached?.pts === frame.pts && cached.width === frame.width && cached.height === frame.height && cached.revision === this.privacy.revision) {
      return cached;
    }

    this.retireMasked();
    this.maskedFrame = {
      pts: frame.pts,
      width: frame.width,
      height: frame.height,
      revision: this.privacy.revision,
      frame: this.maskFrame(frame),
      users: 0,
      retired: false,
    };
    return this.maskedFrame;
  }

  private async maskFrame(frame: Frame): Promise<Frame | null> {
    try {
      if (frame.isSwFrame()) return this.privacy.masked(frame);

      using sw = new Frame();
      sw.alloc();
      if ((await frame.hwframeTransferData(sw)) < 0) return null;
      sw.copyProps(frame);
      return this.privacy.masked(sw);
    } catch (error) {
      this.logger?.debug(`Privacy mask failed: ${error}`);
      return null;
    }
  }

  private retireMasked(): void {
    const entry = this.maskedFrame;
    if (!entry) return;

    this.maskedFrame = undefined;
    entry.retired = true;
    this.freeUnused(entry);
  }

  private freeUnused(entry: MaskedFrame): void {
    if (entry.users > 0) return;
    entry.frame.then((frame) => frame?.free());
  }

  private async unmaskedFallback(frame: Frame, options: { crop?: ScalerCrop; resize: { width: number; height: number }; quality: number }): Promise<Buffer | null> {
    if (this.privacy.reportFailure() === 'drop') return null;
    const region = options.crop ?? { x: 0, y: 0, width: frame.width, height: frame.height };
    return this.withScaler(region.width, options.resize.width, (scaler) => scaler.toJpeg(frame, options));
  }

  public clearCache(): void {
    this.downScaler?.[Symbol.dispose]();
    this.upScaler?.[Symbol.dispose]();
    this.downScaler = undefined;
    this.upScaler = undefined;
    this.retireMasked();
  }

  public updateHardwareContext(context: HardwareContext | null | undefined): void {
    if (this.hardwareContext !== context) {
      this.clearCache();
      this.hardwareContext = context;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.clearCache();
    this.outputs.clear();
  }

  private async letterboxCrop(frame: Frame, detection: Detection, baseCrop: ScalerCrop, t: ScaleTarget): Promise<CroppedRegion> {
    const crop = this.quantizeCrop(baseCrop, frame.width, frame.height);
    const ratio = Math.min(t.width / crop.width, t.height / crop.height);
    const innerWidth = Math.min(t.width, Math.max(2, Math.round((crop.width * ratio) / 2) * 2));
    const innerHeight = Math.min(t.height, Math.max(2, Math.round((crop.height * ratio) / 2) * 2));
    const data = await this.withScaler(crop.width, innerWidth, (scaler) =>
      scaler.toBuffer(frame, { crop, resize: { width: innerWidth, height: innerHeight }, format: t.format }),
    );
    const padX = Math.floor((t.width - innerWidth) / 2);
    const padY = Math.floor((t.height - innerHeight) / 2);
    const padded = padX === 0 && padY === 0 ? data : this.padInto({ data, width: innerWidth, height: innerHeight, format: t.format }, t.width, t.height, padX, padY);

    return {
      frame: { id: `crop:${detection.label}:${t.key}`, data: padded, width: t.width, height: t.height, format: t.format },
      detection,
      // a virtual crop over box and bars, so boxes in the padded picture map back linearly
      offset: { x: crop.x - (padX / innerWidth) * crop.width, y: crop.y - (padY / innerHeight) * crop.height },
      cropSize: { width: (t.width / innerWidth) * crop.width, height: (t.height / innerHeight) * crop.height },
      originalSize: { width: frame.width, height: frame.height },
    };
  }

  private padInto(inner: ScaledFrame, width: number, height: number, padX: number, padY: number): Buffer {
    const channels = inner.format === 'gray' ? 1 : 3;
    const rowBytes = inner.width * channels;

    // full-width rows: the picture is one block, allocUnsafe only when it covers every byte between the bars
    const blockBytes = inner.height * rowBytes;
    if (padX === 0 && inner.width === width && inner.data.length >= blockBytes) {
      const total = width * height * channels;
      const start = padY * rowBytes;
      const data = Buffer.allocUnsafe(total);
      data.fill(LETTERBOX_FILL, 0, start);
      inner.data.copy(data, start, 0, blockBytes);
      data.fill(LETTERBOX_FILL, start + blockBytes, total);
      return data;
    }

    const data = Buffer.alloc(width * height * channels, LETTERBOX_FILL);
    for (let y = 0; y < inner.height; y++) {
      inner.data.copy(data, ((padY + y) * width + padX) * channels, y * rowBytes, (y + 1) * rowBytes);
    }
    return data;
  }

  private async letterboxPooled(frame: Frame, spec: VideoInputSpec, innerWidth: number, innerHeight: number, lease: OutputLease): Promise<LetterboxedFrame | null> {
    if (innerWidth < 2 || innerHeight < 2) return null;

    const { width, height, format } = spec;
    const geometry: LetterboxGeometry = {
      padX: Math.floor((width - innerWidth) / 2),
      padY: Math.floor((height - innerHeight) / 2),
      innerWidth,
      innerHeight,
      targetWidth: width,
      targetHeight: height,
    };
    const options: OutputScaleOptions = { resize: { width: innerWidth, height: innerHeight }, format };
    const innerBytes = packedBytes(innerWidth, innerHeight, format);

    if (innerWidth === width && innerHeight === height) {
      const data = await this.scaleInto(frame, frame.width, options, this.takeRaw(lease, innerBytes));
      const exact: ScaledFrame = { data, width, height, format };
      return { padded: exact, inner: exact, geometry };
    }

    // the bars are filled on creation, a reused buffer of the same geometry only gets a new picture
    const padded = lease.take(`pad:${width}x${height}:${innerWidth}x${innerHeight}:${format}`, packedBytes(width, height, format), LETTERBOX_FILL);
    const rowBytes = innerBytes / innerHeight;
    const fullRows = geometry.padX === 0 && innerWidth === width;
    const start = geometry.padY * rowBytes;
    const target = fullRows ? padded.subarray(start, start + innerBytes) : this.takeRaw(lease, innerBytes);
    const data = await this.scaleInto(frame, frame.width, options, target);
    const inner: ScaledFrame = { data, width: innerWidth, height: innerHeight, format };

    if (!fullRows) {
      const channels = rowBytes / innerWidth;
      for (let y = 0; y < innerHeight; y++) {
        data.copy(padded, ((geometry.padY + y) * width + geometry.padX) * channels, y * rowBytes, (y + 1) * rowBytes);
      }
    }
    return { padded: { data: padded, width, height, format }, inner, geometry };
  }

  private async scaleInto(frame: Frame, sourceWidth: number, options: OutputScaleOptions, output: Buffer): Promise<Buffer> {
    return this.withScaler(sourceWidth, options.resize.width, (scaler) => scaler.toBuffer(frame, { ...options, output }));
  }

  private takeRaw(lease: OutputLease, bytes: number): Buffer {
    return lease.take(`raw:${bytes}`, bytes);
  }

  private expandCropToAspect(crop: ScalerCrop, frameWidth: number, frameHeight: number, aspect: number): ScalerCrop {
    let { x, y, width, height } = crop;

    if (width / height < aspect) {
      const grow = Math.round(height * aspect) - width;
      x -= Math.floor(grow / 2);
      width += grow;
    } else {
      const grow = Math.round(width / aspect) - height;
      y -= Math.floor(grow / 2);
      height += grow;
    }

    x = Math.max(0, Math.min(x, frameWidth - width));
    y = Math.max(0, Math.min(y, frameHeight - height));
    width = Math.min(width, frameWidth - x);
    height = Math.min(height, frameHeight - y);

    return { x, y, width, height };
  }

  private quantizeCrop(crop: ScalerCrop, frameWidth: number, frameHeight: number, grid = 32): ScalerCrop {
    const width = Math.min(frameWidth, Math.ceil(crop.width / grid) * grid);
    const height = Math.min(frameHeight, Math.ceil(crop.height / grid) * grid);
    const x = Math.max(0, Math.min(crop.x - Math.floor((width - crop.width) / 2), frameWidth - width));
    const y = Math.max(0, Math.min(crop.y - Math.floor((height - crop.height) / 2), frameHeight - height));
    return { x, y, width, height };
  }

  private identityGeometry(spec: VideoInputSpec): LetterboxGeometry {
    return { padX: 0, padY: 0, innerWidth: spec.width, innerHeight: spec.height, targetWidth: spec.width, targetHeight: spec.height };
  }

  private paddedCrop(
    box: { x: number; y: number; width: number; height: number },
    frameWidth: number,
    frameHeight: number,
    padding: number,
    minCrop: number,
    minValid = 2,
  ): ScalerCrop | null {
    const x = Math.floor(box.x * frameWidth);
    const y = Math.floor(box.y * frameHeight);
    const w = Math.floor(box.width * frameWidth);
    const h = Math.floor(box.height * frameHeight);

    const extraPadX = minCrop > 0 ? Math.max(0, Math.ceil((minCrop - w) / 2)) : 0;
    const extraPadY = minCrop > 0 ? Math.max(0, Math.ceil((minCrop - h) / 2)) : 0;
    const padX = Math.floor(w * padding) + extraPadX;
    const padY = Math.floor(h * padding) + extraPadY;

    const cropX = Math.max(0, x - padX);
    const cropY = Math.max(0, y - padY);
    const cropW = Math.min(frameWidth - cropX, w + 2 * padX);
    const cropH = Math.min(frameHeight - cropY, h + 2 * padY);

    if (cropW < minValid || cropH < minValid) return null;
    return { x: cropX, y: cropY, width: cropW, height: cropH };
  }

  private scaledSize(width: number, height: number, maxWidth: number): { width: number; height: number } {
    const scaleW = width > maxWidth ? maxWidth : width & ~1;
    const scaleH = width > maxWidth ? Math.round((height * maxWidth) / width) & ~1 : height & ~1;
    return { width: scaleW, height: scaleH };
  }

  private proportionalSize(frameWidth: number, frameHeight: number, maxWidth: number): { width: number; height: number } {
    if (frameWidth <= maxWidth) {
      return { width: frameWidth & ~1, height: frameHeight & ~1 };
    }
    const scale = maxWidth / frameWidth;
    return { width: maxWidth & ~1, height: Math.round(frameHeight * scale) & ~1 };
  }

  private async withScaler<T>(sourceWidth: number, targetWidth: number, op: (scaler: Scaler) => Promise<T>): Promise<T> {
    const scaler = this.getScaler(sourceWidth, targetWidth);
    try {
      return await op(scaler);
    } catch (error) {
      if (this.disposed || !(error instanceof Error) || !error.message.includes('disposed')) throw error;
      if (this.upScaler === scaler) this.upScaler = undefined;
      if (this.downScaler === scaler) this.downScaler = undefined;
      return op(this.getScaler(sourceWidth, targetWidth));
    }
  }

  private getScaler(sourceWidth = 0, targetWidth = 0): Scaler {
    const hardware = this.hardwareContext ? { hardware: this.hardwareContext } : {};
    if (targetWidth > sourceWidth) {
      this.upScaler ??= new Scaler({ ...hardware, flags: SWS_BICUBIC, idleTimeout: GRAPH_IDLE_MS });
      return this.upScaler;
    }
    this.downScaler ??= new Scaler({ ...hardware, flags: SWS_AREA, idleTimeout: GRAPH_IDLE_MS });
    return this.downScaler;
  }
}
