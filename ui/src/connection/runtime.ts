export async function showSplashScreen(): Promise<void> {
  if (!__CAPACITOR__) return;
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.show({ autoHide: false, fadeInDuration: 0 });
  } catch {
    // the page change goes ahead without it
  }
}
