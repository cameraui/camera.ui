/* eslint-disable @stylistic/max-len */
import { setAudioSessionUse } from '@camera.ui/browser';

import type { InterfaceTexts } from '@camera.ui/locales/interface';
import type { CheckStatus } from '@shared/types';

type DeviceText = keyof InterfaceTexts['diagnostics']['device'];

export type DeviceCheckId = 'secure' | 'decoder' | 'mse' | 'drawing' | 'audio' | 'microphone';

export interface DeviceCheck {
  id: DeviceCheckId;
  status: CheckStatus;
  value: DeviceText;
  params?: Record<string, string>;
  hint?: DeviceText;
}

interface Keyframe {
  name: string;
  codec: string;
  data: string;
}

// one 320x240 picture each
const H264: Keyframe = {
  name: 'H.264',
  codec: 'avc1.42c00b',
  data: 'AAAAAWdCwAvZAUH7ARAAAAMAEAAAAwAg8UKkgAAAAAFoy4ESyAAAAWWIhAV8RigACG9HAAEf2OAAIvknJycnJycnJycRigACZ3HAAE1qOAAJVcnJycnJycnJydddddddddddPXXXXXXXXXXXXXXXXXXXT111111111111111111109dddddddddddddddddddPXXXXXXXXXXXXXXXXXXXT111111111111111111109ddddddddc0EwOAAIBgALggAAgHgAyEAAEAQAVNbW1tbW1tbW1pgnrrrrrrrrrmxQACMca1tbW1tbW1tbWuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuvA=',
};
const H265: Keyframe = {
  name: 'H.265',
  codec: 'hev1.1.6.L60.B0',
  data: 'AAAAAUABDAH//wFgAAADAJAAAAMAAAMAPJWYCQAAAAFCAQEBYAAAAwCQAAADAAADADygCggPFllZpJMrwFoCAAADAAIAAAMAAhAAAAABRAHBcrRiQAAAASgBryyGjYHg6wIBb73bf+SnkO6rSLJL+ngGP/R/+kqsnnKx/detJIQXAH5Apf+vkC0of/m6Ra8e+SLO2mehANKrsReQkM0BXiTAABHQhwAAAwAAAwAF3A==',
};
const WIDTH = 320;
const HEIGHT = 240;
const ANSWER_MS = 3_000;
const LISTEN_MS = 1_200;

export async function checkDevice(): Promise<DeviceCheck[]> {
  // first, a browser only starts sound right after the click
  const audio = await checkAudio();
  const [decoder, drawing, microphone] = await Promise.all([checkDecoder(), checkDrawing(), checkMicrophone()]);
  return [checkSecure(), decoder, checkMse(), drawing, audio, microphone];
}

function checkSecure(): DeviceCheck {
  return window.isSecureContext ? { id: 'secure', status: 'ok', value: 'secure_ok' } : { id: 'secure', status: 'warning', value: 'secure_missing', hint: 'secure_hint' };
}

async function checkDecoder(): Promise<DeviceCheck> {
  if (typeof VideoDecoder === 'undefined') {
    return { id: 'decoder', status: 'error', value: 'decoder_missing', hint: window.isSecureContext ? 'decoder_missing_hint' : undefined };
  }

  const [h264, h265, jpeg] = await Promise.all([decodes(H264), decodes(H265), drawsJpeg()]);
  const results: [string, boolean][] = [
    [H264.name, h264],
    [H265.name, h265],
    ['JPEG', jpeg],
  ];
  const works = results.filter(([, ok]) => ok).map(([name]) => name);
  const fails = results.filter(([, ok]) => !ok).map(([name]) => name);
  if (!fails.length) return { id: 'decoder', status: 'ok', value: 'decoder_ok', params: { codecs: works.join(', ') } };

  const params = { codecs: works.join(', ') || '-', failed: fails.join(', ') };
  if (!h264) return { id: 'decoder', status: 'error', value: 'decoder_partly', params, hint: 'decoder_h264_hint' };
  return { id: 'decoder', status: jpeg ? 'info' : 'warning', value: 'decoder_partly', params, hint: h265 ? undefined : 'decoder_h265_hint' };
}

async function decodes({ codec, data }: Keyframe): Promise<boolean> {
  let pictures = 0;
  let decoder: VideoDecoder | undefined;
  try {
    decoder = new VideoDecoder({
      output: (frame) => {
        pictures++;
        frame.close();
      },
      error: () => {},
    });
    decoder.configure({ codec, codedWidth: WIDTH, codedHeight: HEIGHT });
    decoder.decode(new EncodedVideoChunk({ type: 'key', timestamp: 0, data: Uint8Array.from(atob(data), (char) => char.charCodeAt(0)) }));
    await inTime(decoder.flush());
  } catch {
    // an unknown codec ends here
  }
  if (decoder && decoder.state !== 'closed') decoder.close();
  return pictures > 0;
}

