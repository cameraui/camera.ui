import { extractErrorMessage } from '@/common/utils.js';

import type { DynamicDialogInstance } from 'openvue/dynamicdialogoptions';

const busy = reactive(new Set<string>());

export function useRecordingActions() {
  const log = useLogger('RecordingActions');
  const toast = useCuiToast();
  const dialog = useCuiDialog();
  const router = useRouter();
  const { t } = useI18n();

  const dialogRef = inject<Ref<DynamicDialogInstance> | undefined>('dialogRef', undefined);

  function isBusy(id: string): boolean {
    return busy.has(id);
  }

  async function run(id: string, action: () => Promise<void>, failedText?: string): Promise<void> {
    if (busy.has(id)) return;
    busy.add(id);
    try {
      await action();
    } catch (error) {
      log.error('Recording action failed:', error);
      toast.add({ severity: 'error', summary: failedText, detail: extractErrorMessage(error), life: 5000 });
    } finally {
      busy.delete(id);
    }
  }

  function confirmDelete(contentText: string, onConfirm: () => Promise<void>): void {
    dialog.openTextDialog({
      data: {
        title: t('common.message.confirm'),
        contentText,
        confirmText: t('common.action.delete'),
        confirmButtonProps: {
          severity: 'danger',
        },
      },
      onConfirm,
    });
  }

  function askAssistant(prompt: string): void {
    dialogRef?.value.close();
    router.push({ path: '/assistant', query: { prompt } });
  }

  return { isBusy, run, confirmDelete, askAssistant };
}
