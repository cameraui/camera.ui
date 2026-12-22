import { IS_DEV, IS_ELECTRON } from '@camera.ui/common/utils';
import { execFile } from 'node:child_process';

import { deviceChecks, listNodes, nodeState } from './devices.js';
import { msg } from './message.js';

import type { NodeState } from './devices.js';
import type { Check, CheckStatus, DeviceCodec, DeviceProbe, DiagnosticMessage, EncodeCodec, ProbeListing, ProbeResult, ProbeTarget, Section, Text } from './types.js';

const PROBE_TIMEOUT_MS = 20_000;
const CODEC_NAMES: Record<DeviceCodec, string> = { h264: 'H.264', hevc: 'H.265', hevc10: 'H.265 10 bit', mjpeg: 'MJPEG' };
const HELPER_TYPES = new Set(['opencl', 'amf']);

interface ProbeRun<T> {
  result?: T;
  error?: string;
  problem?: 'crashed' | 'timeout';
}

export interface HardwareCheck {
  section: Section;
  auto?: string;
  ffmpeg?: string;
}

export async function checkHardware(probePath: string, used: ProbeTarget[]): Promise<HardwareCheck> {
  const listing = (await runProbe<ProbeListing>(probePath, [])).result;
  const auto = listing?.auto;
  const inUse = used.map((target) => (target.type === 'auto' ? { type: auto ?? 'cpu' } : target)).filter((target) => target.type !== 'cpu');

  const targets = new Map<string, ProbeTarget>();
  for (const type of listing?.types ?? []) if (!HELPER_TYPES.has(type)) targets.set(targetKey({ type }), { type });
  for (const target of inUse) targets.set(targetKey(target), target);

  const probes: DeviceProbe[] = [];
  for (const target of targets.values()) probes.push(await probeDevice(probePath, target));

  const usedKeys = new Set(inUse.map(targetKey));
  const isUsed = (probe: DeviceProbe) => usedKeys.has(targetKey(probe));
  const shown = probes.filter((probe) => decodesAnything(probe) || probe.problem !== undefined || isUsed(probe));
  const alternative = shown.find((probe) => !isUsed(probe) && worksFor(probe))?.type;
  const unavailable = probes.filter((probe) => !shown.includes(probe)).map((probe) => probe.type);
  const nodes = deviceNodes();

  const checks: Check[] = [{ label: msg('auto'), status: auto ? 'ok' : 'info', value: auto ?? msg('auto_none') }];
  if (nodes.length) {
    const locked = nodes.find((node) => node.state !== 'ok');
    checks.push({
      label: msg('device_nodes'),
      status: auto ? 'info' : 'warning',
      value: nodes.map(({ path, state }) => (state === 'ok' ? path : msg(state === 'blocked' ? 'device_blocked' : 'no_access', { path }))),
      hint: auto ? undefined : locked ? msg(locked.state === 'blocked' ? 'device_blocked_hint' : 'no_access_hint') : msg('no_hardware_hint'),
    });
  }
  checks.push({
    label: msg('snapshots'),
    status: listing?.snapshot === 'ok' ? 'ok' : 'error',
    value: msg(listing?.snapshot === 'ok' ? 'snapshots_ok' : 'snapshots_failed'),
    hint: listing?.snapshot === 'ok' ? undefined : msg('snapshots_hint'),
  });
  checks.push(...(await deviceChecks(auto !== undefined)));
  checks.push(...shown.map((probe) => deviceCheck(probe, isUsed(probe), alternative)));
  if (unavailable.length) checks.push({ label: msg('unavailable'), status: 'info', value: unavailable.join(', ') });

  return { section: { id: 'hardware', checks }, auto, ffmpeg: listing?.ffmpeg };
}

function deviceCheck(probe: DeviceProbe, used: boolean, alternative?: string): Check {
  const value = deviceResult(probe);
  if (probe.error) value.push(msg('driver_says', { message: probe.error }));
  const status = deviceStatus(probe, used);

  return {
    label: probe.device ? `${probe.type} (${probe.device})` : probe.type,
    status,
    value,
    hint: status === 'error' || status === 'warning' ? (alternative ? msg('switch_decoder', { alternative }) : msg('switch_decoder_cpu')) : undefined,
  };
}

