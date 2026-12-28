import type { RecordedEvent } from '@camera.ui/nvr';

export interface FaceTarget {
  seg: number;
  label: string;
  attrIndex?: number;
}

export function onlyFace(event: RecordedEvent, segIndex?: number): FaceTarget | undefined {
  if (segIndex === undefined) return undefined;
  const attributes = event.segments?.[segIndex]?.attributes ?? [];
  const faces = attributes.flatMap((attribute, index) => (attribute.type === 'face' && !attribute.unlisted ? [index] : []));
  return faces.length === 1 ? { seg: segIndex, label: attributes[faces[0]].label || 'unknown', attrIndex: faces[0] } : undefined;
}
