import PlayIcon from '~icons/mdi/play-circle-outline';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { eventKindKey } from '@/common/eventLabels.js';
import { formatTimeWithSeconds } from '@/common/format.js';
import { cameraAspectRatio, spanProgress } from '@/common/utils.js';
import { onlyFace } from '@/utils/eventFace.js';

import type { CuiTimeline, TimelineEntry } from '@camera.ui/nvr';
import type { EntryMenuPreview } from '@/components/CuiEntryMenu/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { DBCamera } from '@shared/types';
import type { ShallowRef } from 'vue';

const SELECTOR = '[data-event-id], [data-detection-id]';

export function useTimelineEntryMenu(timeline: Readonly<ShallowRef<InstanceType<typeof CuiTimeline> | null>>): void {
  const { t, te } = useI18n();
  const { data: cameras } = new CamerasQuery().getCamerasQuery({ page: 1, pageSize: -1 });
  const { eventMenuItems } = useEventMenu();
  const preview = provideEventHoverPreview(20, (cameraId) => cameraOf(cameraId)?.zones?.privacy);

  useEntryMenu(
    computed(() => timeline.value?.$el as HTMLElement | undefined),
    {
      selector: SELECTOR,
      enabled: () => !timeline.value?.trimActive,
      items: (el) => menuItems(timeline.value?.entryAt(el)),
      preview: (el) => {
        const entry = timeline.value?.entryAt(el);
        return entry && menuPreview(entry);
      },
    },
  );

  function cameraOf(cameraId: string | undefined): DBCamera | undefined {
    return cameraId ? cameras.value?.result.find((camera) => camera._id === cameraId) : undefined;
  }

  function menuItems(entry: TimelineEntry | undefined): MenuItem[] {
    if (!entry) return [];
    const { event } = entry;
    const jump = { key: 'jump', label: t('timeline.page.jump_to_event'), icon: PlayIcon, onClick: entry.jump };
    if (!event) return [jump];
    const segIndex = entry.segIndex ?? (event.segments?.length === 1 ? 0 : undefined);
    return [jump, ...eventMenuItems({ event, camera: cameraOf(event.cameraId), segIndex, face: onlyFace(event, segIndex) })];
  }

  function typeLabels(types: string[]): string {
    return [...new Set(types)]
      .map(eventKindKey)
      .filter((key) => te(key))
      .map((key) => t(key))
      .join(', ');
  }

  function menuPreview(entry: TimelineEntry): EntryMenuPreview | undefined {
    const camera = cameraOf(entry.cameraId);
    const range = t('timeline.page.from_to', { from: formatTimeWithSeconds(entry.startMs), to: formatTimeWithSeconds(entry.endMs) });
    const card = {
      poster: entry.thumbnail,
      aspect: cameraAspectRatio(camera),
      title: camera?.name ?? range,
      subtitle: [typeLabels(entry.types), camera ? range : ''].filter(Boolean).join(' · '),
    };
    const { cameraId } = entry;
    if (!preview || !cameraId) return card.poster ? { ...card, start: () => {}, stop: () => {} } : undefined;
    return {
      ...card,
      loading: () => preview.isLoading.value,
      progress: () => spanProgress(preview.previewTimeMs.value, entry.startMs, entry.endMs),
      start: (canvas) => preview.onHoverStart(canvas, cameraId, entry.id, entry.startMs, entry.endMs, undefined, entry.focus, { immediate: true }),
      stop: () => preview.onHoverEnd(),
    };
  }
}
