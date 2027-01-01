import { GOP_REGEX, SOURCE_BACKCHANNEL_REGEX, SOURCE_HANDSHAKE_TIMEOUT_REGEX, SOURCE_TIMEOUT_REGEX } from '../api/utils/regex.js';

import type { RTSPUrlOptions, SnapshotUrlOptions } from '@camera.ui/sdk';
import type { CameraInputSettings } from '@camera.ui/sdk/internal';
import type { DBCamera } from '../api/database/types.js';
import type { OnvifVideoSource } from '../services/config/types.js';

const NO_VIDEO_FLAG = '#noVideo';
const NO_AUDIO_FLAG = '#noAudio';
const NO_BACKCHANNEL_FLAG = '#noBackchannel';
const BACKCHANNEL_FLAG = '#backchannel=1';
const BACKCHANNEL_OFF_FLAG = '#backchannel=0';
const BACKCHANNEL_SCHEMES = ['rtsp://', 'rtsps://', 'cui://', 'onvif://'];
const CUI_STREAM_URL_REGEX = /^cui:\/\/127\.0\.0\.1:\d+\/api\/cameras\/streams\/[^?#]*/;
const CUI_TALK_URL_REGEX = /^cui:\/\/(?:talk|127\.0\.0\.1:\d+\/api\/cameras\/streams\/[^/?#]+\/[^/?#]+\/talk)(?:[?#]|$)/;
const TALK_ONLY_FLAGS = [NO_VIDEO_FLAG, NO_AUDIO_FLAG];
const STREAM_TOKEN_QUERY_REGEX = /\?token=[^#]*/;
const URL_DELIMITERS = /[\p{Cc} #?%\\]|\/(?=\.)/gu;
const ONVIF_PROFILE_ROLES = ['high-resolution', 'mid-resolution', 'low-resolution'];

export interface SourceUrlFlags {
  preload: boolean;
  muted?: boolean;
  backchannelDisabled?: boolean;
  timeout?: number;
  handshakeTimeout?: number;
}

export function applySourceUrlFlags(url: string, source: SourceUrlFlags): string {
  if (source.preload && !GOP_REGEX.test(url)) {
    url += '#gop=1';
  } else if (!source.preload && GOP_REGEX.test(url)) {
    url = url.replace(GOP_REGEX, '');
  }

  if (source.muted && !url.includes(NO_AUDIO_FLAG)) {
    url += NO_AUDIO_FLAG;
  } else if (!source.muted && url.includes(NO_AUDIO_FLAG)) {
    url = url.replace(NO_AUDIO_FLAG, '');
  }

  if (source.backchannelDisabled) {
    if (!url.includes(NO_BACKCHANNEL_FLAG)) url += NO_BACKCHANNEL_FLAG;
    url = url.replace(BACKCHANNEL_FLAG, '');
  } else if (url.includes(NO_BACKCHANNEL_FLAG)) {
    url = url.replace(NO_BACKCHANNEL_FLAG, '').replace(BACKCHANNEL_OFF_FLAG, '');
  }

  url = applyNumberFlag(url, SOURCE_TIMEOUT_REGEX, 'timeout', source.timeout);
  url = applyNumberFlag(url, SOURCE_HANDSHAKE_TIMEOUT_REGEX, 'handshake_timeout', source.handshakeTimeout);

  if (BACKCHANNEL_SCHEMES.some((scheme) => url.startsWith(scheme)) && !SOURCE_BACKCHANNEL_REGEX.test(url)) {
    url += source.backchannelDisabled ? BACKCHANNEL_OFF_FLAG : BACKCHANNEL_FLAG;
  }

  return url;
}

export interface SourceState {
  disabled?: boolean;
  unavailable?: boolean;
}

export interface GeneratedSource extends SourceUrlFlags {
  name: string;
  role: string;
  urls: string[];
}

export function generatedSourceUrls(cameraId: string, port: number, source: GeneratedSource): string[] {
  return source.urls.map((url) => {
    if (!url.startsWith('cui://')) {
      return applySourceUrlFlags(url, source);
    }
    const base = `cui://127.0.0.1:${port}/api/cameras/streams/${cameraId}/${source.name}`;
    if (!isTalkUrl(url)) {
      return applySourceUrlFlags(base, source);
    }
    const talk = applySourceUrlFlags(`${base}/talk`, source);
    return talk + TALK_ONLY_FLAGS.filter((flag) => !talk.includes(flag)).join('');
  });
}

export function isTalkUrl(url: string): boolean {
  return CUI_TALK_URL_REGEX.test(url);
}

export function mentionsCompanion(text: string): boolean {
  return text.includes('#cameraui') || text.toLowerCase().includes('%23cameraui');
}

export function isCommandSource(url: string): boolean {
  return /^\s*(exec|echo|expr):/i.test(url);
}

export function go2rtcStreamUrls(sourceName: string, source: GeneratedSource, urls: string[], streamToken: string): string[] {
  const companion = `ffmpeg:${sourceName}#cameraui#audio=pcma#audio=opus#audio=aac#noVideo#noBackchannel#requirePrevAudio`;
  const isCompanion = (url: string): boolean => url.startsWith('ffmpeg:') && url.includes('#cameraui');

  const own = urls.filter((url) => !isCompanion(url)).map((url) => withStreamToken(url, streamToken));
  if (source.muted || source.role === 'snapshot') {
    return own;
  }
  return [...own, companion];
}

export function stripStreamToken(url: string): string {
  return CUI_STREAM_URL_REGEX.test(url) ? url.replace(STREAM_TOKEN_QUERY_REGEX, '') : url;
}

function withStreamToken(url: string, token: string): string {
  const base = CUI_STREAM_URL_REGEX.exec(url)?.[0];
  if (!base) {
    return url;
  }
  return `${base}?token=${token}${stripStreamToken(url).slice(base.length)}`;
}

function applyNumberFlag(url: string, regex: RegExp, name: string, value: number | undefined): string {
  const flag = value && value > 0 ? `#${name}=${Math.round(value)}` : '';
  if (regex.test(url)) {
    return url.replace(regex, flag);
  }
  return url + flag;
}

export function buildTargetUrl(rtspUrl: string, options: RTSPUrlOptions): string {
  const url = new URL(rtspUrl);
  const auth = url.username ? `${url.username}${url.password ? `:${url.password}` : ''}@` : '';
  const baseUrl = `${url.protocol}//${auth}${url.host}${url.pathname}`;

  const { video = true, audio = true, audioSingleTrack = true, backchannel = false, timeout = 15, gop = true } = options;
  const validatedTimeout = Math.min(Math.max(5, timeout), 30);

  const params: string[] = [];

  if (video) {
    params.push('video');
  }

  if (audio) {
    if (typeof audio === 'boolean') {
      params.push('audio');
    } else if (Array.isArray(audio)) {
      if (audioSingleTrack) {
        params.push(`audio=${audio.join(',')}`);
      } else {
        audio.forEach((codec) => {
          params.push(`audio=${codec}`);
        });
      }
    } else {
      params.push(`audio=${audio}`);
    }
  }

  if (backchannel) {
    params.push('backchannel=opus,pcma,pcmu');
  }

  if (gop) {
    params.push('gop=1');
  } else {
    params.push('gop=0');
  }

  params.push(`timeout=${validatedTimeout}`);

  return `${baseUrl}?${params.join('&')}`;
}

export function buildSnapshotUrl(cameraName: string, sourceName: string, snapshotUrl: string, options: SnapshotUrlOptions): string {
  const url = new URL(snapshotUrl);
  const baseUrl = `${url.protocol}//${url.host}${url.pathname}`;

  const { width, height, rotate, cache, hw, gop = true } = options;

  const params: string[] = [];

  const source = createSourceName(cameraName, sourceName);
  params.push(`src=${encodeURIComponent(source)}`);

  if (width && width > 0) {
    params.push(`w=${width}`);
  }

  if (height && height > 0) {
    params.push(`h=${height}`);
  }

  if (rotate) {
    params.push(`rotate=${rotate}`);
  }

  if (cache) {
    params.push(`cache=${cache}`);
  }

  if (hw) {
    params.push(`hw=${hw}`);
  }

  if (gop) {
    params.push('gop=1');
  } else {
    params.push('gop=0');
  }

  return `${baseUrl}?${params.join('&')}`;
}

export function normalizeCameraName(name: string): string {
  return name.replace(URL_DELIMITERS, '_').toLowerCase();
}

export function createSourceName(cameraName: string, sourceName: string): string {
  return `cui_${normalizeCameraName(cameraName)}_${normalizeCameraName(sourceName)}`;
}

export function activeSources(camera: Pick<DBCamera, 'sources'>): CameraInputSettings[] {
  return camera.sources.filter(isActiveSource);
}

export function isActiveSource(source: SourceState): boolean {
  return !source.disabled && !source.unavailable;
}

export function sharesPairing(urls: string[], others: string[]): boolean {
  const homekit = new Set(others.map(homekitAddress).filter(Boolean));
  return urls.some((url) => homekit.has(homekitAddress(url)));
}

export function isPluginServed(source: { urls: string[] }): boolean {
  return source.urls.some((url) => url.startsWith('cui://'));
}

export function streamNames(camera: Pick<DBCamera, 'name' | 'sources'>): string[] {
  return camera.sources.map((source) => createSourceName(camera.name, source.name));
}

export function onvifVideoSources(cameras: DBCamera[]): OnvifVideoSource[] {
  return cameras
    .filter((camera) => !camera.disabled)
    .map((camera) => {
      const port = onvifExportPort(camera);
      return {
        token: camera._id,
        name: camera.name,
        profiles: ONVIF_PROFILE_ROLES.flatMap((role) =>
          activeSources(camera)
            .filter((source) => source.role === role)
            .map((source) => createSourceName(camera.name, source.name)),
        ),
        ...(port && { listen: `:${port}` }),
      };
    })
    .filter((videoSource) => videoSource.profiles.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function onvifExportPort(camera: DBCamera): number | undefined {
  return camera.exportSettings.onvif ? camera.exportSettings.onvifPort : undefined;
}

export function streamSources(camera: DBCamera): CameraInputSettings[] {
  if (camera.disabled) return [];
  return activeSources(camera).filter((source) => source.role !== 'snapshot');
}

function homekitAddress(url: string): string | undefined {
  return url.startsWith('homekit:') ? url.split('#')[0] : undefined;
}

function rtmpSources(camera: DBCamera): CameraInputSettings[] {
  return camera.exportSettings.rtmp ? streamSources(camera) : [];
}

export function rtmpStreams(cameras: DBCamera[], configStreams: string[]): string[] {
  const offered = cameras.flatMap((camera) => rtmpSources(camera).map((source) => createSourceName(camera.name, source.name)));
  // streams the user added to the config have no switch and stay reachable
  const own = configStreams.filter((name) => !name.startsWith('cui_'));

  return [...offered, ...own].sort();
}
