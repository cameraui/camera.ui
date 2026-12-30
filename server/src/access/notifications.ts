import { inject } from '../container.js';
import { notificationCameraIds } from '../manager/types.js';
import { readsSensor } from './visible.js';

import type { AssistantPost } from '../assistant/types.js';
import type { NotificationSource } from '../manager/types.js';
import type { Access } from './access.js';

interface Message {
  source: NotificationSource;
  data?: Record<string, unknown>;
}

export function readsNotification(access: Access, { source, data }: Message): boolean {
  if (access.full) return true;
  if (isSystemNotice(source) && !access.can('system_notifications:read')) return false;
  if (source.kind === 'sensor') {
    const record = inject('sensorRegistry').getRecord(source.id);
    if (!record || !readsSensor(access, record)) return false;
  }
  return notificationCameraIds({ data }).every((cameraId) => access.can('events:read', cameraId));
}

export function receivesNotification(access: Access, message: Message, adminOnly = false): boolean {
  if (!readsNotification(access, message)) return false;
  if (access.full || isSystemNotice(message.source)) return true;
  const ofCamera = notificationCameraIds(message).length > 0;
  // with a camera it tells what happened during its privacy mode
  if (adminOnly) return !ofCamera && access.can('system_notifications:read');
  // its text can name any camera
  return message.source.kind === 'sensor' || ofCamera || access.cameras('events:read') === 'all';
}

export function readsPost(access: Access, { cameraIds = [], adminOnly }: Pick<AssistantPost, 'cameraIds' | 'adminOnly'>): boolean {
  if (access.full) return true;
  if (adminOnly) return false;
  // its text can name any camera
  return cameraIds.length ? cameraIds.every((cameraId) => access.can('events:read', cameraId)) : access.cameras('events:read') === 'all';
}

function isSystemNotice({ kind, id }: NotificationSource): boolean {
  return kind === 'system' && id !== 'assistant';
}
