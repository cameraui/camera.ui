export async function registerPlatformClass() {
  if (!__CAPACITOR__) return;
  const { Capacitor } = await import('@capacitor/core');
  document.documentElement.classList.add(`cui-${Capacitor.getPlatform()}`);
}
