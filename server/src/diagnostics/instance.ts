import { CamerasService } from '../api/services/cameras.service.js';
import { PluginsService } from '../api/services/plugins.service.js';
import { streamInfoFromOffers } from '../camera/utils.js';
import { inject } from '../container.js';
import { PLUGIN_STATUS } from '../plugins/types.js';
import { activeSources, createSourceName } from '../utils/camera.js';
import { msg } from './message.js';
import { sourceReachable } from './network.js';

import type { DBCamera } from '../api/database/types.js';
import type { FrameWorkerPerfSnapshot } from '../camera/decoder/types.js';
import type { Plugin } from '../plugins/plugin.js';
import type { WorkerInfo } from '../workers/types.js';
import type { Check, ProbeTarget, Section, Text } from './types.js';

const MAX_OPEN_CAMERAS = 8;
const DETECTION_TYPES = [
  'motion',
  'object',
  'objectAssist',
  'audio',
  'face',
  'faceEmbedder',
  'personEmbedder',
  'licensePlate',
  'segmenter',
  'classifier',
  'clip',
] as const;

export function usedDecoders(): ProbeTarget[] {
  return new CamerasService()
    .list()
    .filter((camera) => !camera.disabled && !camera.workerAgentId)
    .map((camera) => {
      const decoder = camera.frameWorkerSettings.decoder;
      return { type: decoder?.hardware ?? 'auto', device: decoder?.device?.trim() };
    });
}

export function checkPlugins(): Section {
  const workers = inject('workerManager').getWorkers();
  const plugins = new PluginsService().listPlugins();
  const checks = plugins.map((plugin) => pluginCheck(plugin, workers));
  return { id: 'plugins', checks: checks.length ? checks : [{ label: msg('plugins'), status: 'info', value: msg('none_installed') }] };
}

export function checkWorkers(): Section | undefined {
  const workers = inject('workerManager').getWorkers();
  if (!workers.length) return undefined;

  return {
    id: 'workers',
    checks: workers.map((worker, index) => {
      const version = worker.version ?? '?';
      const behind = worker.online && worker.versionMismatch === true;
      return {
        label: msg('worker_label', { number: index + 1 }),
        name: worker.name,
        status: worker.online && !behind ? 'ok' : 'warning',
        value: [
          worker.online ? msg('worker_online', { version, count: worker.cameras.length }) : msg('worker_offline', { version }),
          ...(worker.system ? [worker.system.os, worker.system.gpu ?? ''].filter(Boolean) : []),
        ],
        hint: behind ? msg('worker_version_hint') : worker.online ? undefined : msg('worker_offline_hint'),
      };
    }),
  };
}

export async function checkCameras(): Promise<Section> {
  const cameras = new CamerasService().list();
  if (!cameras.length) return { id: 'cameras', checks: [{ label: msg('cameras'), status: 'info', value: msg('none_set_up') }] };

  const checks: Check[] = [];
  for (let i = 0; i < cameras.length; i += MAX_OPEN_CAMERAS) {
    checks.push(...(await Promise.all(cameras.slice(i, i + MAX_OPEN_CAMERAS).map((camera, offset) => cameraCheck(camera, i + offset + 1)))));
  }
  return { id: 'cameras', checks };
}

function pluginCheck(plugin: Plugin, workers: WorkerInfo[]): Check {
  const version = plugin.info.installedVersion ?? '?';
  const { status, workerAgentId } = plugin.worker;
  const check: Check = { label: plugin.pluginName, status: 'ok', value: msg('plugin_running', { version }) };

  if (status === PLUGIN_STATUS.DISABLED || plugin.info.disabled) {
    check.status = 'info';
    check.value = msg('plugin_disabled', { version });
    return check;
  }

  if (status === PLUGIN_STATUS.STARTING) {
    check.status = 'info';
    const agentId = new PluginsService().getPluginDbByName(plugin.pluginName)?.workerAgentId;
    const waitsFor = workers.findIndex((entry) => entry.agentId === agentId && !entry.online);
    check.value = waitsFor >= 0 ? msg('plugin_waiting', { version, worker: `Worker ${waitsFor + 1}` }) : msg('plugin_starting', { version });
  } else if (status !== PLUGIN_STATUS.STARTED && status !== PLUGIN_STATUS.READY) {
    check.status = 'error';
    check.value = msg('plugin_stopped', { version });
    check.hint = msg(stoppedHint(status));
  }

  const worker = workers.findIndex((entry) => entry.agentId === workerAgentId);
  if (worker >= 0) check.value = [check.value as Text, msg('plugin_on_worker', { worker: `Worker ${worker + 1}` })];
  return check;
}

