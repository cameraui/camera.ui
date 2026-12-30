import { sourceRefusal } from '../../access/sources.js';
import { addsCamera } from '../../access/visible.js';
import { RoomsService } from '../services/rooms.service.js';

import type { Access } from '../../access/access.js';
import type { DBCamera } from '../database/types.js';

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
