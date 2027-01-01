import { toolDefinition } from '@tanstack/ai';
import * as zod from 'zod';

import { visibleFloorPlan, visibleRooms } from '../../access/visible.js';
import { CamerasService } from '../../api/services/cameras.service.js';
import { FloorPlanService } from '../../api/services/floorplan.service.js';
import { PluginsService } from '../../api/services/plugins.service.js';
import { RoomsService } from '../../api/services/rooms.service.js';
import { inject } from '../../container.js';
import { ConfigService } from '../../services/config/index.js';
import { activeSources, createSourceName } from '../../utils/camera.js';
import { collectSystemInfo } from '../../utils/system-info.js';

import type { AssistantToolRegistry } from '../registry.js';
import type { CoreTool, ToolContext } from './shared.js';

const getSystemStatus = toolDefinition({
  name: 'get_system_status',
  description: 'Health of the instance: version, host, plugins with run state, workers, cameras online or with stream problems. Is everything running.',
  inputSchema: zod.object({}),
}).server<ToolContext['context']>(async (_input, ctx) => {
  const api = inject('api');
  const go2rtc = inject('go2rtcState');
  const workers = inject('workerManager');
  const plugins = new PluginsService();

  const system = await collectSystemInfo(ConfigService.RUNNING_VERSION).catch(() => undefined);
  const streams = go2rtc.statuses();

  const { access } = ctx.context;
  const shown = new CamerasService().list().filter((camera) => access.sees(camera._id));
  const cameras = shown.map((camera) => {
    const controller = api.getCamera(camera._id);
    const sourceStates = Object.fromEntries(
      activeSources(camera)
        .filter((source) => source.role !== 'snapshot')
        .map((source) => [source.name, streams[createSourceName(camera.name, source.name)] ?? 'idle']),
    );
    return {
      name: camera.name,
      online: controller?.connected ?? false,
      analysis: controller?.frameWorkerConnected ?? false,
      streams: Object.keys(sourceStates).length ? sourceStates : undefined,
    };
  });

  const pluginStates = access.can('plugins:read')
    ? plugins.listPlugins().map((p) => ({ name: p.displayName, version: p.info.installedVersion, status: p.worker.status }))
    : undefined;
  const workerStates = access.can('workers:read') ? workers.getWorkers().map((w) => ({ name: w.name, online: w.online, cameras: w.cameras.length })) : undefined;

  return {
    version: ConfigService.RUNNING_VERSION,
    host: system ? { cpu: system.cpu, cores: system.cores, memoryGb: system.memoryGb, gpu: system.gpu, os: system.os } : undefined,
    cameras,
    offlineCameras: cameras.filter((c) => !c.online).map((c) => c.name),
    plugins: pluginStates,
    workers: workerStates,
  };
});

const getFloorPlan = toolDefinition({
  name: 'get_floor_plan',
  lazy: true,
  description: 'The house layout: levels, rooms with their cameras and how rooms connect. Resolves the camera in the kitchen or the room next to the entrance.',
  inputSchema: zod.object({}),
}).server<ToolContext['context']>((_input, ctx) => {
  const { access } = ctx.context;
  const plan = visibleFloorPlan(access, new FloorPlanService().get());
  const catalog = visibleRooms(access, new RoomsService().get());
  const cameras = new Map(new CamerasService().list().map((c) => [c._id, c.name]));
  const roomName = new Map(catalog.rooms.map((r) => [r.id, r.name]));
  const levelName = new Map(catalog.levels.map((l) => [l.id, l.name]));

  const rooms = catalog.rooms.map((room) => ({
    name: room.name,
    level: room.levelId ? levelName.get(room.levelId) : undefined,
    outdoor: room.outdoor || undefined,
    cameras: plan.cameras.filter((c) => c.roomId === room.id).map((c) => cameras.get(c.cameraId) ?? c.cameraId),
    sensors: plan.sensors?.filter((s) => s.roomId === room.id).length || undefined,
  }));

  const connections = plan.connections.map((c) => ({ from: roomName.get(c.fromRoomId) ?? c.fromRoomId, to: roomName.get(c.toRoomId) ?? c.toRoomId, type: c.type }));

  return { levels: catalog.levels.map((l) => l.name), rooms, connections };
});

export function createListToolsTool(registry: AssistantToolRegistry): CoreTool {
  return toolDefinition({
    name: 'list_tools',
    description: 'List every tool available right now, with one line each.',
    inputSchema: zod.object({}),
  }).server<ToolContext['context']>((_input, ctx) => {
    return registry.describe(ctx.context.access).map((tool) => ({ name: tool.name, description: tool.description, needsConfirmation: tool.approval }));
  });
}

export const systemTools: CoreTool[] = [getSystemStatus, getFloorPlan];
