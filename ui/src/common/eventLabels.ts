import { EVENT_TRIGGER_TYPES } from '@camera.ui/sdk';

import type { FrameObject } from '@camera.ui/nvr';

// motion and audio come with the detection labels, a line crossing pushes through the alert zones
const SILENT_TRIGGER_TYPES = new Set<string>(['motion', 'audio', 'line-crossing']);

export const NOTIFY_SENSOR_TYPES = EVENT_TRIGGER_TYPES.filter((type) => !SILENT_TRIGGER_TYPES.has(type));

export function eventKindKey<T extends string>(kind: T) {
  return `events.kind.${kind}` as const;
}

export function audioLabelKey<T extends string>(label: T) {
  return `events.audio.${label}` as const;
}

export function vehicleColorKey<T extends string>(color: T) {
  return `search.vehicle.color_${color}` as const;
}

export function vehicleTypeKey<T extends string>(type: T) {
  return `search.vehicle.type_${type}` as const;
}

export function frameObjectText(object: FrameObject, t: (key: string) => string): string {
  if (object.label === 'vehicle') {
    const parts = [object.plate, object.color && t(vehicleColorKey(object.color)), object.vehicleType && t(vehicleTypeKey(object.vehicleType))].filter(Boolean);
    if (parts.length) return parts.join(' · ');
    return object.query ? t('events.kind.vehicle') : t('search.picture.nothing_stored');
  }
  if (object.name) return object.name;
  return object.query ? t('search.picture.unknown_face') : t('search.picture.no_face');
}
