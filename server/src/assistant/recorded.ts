import { sensorAccess } from '@camera.ui/sdk/internal';

import { SensorsService } from '../api/services/sensors.service.js';
import { field, named, namedCameras, namedUser } from '../audit/describe.js';
import { inject, tryInject } from '../container.js';
import { resolveCameraName } from './tools/cameras.js';
import { findSensor } from './tools/sensors.js';
import { needsApproval } from './tools/shared.js';

import type { AccessRight } from '@camera.ui/sdk';
import type { AuditRecord } from '../audit/types.js';
import type { CoreTool, CoreToolMetadata, ToolContext } from './tools/shared.js';

type Subject = Pick<AuditRecord, 'right' | 'targets' | 'cameras' | 'fields'>;

const UNRECORDED = new Set(['api_call', 'remember', 'forget_memory']);

export function recorded(tool: CoreTool): CoreTool {
  const { execute } = tool;
  if (!execute || !needsApproval(tool) || UNRECORDED.has(tool.name)) return tool;

  return {
    ...tool,
    execute: async (input: unknown, ctx: ToolContext) => {
      const record = (result: AuditRecord['result']) =>
        tryInject('auditLog')?.record({ user: namedUser(ctx.context.userId), via: { kind: 'assistant' }, action: `assistant.${tool.name}`, ...subject, result });
      const subject = subjectOf(tool, input, ctx);

      try {
        const result = await execute(input, ctx);
        record(isError(result) ? 'failed' : 'done');
        return result;
      } catch (error) {
        record('failed');
        throw error;
      }
    },
  };
}

function subjectOf(tool: CoreTool, input: unknown, ctx: ToolContext): Subject {
  const { access } = ctx.context;
  const args = (input ?? {}) as Record<string, unknown>;
  const { right, pluginId } = (tool.metadata ?? {}) as CoreToolMetadata & { pluginId?: string };
  const subject: Subject = {
    ...(typeof right === 'string' && { right }),
    ...(pluginId && { targets: [named('plugin', pluginId)] }),
    ...(typeof args.action === 'string' && { fields: [field(args.action, undefined)] }),
  };

  const sensor = typeof args.sensor === 'string' ? findSensor(new SensorsService(), args.sensor, access) : undefined;
  if (sensor) {
    const property = args.property ?? sensor.semantics?.commandProperty;
    subject.right = sensorAccess(sensor.type).write;
    subject.targets = [named('sensor', sensor.id)];
    subject.cameras = namedCameras(sensor.assignedCameraIds);
    if (typeof property === 'string') subject.fields = [field(property, args.value)];
  }

  const camera = typeof args.camera === 'string' ? resolveCameraName(args.camera, access) : undefined;
  if (camera) subject.cameras = namedCameras([camera.id]);

  const automation = args.automation ?? args.name;
  if (typeof automation === 'string' && isAutomationRight(right)) subject.targets = [automationTarget(automation)];

  return subject;
}

function automationTarget(idOrName: string): NonNullable<AuditRecord['targets']>[number] {
  const known = [...inject('dbs').automationsDB.getRange()].find(({ key, value }) => key === idOrName || value.name === idOrName);
  return known ? named('automation', known.key) : { type: 'automation', name: idOrName };
}

function isAutomationRight(right: AccessRight | AccessRight[] | undefined): boolean {
  return right === 'automations:write' || right === 'automations_run:write';
}

function isError(result: unknown): boolean {
  return typeof (result as { error?: unknown } | null | undefined)?.error === 'string';
}
