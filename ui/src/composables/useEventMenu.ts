import { useEventStore, useFaceActions, useRecordingExport } from '@camera.ui/nvr';
import CheckCircleIcon from '~icons/mdi/check-circle-outline';
import DeleteIcon from '~icons/mdi/delete-outline';
import DeleteRecordingIcon from '~icons/mdi/movie-remove-outline';
import AssistantIcon from '~icons/mdi/robot-outline';
import DownloadIcon from '~icons/tabler/download';
import TraceIcon from '~icons/tabler/list-search';
import FaceEditIcon from '~icons/tabler/user-edit';

import { asyncComponent } from '@/common/asyncComponent.js';
import { formatDateTime } from '@/common/format.js';

import type { RecordedEvent } from '@camera.ui/nvr';
import type { DBCamera } from '@shared/types';
import type { FaceReassignProps } from '@/components/CuiDialog/templates/FaceReassign/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { FaceTarget } from '@/utils/eventFace.js';

const FaceReassignDialog = asyncComponent(() => import('@/components/CuiDialog/templates/FaceReassign/FaceReassign.vue'));

const EVENT_FOOTAGE_PAD_MS = 30_000;

export interface EventMenuEntry {
  event: RecordedEvent;
  camera?: DBCamera;
  segIndex?: number;
  face?: FaceTarget;
  faceCrop?: string;
  onFaceCorrected?: (face: FaceTarget) => void;
  onSelect?: () => void;
}

export function useEventMenu() {
  const { t } = useI18n();
  const toast = useCuiToast();
  const dialog = useCuiDialog();
  const eventStore = useEventStore();
  const { exportRange } = useRecordingExport();
  const { reassignEventFace } = useFaceActions();
  const { openEventTrace } = useEventTraceDialog();
  const { isBusy, run, confirmDelete, askAssistant } = useRecordingActions();

  onScopeDispose(() => eventStore.dispose());

  function eventMenuItems(entry: EventMenuEntry): MenuItem[] {
    const { event, camera, face, onSelect } = entry;
    const { cameraId } = event;
    const deletable = can('delete:write', cameraId);
    const available = eventStore.isAvailable.value;
    const loading = isBusy(event.id);
    const items: MenuItem[] = [];

    if (face && can('events:write', cameraId) && can('faces:read')) {
      items.push({ key: 'reassign', label: t('recordings.face.correct'), icon: FaceEditIcon, loading, onClick: () => correctFace(entry, face) });
    }
    if (camera && can('analysis:read', cameraId)) {
      const startAt = entry.segIndex === undefined ? undefined : event.segments?.[entry.segIndex]?.firstSeen;
      items.push({ key: 'trace', label: t('event_trace.view.open'), icon: TraceIcon, onClick: () => openEventTrace(event, camera, startAt) });
    }
    if (can('assistant:write')) {
      items.push({ key: 'ask', label: t('assistant.chat.ask'), icon: AssistantIcon, onClick: () => ask(event, camera) });
    }

    const downloadable = available && Boolean(event.endTime) && event.hasRecording !== false;
    if (downloadable && can('export:write', cameraId)) {
      items.push({ key: 'download', label: t('recordings.page.download'), icon: DownloadIcon, loading, onClick: () => downloadEvent(event) });
    }
    if (!deletable || event.state !== 'ended') return items;

    if (onSelect) {
      items.push({ key: 'select', label: t('common.action.select'), icon: CheckCircleIcon, onClick: onSelect });
    }
    if (available) {
      items.push({
        key: 'delete_event',
        label: t('recordings.delete.event'),
        icon: DeleteIcon,
        buttonProps: { severity: 'danger' },
        loading,
        onClick: () => confirmDelete(t('recordings.delete.events_confirm', { count: 1 }), () => deleteEvent(event)),
      });
    }
    if (downloadable) {
      items.push({
        key: 'delete_recording',
        label: t('recordings.delete.recording'),
        icon: DeleteRecordingIcon,
        buttonProps: { severity: 'danger' },
        loading,
        onClick: () => confirmDelete(t('recordings.delete.recording_confirm'), () => deleteRecording(event)),
      });
    }
    return items;
  }

  function ask(event: RecordedEvent, camera?: DBCamera): void {
    askAssistant(t('recordings.page.assistant_prompt', { camera: camera?.name ?? event.cameraId, time: formatDateTime(event.startTime), id: event.id }));
  }

  function correctFace({ event, faceCrop, onFaceCorrected }: EventMenuEntry, face: FaceTarget): void {
    const attribute = face.attrIndex === undefined ? undefined : event.segments?.[face.seg]?.attributes?.[face.attrIndex];
    dialog.openComponentDialog<FaceReassignProps>(FaceReassignDialog, {
      data: {
        title: t('recordings.face.correct'),
        confirmText: t('common.action.save'),
        contentProps: {
          cropUrl: faceCrop,
          oldName: face.label,
          eventId: event.id,
          segIndex: face.seg,
          attrIndex: face.attrIndex,
          confidence: attribute?.confidence,
        },
      },
      onConfirm: (newName: string) =>
        run(event.id, async () => {
          const options = face.attrIndex === undefined ? undefined : { attrIndex: face.attrIndex };
          const count = await reassignEventFace(event.id, face.seg, face.label, newName, options);
          if (count > 0) onFaceCorrected?.({ ...face, label: newName || 'unknown' });
          toast.add({ severity: 'success', detail: t('recordings.face.updated'), life: 3000 });
        }),
    });
  }

  function downloadEvent(event: RecordedEvent): Promise<void> {
    return run(
      event.id,
      async () => {
        const result = await exportRange(event.cameraId, event.startTime, event.endTime!);
        await download({ url: result.url, filename: result.filename });
      },
      t('recordings.page.download_failed'),
    );
  }

  function deleteEvent(event: RecordedEvent): Promise<void> {
    return run(event.id, async () => {
      await eventStore.deleteEvents([event.id]);
      toast.add({ severity: 'success', detail: t('recordings.delete.events_deleted', { count: 1 }), life: 3000 });
    });
  }

  function deleteRecording(event: RecordedEvent): Promise<void> {
    return run(event.id, async () => {
      const result = await eventStore.deleteRange(event.cameraId, event.startTime - EVENT_FOOTAGE_PAD_MS, event.endTime! + EVENT_FOOTAGE_PAD_MS);
      if (result.endMs > result.startMs) toast.add({ severity: 'success', detail: t('recordings.delete.recording_deleted'), life: 3000 });
      else toast.add({ severity: 'info', detail: t('recordings.delete.recording_too_recent'), life: 5000 });
    });
  }

  return { eventMenuItems, isBusy };
}
