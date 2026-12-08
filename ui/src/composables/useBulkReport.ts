export function useBulkReport(failedKey: string) {
  const toast = useCuiToast();
  const { t } = useI18n();

  return function reportBulk(done: number, failed: string[], doneKey: string): void {
    if (failed.length) {
      toast.add({ severity: 'error', summary: t(failedKey, { count: failed.length }, failed.length), detail: failed.join(', '), life: 8000 });
    }
    if (done) {
      toast.add({ severity: 'success', detail: t(doneKey, { count: done }, done), life: 5000 });
    }
  };
}
