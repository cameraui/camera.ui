import { Disposable } from '@camera.ui/sdk';

import { inject } from '../../container.js';
import { createEmptyContext } from '../context.js';
import { DetectionMatcher, readDetectionFilter } from './detectionMatcher.js';

import type { DBAutomation, DBAutomationNode } from '../../api/database/types.js';
import type { CameraController } from '../../camera/controller.js';
import type { CameraEventPayload, InternalEventPayload } from '../../internal-bus.js';
import type { DetectionFilter } from './detectionMatcher.js';
import type { TriggerContext } from './types.js';

export function subscribeDetection(ctx: TriggerContext, flow: DBAutomation, triggerNode: DBAutomationNode): void {
  const cameraIds = triggerNode.data.cameraIds;
  if (!Array.isArray(cameraIds)) {
    ctx.logger.warn(`Automation "${flow.name}": detection trigger has no camera list`);
    return;
  }

  const filter = readDetectionFilter(triggerNode.data);
  const watch = (camera: CameraController) => watchCamera(ctx, flow, triggerNode, filter, camera);

  const scope = cameraIds.length > 0 ? cameraIds.join(', ') : 'every camera';
  ctx.logger.trace(`Automation "${flow.name}": Subscribed to detection on ${scope} (phases: ${filter.phases.join(', ')}, labels: ${filter.labels.join(', ') || 'any'})`);

  if (cameraIds.length === 0) {
    ctx.addSubscription(flow._id, watchEveryCamera(ctx, watch));
    return;
  }

  for (const cameraId of cameraIds) {
    const camera = typeof cameraId === 'string' ? ctx.api.getCamera(cameraId) : undefined;
    if (!camera) {
      ctx.logger.warn(`Automation "${flow.name}": Camera "${cameraId}" not found for detection trigger`);
      continue;
    }
    ctx.addSubscription(flow._id, watch(camera));
  }
}

function watchCamera(ctx: TriggerContext, flow: DBAutomation, triggerNode: DBAutomationNode, filter: DetectionFilter, camera: CameraController): Disposable {
  const matcher = new DetectionMatcher(filter);

  return camera.onDetectionEvent.subscribe(({ type, event }) => {
    const match = matcher.offer(type, event);
    if (!match) return;

    const context = createEmptyContext();
    context.event = {
      id: event.id,
      type: event.types[0] ?? '',
      types: [...event.types],
      confidence: match.confidence,
      label: match.label,
      cameraId: event.cameraId,
      cameraName: camera.name,
      state: event.state,
      faces: match.faces,
      plates: match.plates,
    };

    ctx.executeFlow(flow, triggerNode, context);
  });
}

function watchEveryCamera(ctx: TriggerContext, watch: (camera: CameraController) => Disposable): Disposable {
  const watched = new Map<string, Disposable>();
  const add = (camera: CameraController) => {
    if (!watched.has(camera.id)) watched.set(camera.id, watch(camera));
  };

  for (const camera of ctx.api.getCameras()) add(camera);

  const onAdded = (payload: InternalEventPayload) => {
    const camera = ctx.api.getCamera((payload as CameraEventPayload).cameraId);
    if (camera) add(camera);
  };
  const onRemoved = (payload: InternalEventPayload) => {
    const { cameraId } = payload as CameraEventPayload;
    watched.get(cameraId)?.dispose();
    watched.delete(cameraId);
  };

  const bus = inject('internalBus');
  bus.onEvent('camera:added', onAdded);
  bus.onEvent('camera:removed', onRemoved);

  return new Disposable(() => {
    bus.offEvent('camera:added', onAdded);
    bus.offEvent('camera:removed', onRemoved);
    for (const sub of watched.values()) sub.dispose();
    watched.clear();
  });
}
