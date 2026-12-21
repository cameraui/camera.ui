import type { Database } from '../api/database/index.js';

export function hasLiveSession(dbs: Database, ownerUserId: string, sessionDeviceId: string | undefined): boolean {
  for (const { value: token } of dbs.tokensDB.getRange()) {
    if (token.user_id !== ownerUserId || token.type === 'api') continue;
    if (!sessionDeviceId || token.device.id === sessionDeviceId) return true;
  }
  return false;
}

export function signedInAppSession(dbs: Database, ownerUserId: string, sessionDeviceId: string | undefined): boolean {
  if (!sessionDeviceId) return false;
  for (const { value: token } of dbs.tokensDB.getRange()) {
    if (token.user_id === ownerUserId && token.device.id === sessionDeviceId && token.device.kind === 'native') return true;
  }
  return false;
}