function deviceResult(probe: DeviceProbe): Text[] {
  if (probe.problem) return [msg(probe.problem === 'crashed' ? 'probe_crashed' : 'probe_timeout')];
  if (!probe.opened) return [msg('not_open')];

  const parts: Text[] = [];
  const add = (key: DiagnosticMessage, results: Partial<Record<DeviceCodec | EncodeCodec, ProbeResult>>, wanted: ProbeResult) => {
    const codecs = codecsWith(results, wanted);
    if (codecs.length) parts.push(msg(key, { codecs: codecs.join(', ') }));
  };
  add('decodes', probe.decode, 'ok');
  add('decode_failed', probe.decode, 'failed');
  add('crop_failed', probe.crop, 'failed');
  if (codecsWith(probe.crop, 'ok').length && !codecsWith(probe.crop, 'failed').length) parts.push(msg('crop_ok'));
  if (probe.snapshot) parts.push(msg(probe.snapshot === 'ok' ? 'snapshots_ok' : 'snapshots_failed'));
  add('encodes', probe.encode, 'ok');
  add('encode_failed', probe.encode, 'failed');
  return parts;
}

function deviceStatus(probe: DeviceProbe, used: boolean): CheckStatus {
  if (worksFor(probe)) return codecsWith(probe.decode, 'failed').length && used ? 'warning' : 'ok';
  return used ? 'error' : 'info';
}

function decodesAnything(probe: DeviceProbe): boolean {
  return Object.values(probe.decode).some((result) => result !== 'unsupported');
}

function worksFor(probe: DeviceProbe): boolean {
  if (!probe.opened || probe.problem || probe.decode.h264 !== 'ok' || probe.snapshot === 'failed') return false;
  const cropsWrong = Object.entries(probe.crop).some(([codec, result]) => codec !== 'mjpeg' && result === 'failed');
  return probe.decode.hevc !== 'failed' && !cropsWrong;
}

function codecsWith(results: Partial<Record<DeviceCodec | EncodeCodec, ProbeResult>>, wanted: ProbeResult): string[] {
  return (Object.keys(CODEC_NAMES) as DeviceCodec[]).filter((codec) => results[codec] === wanted).map((codec) => CODEC_NAMES[codec]);
}

function targetKey(target: ProbeTarget): string {
  return `${target.type}|${target.device ?? ''}`;
}

async function probeDevice(probePath: string, target: ProbeTarget): Promise<DeviceProbe> {
  const { result, error, problem } = await runProbe<DeviceProbe>(probePath, [target.type, ...(target.device ? [target.device] : [])]);
  if (result) return result.opened ? result : { ...result, error };
  return { ...target, opened: false, decode: {}, crop: {}, encode: {}, error, problem: problem ?? 'crashed' };
}

function runProbe<T>(probePath: string, args: string[]): Promise<ProbeRun<T>> {
  const execArgs = IS_DEV && !IS_ELECTRON ? ['--import=tsx'] : [];
  const env = IS_ELECTRON ? { ...process.env, ELECTRON_RUN_AS_NODE: '1' } : process.env;

  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [...execArgs, probePath, ...args],
      { env, timeout: PROBE_TIMEOUT_MS, killSignal: 'SIGKILL', windowsHide: true },
      (failure, stdout, stderr) => {
        resolve({ result: parseResult<T>(stdout), error: driverMessage(stderr), problem: failure ? (failure.killed ? 'timeout' : 'crashed') : undefined });
      },
    );
  });
}

function parseResult<T>(stdout: string): T | undefined {
  const line = stdout.split('\n').findLast((entry) => entry.startsWith('{'));
  try {
    return line ? (JSON.parse(line) as T) : undefined;
  } catch {
    return undefined;
  }
}

function driverMessage(stderr: string): string | undefined {
  const line = stderr.split('\n').findLast((entry) => /^\[.+ @ [^\]]+\]/.test(entry));
  return line
    ?.replace(/^(\[[^\]]+\]\s*)+/, '')
    .replace(/(?:[A-Za-z]:\\|\/(?!dev\/|usr\/|lib\/))[^\s:'"]*[\\/][^\s:'"]*/g, '...')
    .trim()
    .slice(0, 160);
}

function deviceNodes(): { path: string; state: NodeState }[] {
  if (process.platform !== 'linux') return [];
  return [...listNodes('/dev/dri', 'renderD'), ...listNodes('/dev', 'nvidia'), ...listNodes('/dev', 'mpp_service'), ...listNodes('/dev', 'rkvdec')]
    .filter((path) => !path.includes('nvidia-'))
    .map((path) => ({ path, state: nodeState(path) }));
}
