const PENDING_INTENT_KEY = 'cui.pending.notificationIntent';

export const AUTH_EVENT_TYPES = new Set(['new_login', 'family_compromised', 'logout_all', 'device_revoked']);

export type PendingNotificationIntent =
  { kind: 'open-server'; serverId?: string; serverName?: string; deepLink?: string } | { kind: 'auth-event'; data: Record<string, string> };

export function intentFromTapData(data: Record<string, string>): PendingNotificationIntent | null {
  if (data.server_id === undefined && data.blob === undefined && AUTH_EVENT_TYPES.has(data.type)) {
    return { kind: 'auth-event', data };
  }
  const entryLink = typeof data.notificationId === 'string' ? `/notifications?id=${encodeURIComponent(data.notificationId)}` : undefined;
  const deepLink = typeof data.deepLink === 'string' && data.deepLink ? data.deepLink : entryLink;
  const serverId = typeof data.originServerId === 'string' ? data.originServerId : undefined;
  const serverName = typeof data.originName === 'string' ? data.originName : undefined;
  if (serverId || deepLink) {
    return { kind: 'open-server', serverId, serverName, deepLink };
  }
  return null;
}

export async function writePendingIntent(intent: PendingNotificationIntent): Promise<void> {
  if (!__CAPACITOR__) return;
  const { Preferences } = await import('@capacitor/preferences');
  await Preferences.set({ key: PENDING_INTENT_KEY, value: JSON.stringify(intent) });
}

export async function readPendingIntent(): Promise<PendingNotificationIntent | null> {
  if (!__CAPACITOR__) return null;
  const { Preferences } = await import('@capacitor/preferences');
  const { value } = await Preferences.get({ key: PENDING_INTENT_KEY });
  if (!value) return null;
  try {
    return JSON.parse(value) as PendingNotificationIntent;
  } catch {
    return null;
  }
}

export async function clearPendingIntent(): Promise<void> {
  if (!__CAPACITOR__) return;
  const { Preferences } = await import('@capacitor/preferences');
  await Preferences.remove({ key: PENDING_INTENT_KEY });
}
