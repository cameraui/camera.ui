import { inject } from '../../container.js';
import { createEmptyContext, stringifyValue } from '../context.js';
import { looseEquals } from '../parseValue.js';

import type { Disposable } from '@camera.ui/sdk';
import type { DBAutomation, DBAutomationNode } from '../../api/database/types.js';
import type { InternalEventPayload, SensorPropertyChangedPayload } from '../../internal-bus.js';
import type { TriggerContext } from './types.js';

type SensorChange = Omit<SensorPropertyChangedPayload, 'previousValue'> & { previousValue?: unknown };

export function subscribeSensor(ctx: TriggerContext, flow: DBAutomation, triggerNode: DBAutomationNode): void {
  const sensorId = triggerNode.data.sensorId as string;
  const watchProperties = (triggerNode.data.properties as string[]) ?? [];
  const value = typeof triggerNode.data.value === 'string' ? triggerNode.data.value.trim() : '';
  const forMs = positive(triggerNode.data.forMs);
  const throttleMs = positive(triggerNode.data.throttleMs);

  if (!sensorId) return;

  const registry = inject('sensorRegistry');
  const record = registry.getRecord(sensorId);
  if (!record) {
    ctx.logger.debug(`Automation "${flow.name}": Sensor "${sensorId}" not found, trigger arms when it appears`);
  }

  const holds = new Map<string, NodeJS.Timeout>();
  const lastRun = new Map<string, number>();

  const fire = (change: SensorChange, heldMs?: number) => {
    const context = createEmptyContext();
    context.sensor = {
      value: change.value,
      previousValue: change.previousValue,
      property: change.property,
      sensorType: change.sensorType,
      sensorId: change.sensorId,
      assignedCameraIds: change.assignedCameraIds,
      ...(heldMs !== undefined ? { heldMs } : {}),
    };
    ctx.executeFlow(flow, triggerNode, context);
  };

  const hold = (change: SensorChange) => {
    const since = Date.now();
    holds.set(
      change.property,
      setTimeout(() => {
        holds.delete(change.property);
        fire(change, Date.now() - since);
      }, forMs),
    );
  };

  const matches = (change: SensorChange) => !value || looseEquals(stringifyValue(change.value), value);

  const bus = inject('internalBus');
  const handler = (payload: InternalEventPayload) => {
    const change = payload as SensorPropertyChangedPayload;
    if (change.sensorId !== sensorId) return;
    if (watchProperties.length > 0 && !watchProperties.includes(change.property)) return;

    if (forMs > 0) {
      clearTimeout(holds.get(change.property));
      holds.delete(change.property);
      if (matches(change)) hold(change);
      return;
    }

    if (!matches(change)) return;

    if (throttleMs > 0) {
      const now = Date.now();
      if (now - (lastRun.get(change.property) ?? 0) < throttleMs) return;
      lastRun.set(change.property, now);
    }

    fire(change);
  };

  bus.onEvent('sensor:property:changed', handler);

  // timers live in memory, after a restart or a save the hold counts again from now
  const sensor = forMs > 0 && value ? registry.getSensor(sensorId, { connectedOnly: true }) : undefined;
  if (sensor) {
    for (const property of watchProperties) {
      const change: SensorChange = { sensorId, sensorType: sensor.type, assignedCameraIds: sensor.assignedCameraIds, property, value: sensor.getValue(property) };
      if (matches(change)) hold(change);
    }
  }

  const disposable: Disposable = {
    dispose: () => {
      bus.offEvent('sensor:property:changed', handler);
      for (const timer of holds.values()) clearTimeout(timer);
      holds.clear();
    },
  } as Disposable;

  ctx.addSubscription(flow._id, disposable);
  const label = record?.displayName ?? record?.name ?? sensorId;
  ctx.logger.trace(`Automation "${flow.name}": Subscribed to sensor "${label}" (properties: ${watchProperties.join(', ') || 'any'})`);
}

function positive(value: unknown): number {
  return typeof value === 'number' && value > 0 ? value : 0;
}
