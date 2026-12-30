import { toolDefinition } from '@tanstack/ai';
import * as zod from 'zod';

import { AutomationAccessError } from '../../access/automations.js';
import { readsSensor } from '../../access/visible.js';
import { AutomationsService } from '../../api/services/automations.service.js';
import { CamerasService } from '../../api/services/cameras.service.js';
import { RoomsService } from '../../api/services/rooms.service.js';
import { SensorsService } from '../../api/services/sensors.service.js';
import { inject } from '../../container.js';
import { sensorPropertySpec } from '../../sensors/types.js';
import { AUTOMATION_CATALOG, AUTOMATION_VARIABLES, buildFlow, completeDetectionNodes, completeSensorNodes, sensorValues } from '../automation-catalog.js';
import { approvalSchema, toolError } from './shared.js';

import type { Access } from '../../access/access.js';
import type { CreateAutomationInput } from '../../api/schemas/automations.schema.js';
import type { FlowEdgeInput, FlowNodeInput } from '../automation-catalog.js';
import type { CoreTool, CoreToolMetadata, ToolContext } from './shared.js';

const nodeSchema = zod.object({
  id: zod.string().min(1).max(64).describe('Short unique id, e.g. "t1", "a1"'),
  type: zod.string().describe('Node type from automation_catalog'),
  data: zod.record(zod.string(), zod.unknown()).optional().describe('Fields for that node type'),
});

const edgeSchema = zod.object({
  source: zod.string(),
  target: zod.string(),
  sourceHandle: zod.string().optional().describe('"true" or "false" when the source is a condition'),
});

function refused(error: Error): { error: string } {
  if (error instanceof AutomationAccessError) return toolError(error.message);
  throw error;
}

export function checkedFlow(nodes: FlowNodeInput[], edges: FlowEdgeInput[]): ReturnType<typeof buildFlow> {
  const sensors = new SensorsService();
  const api = inject('api');
  const detection = completeDetectionNodes(nodes, (idOrName) => api.getCamera(idOrName));
  if ('errors' in detection) return detection;
  const completed = completeSensorNodes(detection.nodes, (id) => sensors.getById(id));
  return 'errors' in completed ? completed : buildFlow(completed.nodes, edges);
}

export function automationCatalogData(access: Access): Record<string, unknown> {
  const rooms = new RoomsService();
  const cameras = new CamerasService().list().map((camera) => ({ id: camera._id, name: camera.name, room: rooms.label(camera.roomId) ?? camera.room ?? undefined }));
  const sensors = new SensorsService()
    .list()
    .filter((sensor) => sensor.connected && readsSensor(access, sensor))
    .map((sensor) => ({
      id: sensor.id,
      name: sensor.displayName || sensor.name,
      type: sensor.type,
      writable: sensor.semantics?.commandProperty !== undefined,
      commandProperty: sensor.semantics?.commandProperty,
      commandValues: sensor.semantics?.commandProperty ? sensorValues(sensorPropertySpec(sensor, sensor.semantics.commandProperty)) : undefined,
      stateProperty: sensor.semantics?.stateProperty,
      stateValues: sensor.semantics?.stateProperty ? sensorValues(sensorPropertySpec(sensor, sensor.semantics.stateProperty)) : undefined,
      cameras: sensor.assignedCameraIds,
    }));

  return {
    rules: [
      'Exactly one trigger, at least one action, every node reachable from the trigger.',
      'Edges leaving a condition need sourceHandle "true" or "false".',
      'Templates like {{event.label}} are resolved at run time; wrap values in double curly braces.',
      'For a notification with a picture put action-snapshot before action-notification and set image to {{snapshot.base64}}.',
      'A trigger-detection without cameraIds watches every camera: name the camera with {{event.cameraName}} and take the picture with cameraId {{event.cameraId}}.',
      'action-automation can only run automations with manual: true.',
    ],
    nodes: AUTOMATION_CATALOG,
    variables: AUTOMATION_VARIABLES,
    cameras,
    sensors,
    automations: new AutomationsService().list().map((flow) => ({ id: flow._id, name: flow.name, manual: flow.nodes.some((node) => node.type === 'trigger-manual') })),
  };
}

const automationCatalog = toolDefinition({
  name: 'automation_catalog',
  lazy: true,
  description: 'Node types, cameras, writable sensors and template variables for building an automation. Call it before create_automation.',
  inputSchema: zod.object({}),
  metadata: { right: 'automations:write' } satisfies CoreToolMetadata,
}).server<ToolContext['context']>((_args, ctx) => automationCatalogData(ctx.context.access));

