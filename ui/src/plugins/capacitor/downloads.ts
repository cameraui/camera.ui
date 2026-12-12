export function registerDownloadCleanup(): void {
  if (!__CAPACITOR__) return;
  Promise.all([import('@capacitor/app'), import('@/utils/cacheFile.js')]).then(([{ App }, { clearDownloads, sweepDownloads }]) => {
    clearDownloads();
    App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) sweepDownloads();
    });
  });
}
