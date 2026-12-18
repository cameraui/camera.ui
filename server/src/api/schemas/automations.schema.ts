import * as zod from 'zod';

const VALID_NODE_TYPES = [
  'trigger-detection',
  'trigger-sensor',
  'trigger-schedule',
  'trigger-webhook',
  'trigger-system',
  'trigger-manual',
  'trigger-geofence',
  'trigger-mqtt',
  'trigger-sun',
  'condition-ifelse',
  'condition-switch',
  'condition-sensorstate',
  'condition-time',
  'condition-wait',
  'condition-cooldown',
  'action-snapshot',
  'action-sensor',
  'action-notification',
  'action-notification-control',
  'action-http',
  'action-mqtt',
  'action-delay',
  'action-variable',
  'action-plugin',
  'action-camera-control',
  'action-record',
  'action-image-input',
  'action-output',
  'action-assistant',
  'action-automation',
] as const;

const automationNodeSchema = zod.object({
  id: zod.string().min(1),
  type: zod.enum(VALID_NODE_TYPES),
  position: zod.object({ x: zod.number(), y: zod.number() }),
  data: zod.record(zod.string(), zod.unknown()),
});

const automationEdgeSchema = zod.object({
  id: zod.string().min(1),
  source: zod.string().min(1),
  target: zod.string().min(1),
  sourceHandle: zod.string().optional(),
  targetHandle: zod.string().optional(),
});

function validateEdgeRefs(nodes: { id: string }[], edges: { source: string; target: string }[]): boolean {
  const nodeIds = new Set(nodes.map((n) => n.id));
  return edges.every((e) => nodeIds.has(e.source) && nodeIds.has(e.target));
}

export const createAutomationSchema = zod
  .object({
    name: zod.string().trim().min(1).max(200),
    enabled: zod.boolean().default(false),
    nodes: zod.array(automationNodeSchema).default([]),
    edges: zod.array(automationEdgeSchema).default([]),
    suppressDuplicates: zod.boolean().default(false),
    singleExecution: zod.boolean().default(false),
    restartOnTrigger: zod.boolean().default(false),
  })
  .refine((data) => validateEdgeRefs(data.nodes, data.edges), {
    error: 'Edges reference non-existent nodes',
  });

export const patchAutomationSchema = zod.object({
  name: zod.string().trim().min(1).max(200).optional(),
  enabled: zod.boolean().optional(),
  nodes: zod.array(automationNodeSchema).optional(),
  edges: zod.array(automationEdgeSchema).optional(),
  suppressDuplicates: zod.boolean().optional(),
  singleExecution: zod.boolean().optional(),
  restartOnTrigger: zod.boolean().optional(),
});

export const importBlueprintSchema = zod
  .object({
    version: zod.union([zod.literal(1), zod.literal(2)]),
    name: zod.string().trim().min(1).max(200),
    description: zod.string().trim().optional(),
    nodes: zod.array(automationNodeSchema).min(1),
    edges: zod.array(automationEdgeSchema),
    suppressDuplicates: zod.boolean().default(false),
    singleExecution: zod.boolean().default(false),
    restartOnTrigger: zod.boolean().default(false),
  })
  .refine((data) => validateEdgeRefs(data.nodes, data.edges), {
    error: 'Edges reference non-existent nodes',
  });

export const webhookBodySchema = zod.record(zod.string(), zod.unknown()).optional().default({});

export const locationBodySchema = zod.record(zod.string(), zod.unknown()).optional().default({});

export const automationParamsSchema = zod.object({
  id: zod.string().min(1),
});

export const automationStoreQuerySchema = zod.object({
  refresh: zod.coerce.boolean().optional(),
});

export const automationStoreParamsSchema = zod.object({
  id: zod.string().min(1),
});

export const webhookParamsSchema = zod.object({
  webhookId: zod.string().min(1),
});

export const geofenceParamsSchema = zod.object({
  geofenceId: zod.string().min(1),
});

export const bulkPatchAutomationsSchema = zod.object({
  ids: zod.array(zod.string().min(1)).min(1).max(10000),
  data: zod.object({ enabled: zod.boolean() }),
});

export const bulkDeleteAutomationsSchema = zod.object({
  ids: zod.array(zod.string().min(1)).min(1).max(10000),
});

export const clearAutomationVariableSchema = zod.object({
  scope: zod.enum(['automation', 'global']),
  flowId: zod.string().max(64).optional(),
  name: zod.string().min(1).max(128),
});

export const draftAutomationSchema = zod.object({
  text: zod.string().trim().min(1).max(2000),
  language: zod.string().max(10).optional(),
});

export type CreateAutomationInput = zod.output<typeof createAutomationSchema>;
export type DraftAutomationInput = zod.output<typeof draftAutomationSchema>;
export type ClearAutomationVariableInput = zod.output<typeof clearAutomationVariableSchema>;
export type PatchAutomationInput = zod.output<typeof patchAutomationSchema>;
export type BulkPatchAutomationsInput = zod.output<typeof bulkPatchAutomationsSchema>;
export type BulkDeleteAutomationsInput = zod.output<typeof bulkDeleteAutomationsSchema>;
export type ImportBlueprintInput = zod.output<typeof importBlueprintSchema>;
export type WebhookBodyInput = zod.output<typeof webhookBodySchema>;
export type LocationBodyInput = zod.output<typeof locationBodySchema>;
export type AutomationParamsInput = zod.output<typeof automationParamsSchema>;
export type AutomationStoreQueryInput = zod.output<typeof automationStoreQuerySchema>;
export type AutomationStoreParamsInput = zod.output<typeof automationStoreParamsSchema>;
export type WebhookParamsInput = zod.output<typeof webhookParamsSchema>;
export type GeofenceParamsInput = zod.output<typeof geofenceParamsSchema>;