const createInput = zod.object({
  name: zod.string().min(1).max(200).describe('Short descriptive name'),
  nodes: zod.array(nodeSchema).min(2),
  edges: zod.array(edgeSchema).min(1),
  enabled: zod.boolean().optional().describe('Default true'),
});

const createAutomation = toolDefinition({
  name: 'create_automation',
  lazy: true,
  description: 'Create an automation from nodes and edges built with automation_catalog. Requires user confirmation.',
  needsApproval: true,
  inputSchema: approvalSchema(createInput),
  metadata: { right: 'automations:write' } satisfies CoreToolMetadata,
}).server<ToolContext['context']>(async (args, ctx) => {
  const parsed = createInput.safeParse(args);
  if (!parsed.success) return toolError(`Invalid arguments: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ')}`);

  const built = checkedFlow(parsed.data.nodes, parsed.data.edges);
  if ('errors' in built) return toolError(built.errors.join(' '));

  const input = {
    name: parsed.data.name,
    enabled: parsed.data.enabled ?? true,
    nodes: built.flow.nodes as CreateAutomationInput['nodes'],
    edges: built.flow.edges,
    suppressDuplicates: false,
    singleExecution: false,
    restartOnTrigger: false,
  };
  const automation = await new AutomationsService().create(input, ctx.context).catch(refused);
  if ('error' in automation) return automation;

  return { ok: true, id: automation._id, name: automation.name, enabled: automation.enabled, link: `/automations/${automation._id}` };
});

const updateInput = zod.object({
  automation: zod.string().describe('Automation id or name'),
  name: zod.string().min(1).max(200).optional(),
  enabled: zod.boolean().optional(),
  nodes: zod.array(nodeSchema).min(2).optional().describe('Full replacement of the flow, together with edges'),
  edges: zod.array(edgeSchema).optional(),
});

const updateAutomation = toolDefinition({
  name: 'update_automation',
  lazy: true,
  description: 'Rename, enable, disable or rebuild an automation. Nodes and edges replace the whole flow. Requires user confirmation.',
  needsApproval: true,
  inputSchema: approvalSchema(updateInput),
  metadata: { right: 'automations:write' } satisfies CoreToolMetadata,
}).server<ToolContext['context']>(async (args, ctx) => {
  const parsed = updateInput.safeParse(args);
  if (!parsed.success) return toolError(`Invalid arguments: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ')}`);

  const service = new AutomationsService();
  const needle = parsed.data.automation.trim().toLowerCase();
  const existing = service.getById(parsed.data.automation) ?? service.list().find((a) => a.name.toLowerCase() === needle);
  if (!existing) return toolError(`No automation "${parsed.data.automation}".`);

  const patch: Parameters<AutomationsService['update']>[1] = {};
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (parsed.data.enabled !== undefined) patch.enabled = parsed.data.enabled;
  if (parsed.data.nodes) {
    const built = checkedFlow(parsed.data.nodes, parsed.data.edges ?? []);
    if ('errors' in built) return toolError(built.errors.join(' '));
    patch.nodes = built.flow.nodes as CreateAutomationInput['nodes'];
    patch.edges = built.flow.edges;
  }

  const updated = await service.update(existing._id, patch, ctx.context).catch(refused);
  if (updated && 'error' in updated) return updated;
  if (!updated) return toolError('The automation vanished while updating it.');
  return { ok: true, id: updated._id, name: updated.name, enabled: updated.enabled, link: `/automations/${updated._id}` };
});

const runAutomation = toolDefinition({
  name: 'run_automation',
  lazy: true,
  description: 'Run an automation now, ignoring its trigger. Requires user confirmation.',
  needsApproval: true,
  inputSchema: approvalSchema(zod.object({ automation: zod.string().describe('Automation id or name') })),
  metadata: { right: 'automations_run:write' } satisfies CoreToolMetadata,
}).server<ToolContext['context']>(async (args) => {
  const raw = (args as { automation?: unknown }).automation;
  const automationName = typeof raw === 'string' ? raw.trim() : '';
  const service = new AutomationsService();
  const existing = service.getById(automationName) ?? service.list().find((a) => a.name.toLowerCase() === automationName.toLowerCase());
  if (!existing) return toolError(`No automation "${automationName}".`);

  const output = await inject('automationEngine').triggerManually(existing._id);
  return { ok: true, automation: existing.name, output: output ?? {} };
});

export const automationTools: CoreTool[] = [automationCatalog, createAutomation, updateAutomation, runAutomation];