function stoppedHint(status: PLUGIN_STATUS) {
  switch (status) {
    case PLUGIN_STATUS.INCOMPATIBLE:
      return 'plugin_incompatible_hint';
    case PLUGIN_STATUS.UPDATE_REQUIRED:
      return 'plugin_update_hint';
    case PLUGIN_STATUS.SERVER_UPDATE_REQUIRED:
      return 'server_update_hint';
    default:
      return 'plugin_stopped_hint';
  }
}

async function cameraCheck(camera: DBCamera, number: number): Promise<Check> {
  const check: Check = { label: msg('camera_label', { number }), name: camera.name, status: 'ok' };
  if (camera.disabled) return { ...check, status: 'info', value: msg('camera_disabled') };

  const controller = inject('api').getCamera(camera._id);
  const online = (controller?.connected ?? false) && (await reachable(camera));
  const model = [camera.info.manufacturer, camera.info.model].filter(Boolean).join(' ');
  const value: Text[] = [msg(online ? 'online' : 'offline')];
  if (model) value.push(model);
  if (!online) return { ...check, status: 'error', value, hint: msg('offline_hint') };

  const failed = addStreams(camera, value);
  if (failed) Object.assign(check, { status: 'warning', hint: msg('stream_error_hint') });

  const perf = await controller?.frameWorker.getPerfSnapshot();
  if (perf && addDetection(camera, perf, value)) Object.assign(check, { status: 'warning', hint: msg('decoder_fallback_hint') });
  value.push(...detectionPlugins(camera));
  return { ...check, value };
}

async function reachable(camera: DBCamera): Promise<boolean> {
  if (camera.workerAgentId) return true;
  const go2rtc = inject('go2rtcState');
  const sources = activeSources(camera);
  if (sources.some((source) => go2rtc.get(createSourceName(camera.name, source.name))?.status === 'connected')) return true;

  const results = await Promise.all(sources.filter((source) => source.role !== 'snapshot').map((source) => sourceReachable(source.urls)));
  return !results.includes(false) || results.includes(true);
}

function addStreams(camera: DBCamera, value: Text[]): boolean {
  const go2rtc = inject('go2rtcState');
  let failed = false;

  for (const source of activeSources(camera)) {
    if (source.role === 'snapshot') continue;
    const name = createSourceName(camera.name, source.name);
    if (go2rtc.get(name)?.status === 'error') {
      failed = true;
      value.push(msg('stream_error', { role: source.role }));
      continue;
    }
    const video = streamInfoFromOffers(go2rtc.offers(name))?.video[0];
    if (video) value.push(`${source.role}: ${[video.codec, video.properties.profile].filter(Boolean).join(' ')}`);
  }
  return failed;
}

function addDetection(camera: DBCamera, perf: FrameWorkerPerfSnapshot, value: Text[]): boolean {
  let fellBack = false;

  if (perf.decoder) {
    const settings = camera.frameWorkerSettings;
    const configured = (camera.workerAgentId ? (settings.workerDecoder ?? settings.decoder) : settings.decoder)?.hardware ?? 'auto';
    const { inUse, width } = perf.decoder;
    fellBack = configured !== 'auto' && configured !== inUse;
    value.push(msg('detection_stream', { width: String(width) }));
    value.push(fellBack ? msg('decoder_fallback', { decoder: inUse, configured }) : msg('decoder_used', { decoder: inUse }));
  }
  return fellBack;
}

function detectionPlugins({ assignments }: DBCamera): Text[] {
  const assigned = DETECTION_TYPES.flatMap((type) => [assignments[type] ?? []].flat().map(({ name }) => ({ type, name })));
  return [...Map.groupBy(assigned, ({ name }) => name)].map(([plugin, entries]) => msg('detects', { plugin, types: entries.map(({ type }) => type).join(', ') }));
}
