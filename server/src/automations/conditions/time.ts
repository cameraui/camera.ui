import { instanceLocation, isSunEvent, minutesOfDay, sunEventTime } from '../sun.js';

import type { ActionContext } from '../actions/types.js';
import type { ConditionResult } from './types.js';

export function conditionTime(_ctx: ActionContext, data: Record<string, unknown>): ConditionResult {
  const now = new Date();
  const currentMinutes = minutesOfDay(now);
  const days = (data.days as number[]) ?? [];

  if (days.length > 0 && !days.includes(now.getDay())) {
    return { handle: 'false' };
  }

  const startMinutes = boundary(now, data.startTime, data.startSun, data.startOffset);
  const endMinutes = boundary(now, data.endTime, data.endSun, data.endOffset);
  // the sun does not rise or set today
  if (startMinutes === undefined || endMinutes === undefined) return { handle: 'false' };

  let inRange: boolean;
  if (startMinutes <= endMinutes) {
    inRange = currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  } else {
    // overnight range, e.g. 22:00 to 06:00
    inRange = currentMinutes >= startMinutes || currentMinutes <= endMinutes;
  }

  return { handle: inRange ? 'true' : 'false' };
}

function boundary(now: Date, time: unknown, sun: unknown, offset: unknown): number | undefined {
  if (!isSunEvent(sun)) {
    const [hours, minutes] = (typeof time === 'string' ? time : '00:00').split(':').map(Number);
    return hours * 60 + minutes;
  }

  const location = instanceLocation();
  if (!location) throw new Error('Sun times need a location, set it under Settings, System');
  const at = sunEventTime(sun, now, location);
  if (!at) return undefined;
  const minutes = minutesOfDay(at) + (typeof offset === 'number' ? offset : 0);
  return ((minutes % 1440) + 1440) % 1440;
}
