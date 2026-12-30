import { leadsToOwnStreams, sourceRefusal } from '../../access/sources.js';
import { inject } from '../../container.js';
import { addsCamera } from '../../access/visible.js';
import { RoomsService } from '../services/rooms.service.js';

import type { Access } from '../../access/access.js';
import type { AdoptResult } from '../../manager/discoveryManager.js';
import type { DBCamera } from '../database/types.js';

export async function preparedUrls({ sources }: Pick<DBCamera, 'sources'>): Promise<Set<string>> {
  const urls = sources.flatMap((source) => source.urls);
  // a device can answer with an address of this server, which would show another camera
  const own = await Promise.all(urls.map(leadsToOwnStreams));
  return new Set(urls.filter((_url, index) => !own[index]));
}

export async function adoptDiscovered(access: Access, discoveredId: string, credentials: Record<string, unknown>): Promise<AdoptResult> {
  const { discoveryManager } = inject('proxy');
  const draft = await discoveryManager.prepareCamera(discoveredId, credentials);
  const refusal = newCameraRefusal(access, draft, await preparedUrls(draft));
  if (refusal) throw new Error(refusal);
  return discoveryManager.confirmCamera(draft, discoveredId);
}

export function newCameraRefusal(
  access: Access,
  { _id, room, roomId, sources }: Pick<DBCamera, '_id' | 'room' | 'roomId' | 'sources'>,
  preparedUrls?: ReadonlySet<string>,
): string | undefined {
  if (access.full) return undefined;
  if (!addsCamera(access, new RoomsService().find({ room, roomId })?.id)) return 'Choose one of your rooms for the camera';

  const urls = sources.flatMap((source) => source.urls).filter((url) => !preparedUrls?.has(url));
  return sourceRefusal(access, urls, _id);
}
