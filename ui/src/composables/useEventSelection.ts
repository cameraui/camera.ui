import { useEventStore } from '@camera.ui/nvr';

import { extractErrorMessage } from '@/common/utils.js';

import type { MaybeRefOrGetter } from 'vue';

export interface SelectableCard {
  key: string;
  eventIds: string[];
}

export function useEventSelection(cards: MaybeRefOrGetter<SelectableCard[]>) {
  const { t } = useI18n();
  const toast = useCuiToast();
  const eventStore = useEventStore();
  const { confirmDelete } = useRecordingActions();
  const selection = useCardSelection(cards, (card) => card.key);
  const { selectionMode, selectedIds, selectedItems, bulkBusy, exitSelectionMode, toggleSelection } = selection;

  onScopeDispose(() => eventStore.dispose());

  function startSelection(key: string): void {
    selectionMode.value = true;
    if (!selectedIds.value.has(key)) toggleSelection(key);
  }

  function deleteSelected(): void {
    const ids = [...new Set(selectedItems.value.flatMap((card) => card.eventIds))];
    if (!ids.length || bulkBusy.value) return;

    confirmDelete(t('recordings.delete.events_confirm', { count: ids.length }), async () => {
      bulkBusy.value = true;
      try {
        await eventStore.deleteEvents(ids);
        exitSelectionMode();
        toast.add({ severity: 'success', detail: t('recordings.delete.events_deleted', { count: ids.length }), life: 5000 });
      } catch (error) {
        toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 5000 });
      } finally {
        bulkBusy.value = false;
      }
    });
  }

  return { ...selection, startSelection, deleteSelected };
}
