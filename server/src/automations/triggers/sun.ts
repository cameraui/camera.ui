import { createEmptyContext } from '../context.js';
import { instanceLocation, isSunEvent, nextSunEvent } from '../sun.js';

import type { Disposable } from '@camera.ui/sdk';
import type { DBAutomation, DBAutomationNode } from '../../api/database/types.js';
import type { TriggerContext } from './types.js';

const RECHECK_MS = 3_600_000;

export function scheduleSun(ctx: TriggerContext, flow: DBAutomation, triggerNode: DBAutomationNode): void {
  const event = triggerNode.data.event;
  if (!isSunEvent(event)) return;
  const offsetMs = (typeof triggerNode.data.offsetMinutes === 'number' ? triggerNode.data.offsetMinutes : 0) * 60_000;

  let timer: NodeJS.Timeout | undefined;
  let due: Date | undefined;

  const plan = () => {
    const location = instanceLocation();
    if (!location) ctx.logger.debug(`Automation "${flow.name}": sun trigger waits for a location under Settings, System`);
    due = location && nextSunEvent(event, offsetMs, new Date(), location);
    wait();
  };

  const wait = () => {
    const remaining = due ? due.getTime() - Date.now() : RECHECK_MS;
    if (due && remaining <= 0) {
      fire(due);
      return;
    }
    timer = setTimeout(due ? wait : plan, Math.min(remaining, RECHECK_MS));
  };

  const fire = (at: Date) => {
    const context = createEmptyContext();
    const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
    context.sun = { event, time };
    ctx.executeFlow(flow, triggerNode, context);
    plan();
  };

  plan();
  ctx.addSubscription(flow._id, { dispose: () => clearTimeout(timer) } as Disposable);
  ctx.logger.trace(`Automation "${flow.name}": ${event} trigger, next run ${due?.toISOString() ?? 'when a location is set'}`);
}
