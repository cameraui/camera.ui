import { jpegSize, scaleJpeg } from '../../utils/image.js';

import type { SnapshotQueryInput } from '../schemas/cameras.schema.js';

const QUALITY = 85;

const lastSized = new WeakMap<ArrayBuffer, { width: number; picture: Promise<ArrayBuffer> }>();

export async function sizedSnapshot(snapshot: ArrayBuffer, { width = Infinity, height = Infinity }: Pick<SnapshotQueryInput, 'width' | 'height'>): Promise<ArrayBuffer> {
  const size = jpegSize(new Uint8Array(snapshot));
  if (!size) return snapshot;

  const fitting = Math.max(2, Math.floor(Math.min(width, (height * size.width) / size.height)));
  if (fitting >= size.width) return snapshot;

  const last = lastSized.get(snapshot);
  if (last?.width === fitting) return last.picture;

  const picture = scaleJpeg(snapshot, fitting, QUALITY).then(
    (scaled) => scaled ?? snapshot,
    () => snapshot,
  );
  lastSized.set(snapshot, { width: fitting, picture });
  return picture;
}
