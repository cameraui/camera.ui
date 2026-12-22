import { Decoder, Demuxer, HardwareContext, Scaler } from 'node-av/api';
import { AV_LOG_ERROR } from 'node-av/constants';
import { ffmpegVersion } from 'node-av/ffmpeg';
import { Codec, Log } from 'node-av/lib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { withPicture } from '../utils/image.js';

import type { FFDecoderCodec, FFEncoderCodec, FFHWDeviceType } from 'node-av/constants';
import type { Frame } from 'node-av/lib';
import type { DeviceCodec, DeviceProbe, EncodeCodec, ProbeListing, ProbeResult } from './types.js';

const CLIPS: DeviceCodec[] = ['h264', 'hevc', 'hevc10', 'mjpeg'];
const CLIP_DIR = join(dirname(fileURLToPath(import.meta.url)), 'clips');
const RESIZE = { width: 160, height: 160 };
const HARDWARE_CODEC = { h264: 'h264', hevc: 'hevc', hevc10: 'hevc', mjpeg: 'mjpeg' } as const;
const SNAPSHOT = { width: 640, height: 360 };
const MAX_DRIVER_DIFFERENCE = 10;
const MAX_JPEG_DIFFERENCE = 30;

async function firstFrame(codec: DeviceCodec, hardware?: HardwareContext): Promise<Frame | undefined> {
  await using input = await Demuxer.open(join(CLIP_DIR, `${codec}.mp4`));
  const stream = input.video();
  if (!stream) return undefined;

  using decoder = await Decoder.create(stream, { hardware });
  let first: Frame | undefined;
  for await (const frame of decoder.frames(input.packets(stream.index))) {
    if (!frame) continue;
    if (first) frame.free();
    else first = frame;
  }
  return first;
}

function meanDifference(a: Buffer, b: Buffer): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}

async function cropsRight(frame: Frame, codec: DeviceCodec, hardware: HardwareContext): Promise<boolean> {
  using reference = await firstFrame(codec);
  if (!reference) return false;

  using software = new Scaler();
  using scaler = new Scaler({ hardware });
  const { width, height } = reference;
  const full = await software.toBuffer(reference, { resize: RESIZE, format: 'rgb' });
  const regions = [
    { x: width >> 1, y: 0, width: width >> 2, height: height >> 2 },
    { x: width >> 3, y: height >> 1, width: width >> 1, height: height >> 1 },
  ];

  for (const crop of regions) {
    const expected = await software.toBuffer(reference, { crop, resize: RESIZE, format: 'rgb' });
    const actual = await scaler.toBuffer(frame, { crop, resize: RESIZE, format: 'rgb' });
    // drivers scale a little differently, so compare against the uncropped picture instead of a fixed limit
    if (meanDifference(actual, expected) * 2 > meanDifference(actual, full)) return false;
  }
  return true;
}

async function probeCodec(codec: DeviceCodec, hardware: HardwareContext, probe: DeviceProbe): Promise<void> {
  const decoder = hardware.getDecoderCodec(HARDWARE_CODEC[codec]);
  if (!decoder) {
    probe.decode[codec] = 'unsupported';
    return;
  }

  using frame = await firstFrame(codec, hardware).catch(() => undefined);
  if (!frame?.isHwFrame()) {
    probe.decode[codec] = frame && codec === 'mjpeg' ? 'unsupported' : 'failed';
    return;
  }
  probe.decode[codec] = 'ok';
  if (codec === 'h264') probe.snapshot = await probeSnapshot(frame, hardware);
  probe.crop[codec] = (await cropsRight(frame, codec, hardware).catch(() => false)) ? 'ok' : 'failed';
}

async function probeSnapshot(frame: Frame, hardware?: HardwareContext): Promise<ProbeResult> {
  try {
    using reference = await firstFrame('h264');
    using software = new Scaler();
    using scaler = new Scaler({ hardware });
    if (!reference) return 'failed';

    const picture = async (from: Scaler, source: Frame) =>
      withPicture(await from.toJpeg(source, { resize: SNAPSHOT, quality: 90 }), (decoded) => software.toBuffer(decoded, { resize: RESIZE, format: 'rgb' }));

    const actual = await picture(scaler, frame);
    const expected = hardware ? await picture(software, reference) : await software.toBuffer(reference, { resize: RESIZE, format: 'rgb' });
    return actual && expected && meanDifference(actual, expected) < (hardware ? MAX_DRIVER_DIFFERENCE : MAX_JPEG_DIFFERENCE) ? 'ok' : 'failed';
  } catch {
    return 'failed';
  }
}

function probeEncoder(codec: EncodeCodec, hardware: HardwareContext): ProbeResult {
  const encoder = hardware.getEncoderCodec(codec);
  if (!encoder) return 'unsupported';
  const decoder = hardware.getDecoderCodec('h264') ?? Codec.findDecoderByName('h264' as FFDecoderCodec);
  return decoder && hardware.testEncoder(decoder, encoder.name as FFEncoderCodec) ? 'ok' : 'failed';
}

async function probeDevice(type: string, device?: string): Promise<DeviceProbe> {
  const probe: DeviceProbe = { type, device, opened: false, decode: {}, crop: {}, encode: {} };
  const hardware = HardwareContext.create(type as FFHWDeviceType, device);
  if (!hardware) return probe;

  probe.opened = true;
  for (const codec of CLIPS) await probeCodec(codec, hardware, probe);
  for (const codec of ['h264', 'hevc'] as const) probe.encode[codec] = probeEncoder(codec, hardware);
  return probe;
}

async function list(): Promise<ProbeListing> {
  const auto = HardwareContext.auto();
  using frame = await firstFrame('h264').catch(() => undefined);
  return { snapshot: frame ? await probeSnapshot(frame) : 'failed', types: HardwareContext.listAvailable(), auto: auto?.deviceTypeName, ffmpeg: ffmpegVersion() };
}

Log.setLevel(AV_LOG_ERROR);

const [type, device] = process.argv.slice(2);
const result = type ? await probeDevice(type, device) : await list();
process.stdout.write(`\n${JSON.stringify(result)}\n`, () => process.exit(0));
