import { asyncComponent } from '@/common/asyncComponent.js';
import { TRACE_DIALOG_SIZE } from '@/components/CuiTrace/types.js';

import type { EpisodeTraceProps } from '@/components/CuiDialog/templates/EpisodeTrace/types.js';
import type { RecordedEpisode } from '@camera.ui/nvr';
import type { DBCamera } from '@shared/types';
import type { DynamicDialogInstance } from 'openvue/dynamicdialogoptions';

const EpisodeTraceDialog = asyncComponent(() => import('@/components/CuiDialog/templates/EpisodeTrace/EpisodeTrace.vue'));

export function useEpisodeTraceDialog() {
  const dialog = useCuiDialog();
  const { t } = useI18n();

  function openEpisodeTrace(episode: RecordedEpisode, cameraById: Map<string, DBCamera>): DynamicDialogInstance {
    const first = episode.members[0];
    const camera = first ? cameraById.get(first.cameraId) : undefined;

    return dialog.openComponentDialog<EpisodeTraceProps>(EpisodeTraceDialog, {
      data: {
        title: episode.description?.title ?? t('event_trace.episode.title'),
        dedupeKey: `episode-trace:${episode.id}`,
        stayActive: true,
        hideCancelButton: true,
        hideConfirmButton: true,
        contentProps: {
          episode,
          cameraById,
        },
        headerActions: [],
        draggable: true,
        blockDragOnSelectors: ['.p-dialog-body'],
        dismissableMask: false,
        modal: false,
        dialogContentClass: '!p-0 h-full',
        goTo: camera ? `/cameras/${encodeURIComponent(camera.name)}?startTs=${episode.startTime}` : undefined,
      },
      dialogSize: TRACE_DIALOG_SIZE,
    });
  }

  return { openEpisodeTrace };
}
