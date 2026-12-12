import { inject } from '../../container.js';
import { stringifyValue } from '../context.js';
import { looseEquals } from '../parseValue.js';
import { DetectionMatcher, readDetectionFilter } from '../triggers/detectionMatcher.js';

import type { Disposable } from '@camera.ui/sdk';
import type { InternalEventPayload, SensorPropertyChangedPayload } from '../../internal-bus.js';
import type { ActionContext } from '../actions/types.js';
import type { ConditionResult } from './types.js';

export const MAX_WAIT_MS = 24 * 3_600_000;

type Watch = (done: () => void) => () => void;

export async function conditionWait(ctx: ActionContext, data: Record<string, unknown>): Promise<ConditionResult> {
  ctx.signal?.throwIfAborted();
  const timeoutMs = Math.min(typeof data.timeoutMs === 'number' && data.timeoutMs > 0 ? data.timeoutMs : 0, MAX_WAIT_MS);
  const watch = data.waitFor === 'detection' ? watchDetection(ctx, data) : watchSensor(ctx, data);
  const happened = watch === true || (watch !== false && (await waitUntil(ctx.signal, timeoutMs, watch)));
  ctx.variables.set('wait.timedOut', String(!happened));
  return { handle: happened ? 'true' : 'false' };
}

function watchSensor(ctx: ActionContext, data: Record<string, unknown>): Watch | boolean {
  const sensorId = data.sensorId as string;
  const property = data.property as string;
  const expected = ctx.resolve((data.value as string) ?? '');

  const sensor = inject('sensorRegistry').getSensor(sensorId, { connectedOnly: true });
  if (!sensor) throw new Error('Sensor not found');

  const reached = (value: unknown) => {
    if (!looseEquals(stringifyValue(value), expected)) return false;
    ctx.variables.set('wait.property', property);
    ctx.variables.set('wait.value', stringifyValue(value));
    return true;
  };
  if (reached(sensor.getValue(property))) return true;

  return (done) => {
    const bus = inject('internalBus');
    const handler = (payload: InternalEventPayload) => {
      const change = payload as SensorPropertyChangedPayload;
      if (change.sensorId === sensorId && change.property === property && reached(change.value)) done();
    };
    bus.onEvent('sensor:property:changed', handler);
    return () => bus.offEvent('sensor:property:changed', handler);
  };
}

function watchDetection(ctx: ActionContext, data: Record<string, unknown>): Watch {
  const wanted = ((data.cameraIds as string[]) ?? []).map((id) => ctx.resolve(id)).filter(Boolean);
  const cameras = wanted.length > 0 ? wanted.map((id) => ctx.getCamera(id)) : ctx.api.getCameras();
  const filter = { ...readDetectionFilter(data), phases: ['start' as const, 'update' as const] };
  // the event that started this run is already there, only a new one counts
  const triggerEvent = ctx.variables.get('event.id');

  return (done) => {
    const subscriptions: Disposable[] = cameras.map((camera) => {
      const matcher = new DetectionMatcher(filter);
      return camera.onDetectionEvent.subscribe(({ type, event }) => {
        if (event.id === triggerEvent) return;
        const match = matcher.offer(type, event);
        if (!match) return;
        ctx.variables.set('wait.eventId', event.id);
        ctx.variables.set('wait.label', match.label);
        ctx.variables.set('wait.confidence', String(match.confidence));
        ctx.variables.set('wait.cameraId', camera.id);
        ctx.variables.set('wait.cameraName', camera.name);
        ctx.variables.set('wait.faces', match.faces.join(', '));
        ctx.variables.set('wait.plates', match.plates.join(', '));
        done();
      });
    });
    return () => {
      for (const subscription of subscriptions) subscription.dispose();
    };
  };
}

function waitUntil(signal: AbortSignal | undefined, timeoutMs: number, watch: Watch): Promise<boolean> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let stop = () => {};
    const settle = (finish: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      stop();
      finish();
    };
    const onAbort = () => settle(() => reject(signal?.reason));
    const timer = setTimeout(() => settle(() => resolve(false)), timeoutMs);
    signal?.addEventListener('abort', onAbort, { once: true });
    stop = watch(() => settle(() => resolve(true)));
  });
}
