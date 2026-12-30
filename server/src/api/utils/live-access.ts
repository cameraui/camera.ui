import { inject } from '../../container.js';
import { streamNames } from '../../utils/camera.js';

import type { Access } from '../../access/access.js';
import type { DBCamera } from '../database/types.js';

export type Refusal = readonly [code: number, reason: string];

const NO_CAMERA = 'forbidden: src is not a camera stream';

export function liveRefusal(camera: DBCamera, viewer: boolean): Refusal | undefined {
  if (camera.privacy.enabled) return [4403, 'forbidden: camera is in privacy mode'];
  if (camera.disabled && viewer) return [4403, 'forbidden: camera is disabled'];
  return undefined;
}

export function streamCamera(src: string): DBCamera | undefined {
  return streamCameras(src)[0];
}

export function streamDenial(src: string, viewer: boolean, access: Access, scope?: string): string | undefined {
  const cameras = streamCameras(src);
  for (const camera of cameras) {
    if (!access.can('live:read', camera._id)) return access.sees(camera._id) ? 'forbidden: no live view' : NO_CAMERA;
    const refusal = liveRefusal(camera, viewer);
    if (refusal) return refusal[1];
  }
  if (scope !== undefined) return src && src === scope ? undefined : 'forbidden: src out of scope';
  return viewer && !cameras.length ? NO_CAMERA : undefined;
}

function streamCameras(src: string): DBCamera[] {
  return [...inject('dbs').camerasDB.getRange()].map(({ value }) => value).filter((camera) => streamNames(camera).includes(src));
}