async function drawsJpeg(): Promise<boolean> {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    canvas.getContext('2d')?.fillRect(0, 0, WIDTH, HEIGHT);
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg'));
    if (!jpeg) return false;

    const bitmap = await createImageBitmap(jpeg);
    const frame = new VideoFrame(bitmap, { timestamp: 0 });
    const right = frame.codedWidth === WIDTH;
    frame.close();
    bitmap.close();
    return right;
  } catch {
    return false;
  }
}

function checkMse(): DeviceCheck {
  const source = (window as { ManagedMediaSource?: typeof MediaSource }).ManagedMediaSource ?? window.MediaSource;
  const codecs = [
    ['H.264', 'avc1.640029'],
    ['H.265', 'hvc1.1.6.L153.B0'],
  ].filter(([, codec]) => source?.isTypeSupported(`video/mp4; codecs="${codec}"`));
  if (!codecs.length) return { id: 'mse', status: 'warning', value: 'mse_missing', hint: 'mse_hint' };
  return { id: 'mse', status: 'ok', value: 'mse_ok', params: { codecs: codecs.map(([name]) => name).join(', ') } };
}

async function checkDrawing(): Promise<DeviceCheck> {
  const adapter = await inTime((navigator as any)?.gpu?.requestAdapter());
  if (adapter) return { id: 'drawing', status: 'ok', value: 'drawing_gpu', params: { api: 'WebGPU' } };

  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return { id: 'drawing', status: 'info', value: 'drawing_software', hint: 'drawing_hint' };
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return { id: 'drawing', status: 'ok', value: 'drawing_gpu', params: { api: 'WebGL' } };
}

async function checkAudio(): Promise<DeviceCheck> {
  let context: AudioContext | undefined;
  try {
    context = new AudioContext();
    await inTime(context.resume());
    const startedAt = context.currentTime;
    await wait(300);
    if (context.state !== 'running' || context.currentTime <= startedAt) return { id: 'audio', status: 'warning', value: 'audio_silent', hint: 'audio_hint' };
  } catch {
    return { id: 'audio', status: 'warning', value: 'audio_missing', hint: 'audio_hint' };
  } finally {
    context?.close().catch(() => {});
  }

  const codecs = await audioCodecs();
  if (!codecs.length) return { id: 'audio', status: 'warning', value: 'audio_no_decoder', hint: window.isSecureContext ? 'audio_decoder_hint' : undefined };
  return { id: 'audio', status: 'ok', value: 'audio_ok', params: { codecs: codecs.join(', ') } };
}

async function audioCodecs(): Promise<string[]> {
  if (typeof AudioDecoder === 'undefined') return [];
  const supported = await Promise.all(
    [
      ['AAC', 'mp4a.40.2'],
      ['Opus', 'opus'],
    ].map(async ([name, codec]) => {
      const answer = await AudioDecoder.isConfigSupported({ codec, sampleRate: 48_000, numberOfChannels: 1 }).catch(() => undefined);
      return answer?.supported ? name : undefined;
    }),
  );
  return supported.filter((name) => name !== undefined);
}

async function checkMicrophone(): Promise<DeviceCheck> {
  if (!navigator.mediaDevices?.getUserMedia) return { id: 'microphone', status: 'warning', value: 'microphone_blocked' };

  const sessionOwner = {};
  setAudioSessionUse(sessionOwner, 'capture');
  let stream: MediaStream | undefined;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return (await hears(stream))
      ? { id: 'microphone', status: 'ok', value: 'microphone_ok' }
      : { id: 'microphone', status: 'warning', value: 'microphone_silent', hint: 'microphone_silent_hint' };
  } catch (error) {
    const name = (error as Error).name;
    if (name === 'NotFoundError') return { id: 'microphone', status: 'info', value: 'microphone_none' };
    if (name === 'NotAllowedError') return { id: 'microphone', status: 'warning', value: 'microphone_denied', hint: 'microphone_denied_hint' };
    return { id: 'microphone', status: 'warning', value: 'microphone_failed', params: { error: name }, hint: 'microphone_busy_hint' };
  } finally {
    for (const track of stream?.getTracks() ?? []) track.stop();
    setAudioSessionUse(sessionOwner, undefined);
  }
}

async function hears(stream: MediaStream): Promise<boolean> {
  const context = new AudioContext();
  try {
    await inTime(context.resume());
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    for (const giveUpAt = performance.now() + LISTEN_MS; performance.now() < giveUpAt; await wait(50)) {
      analyser.getFloatTimeDomainData(samples);
      if (samples.some((sample) => sample !== 0)) return true;
    }
    return false;
  } finally {
    context.close().catch(() => {});
  }
}

function inTime<T>(work: Promise<T> | undefined): Promise<T | undefined> {
  return Promise.race([work?.catch(() => undefined), wait(ANSWER_MS).then(() => undefined)]);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
