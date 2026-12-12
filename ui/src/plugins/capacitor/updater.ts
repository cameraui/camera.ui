export function registerUpdater() {
  if (!__CAPACITOR__) return;
  import('@capgo/capacitor-updater').then(({ CapacitorUpdater }) => {
    CapacitorUpdater.notifyAppReady();
  });
}
