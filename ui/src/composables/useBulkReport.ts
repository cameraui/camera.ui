import type { InterfaceKey } from '@camera.ui/locales/interface';

export function useBulkReport(failedKey: InterfaceKey) {
  const toast = useCuiToast();
  const { t } = useI18n();

  return function reportBulk(done: number, failed: string[], doneKey: InterfaceKey): void {
    if (failed.length) {
      toast.add({ severity: 'error', summary: t(failedKey, { count: failed.length }), detail: failed.join(', '), life: 8000 });
    }
    if (done) {
      toast.add({ severity: 'success', detail: t(doneKey, { count: done }), life: 5000 });
    }
  };
}
