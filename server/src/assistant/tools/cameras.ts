import { toolDefinition } from '@tanstack/ai';
import * as zod from 'zod';

import { readsSensor } from '../../access/visible.js';
import { CamerasService } from '../../api/services/cameras.service.js';
import { RoomsService } from '../../api/services/rooms.service.js';
import { SensorsService } from '../../api/services/sensors.service.js';
import { inject } from '../../container.js';
import { SENSOR_TYPE_CONFIG } from '../../sensors/types.js';
import { toolError, withImages } from './shared.js';

import type { Access } from '../../access/access.js';
import type { DBCamera } from '../../api/database/types.js';
import type { CoreTool, ToolContext } from './shared.js';

const SNAPSHOT_MAX_BYTES = 6 * 1024 * 1024;

export function resolveCameraName(name: string, access: Access): { id: string; name: string } | undefined {
  const cameras = new CamerasService().list().filter((camera) => access.sees(camera._id));
  const match = findCamera(cameras, name) ?? findCamera(cameras, withoutRoom(name));
  return match ? { id: match._id, name: match.name } : undefined;
}

function withoutRoom(name: string): string {
  const trimmed = name.trimEnd();
  const open = trimmed.lastIndexOf('(');
  if (open < 0 || trimmed.indexOf(')', open) !== trimmed.length - 1) return name;
  return trimmed.slice(0, open).trimEnd();
}

function findCamera(cameras: DBCamera[], name: string): DBCamera | undefined {
  const needle = name.trim().toLowerCase();
  if (!needle) return undefined;
  return cameras.find((c) => c.name.toLowerCase() === needle || c._id === name) ?? cameras.find((c) => c.name.toLowerCase().includes(needle));
}

const listCameras = toolDefinition({
  name: 'list_cameras',
  description: 'List the cameras with room, online state and the detections they run (motion, person, face, plate, audio).',
  inputSchema: zod.object({}),
}).server<ToolContext['context']>((_input, ctx) => {
  const { access } = ctx.context;
  const cameras = new CamerasService().list().filter((camera) => access.sees(camera._id));
  const rooms = new RoomsService();
  const sensors = new SensorsService();

  return cameras.map((camera) => {
    const controller = inject('api').getCamera(camera._id);
    const detections = sensors
      .list(camera._id)
      .filter((s) => s.connected && SENSOR_TYPE_CONFIG[s.type]?.isDetectionType && readsSensor(access, s))
      .map((s) => s.type);

    return {
      name: camera.name,
      room: rooms.label(camera.roomId) ?? camera.room ?? undefined,
      online: controller?.connected ?? false,
      disabled: camera.disabled,
      detections: Array.from(new Set(detections)),
      plugin: camera.pluginInfo?.name,
    };
  });
});

export async function takeSnapshot(camera: string, access: Access): Promise<{ name: string; data: Buffer } | { error: string }> {
  const resolved = resolveCameraName(camera, access);
  if (!resolved) return { error: `No camera named "${camera}". Call list_cameras for the available names.` };
  if (!access.can('live:read', resolved.id)) return { error: `The user may not watch "${resolved.name}" live.` };

  const controller = inject('api').getCamera(resolved.id);
  if (!controller) return { error: `Camera "${resolved.name}" is not running.` };
  if (controller.disabled) return { error: `Camera "${resolved.name}" is disabled.` };
  if (!controller.connected) return { error: `Camera "${resolved.name}" is offline right now.` };

  const snapshot = await controller.getSnapshot(true).catch(() => undefined);
  if (!snapshot || snapshot.byteLength === 0) return { error: `Camera "${resolved.name}" did not deliver a snapshot.` };
  if (snapshot.byteLength > SNAPSHOT_MAX_BYTES) return { error: `The snapshot of "${resolved.name}" is too large to transfer.` };

  return { name: resolved.name, data: Buffer.from(snapshot) };
}

const getCameraSnapshot = toolDefinition({
  name: 'get_camera_snapshot',
  description: 'Take a live snapshot of a camera and show it: what does the garden look like right now.',
  inputSchema: zod.object({
    camera: zod.string().describe('Camera name'),
  }),
}).server<ToolContext['context']>(async ({ camera }, ctx) => {
  const snapshot = await takeSnapshot(camera, ctx.context.access);
  if ('error' in snapshot) return toolError(snapshot.error);
  return withImages(`Snapshot of ${snapshot.name} taken just now.`, [{ data: snapshot.data.toString('base64'), mimeType: 'image/jpeg', caption: snapshot.name }], ctx);
});

export const cameraTools: CoreTool[] = [listCameras, getCameraSnapshot];
