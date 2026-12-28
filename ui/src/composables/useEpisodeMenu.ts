import { useEventStore, useRecordingExport } from '@camera.ui/nvr';
import CheckCircleIcon from '~icons/mdi/check-circle-outline';
import DeleteIcon from '~icons/mdi/delete-outline';
import AssistantIcon from '~icons/mdi/robot-outline';
import DownloadIcon from '~icons/tabler/download';
import TraceIcon from '~icons/tabler/list-search';

import { formatDateTime } from '@/common/format.js';

import type { RecordedEpisode } from '@camera.ui/nvr';
import type { DBCamera } from '@shared/types';
import type { MenuItem } from '@/components/CuiMenu/types.js';

export interface EpisodeMenuEntry {
  episode: RecordedEpisode;
  cameraById: Map<string, DBCamera>;
  onSelect?: () => void;
}

export function useEpisodeMenu() {
  const { t } = useI18n();
  const toast = useCuiToast();
  const eventStore = useEventStore();
  const { exportEpisode } = useRecordingExport();
  const { openEpisodeTrace } = useEpisodeTraceDialog();
  const { isBusy, run, confirmDelete, askAssistant } = useRecordingActions();

  onScopeDispose(() => eventStore.dispose());

  function episodeMenuItems({ episode, cameraById, onSelect }: EpisodeMenuEntry): MenuItem[] {
    const admin = hasPermission(undefined, 'admin');
    const available = eventStore.isAvailable.value;
    const loading = isBusy(episode.id);
    const items: MenuItem[] = [];

    if (admin) {
      items.push({ key: 'trace', label: t('event_trace.episode.open'), icon: TraceIcon, onClick: () => openEpisodeTrace(episode, cameraById) });
    }
    items.push({ key: 'ask', label: t('assistant.chat.ask'), icon: AssistantIcon, onClick: () => ask(episode) });
    if (available) {
      items.push({ key: 'download', label: t('recordings.page.download'), icon: DownloadIcon, loading, onClick: () => downloadEpisode(episode) });
    }
    if (admin && onSelect) {
      items.push({ key: 'select', label: t('common.action.select'), icon: CheckCircleIcon, onClick: onSelect });
    }
    if (admin && available) {
      items.push({
        key: 'delete_episode',
        label: t('recordings.delete.episode'),
        icon: DeleteIcon,
        buttonProps: { severity: 'danger' },
        loading,
        onClick: () => confirmDelete(t('recordings.delete.episode_confirm'), () => deleteEpisode(episode)),
      });
    }
    return items;
  }

  function ask(episode: RecordedEpisode): void {
    askAssistant(t('recordings.page.assistant_prompt_episode', { time: formatDateTime(episode.startTime), id: episode.id }));
  }

  function downloadEpisode(episode: RecordedEpisode): Promise<void> {
    return run(
      episode.id,
      async () => {
        const result = await exportEpisode(episode.id);
        await download({ url: result.url, filename: result.filename });
      },
      t('recordings.page.download_failed'),
    );
  }

  function deleteEpisode(episode: RecordedEpisode): Promise<void> {
    return run(episode.id, async () => {
      await eventStore.deleteEvents([...new Set(episode.members.map((member) => member.eventId))]);
      toast.add({ severity: 'success', detail: t('recordings.delete.episode_deleted'), life: 3000 });
    });
  }

  return { episodeMenuItems, isBusy };
}
