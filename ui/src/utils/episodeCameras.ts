import type { EpisodeMember } from '@camera.ui/nvr';

export function episodeCameraIds(members: readonly EpisodeMember[]): string[] {
  return [...new Set(members.map((member) => member.cameraId))];
}
