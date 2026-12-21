import { registerAppLock } from './appLock.js';
import { registerDeepLinks } from './deepLinks.js';
import { registerDownloadCleanup } from './downloads.js';
import { registerFullscreen } from './fullscreen.js';
import { registerKeyboard } from './keyboard.js';
import { registerPlatformClass } from './platform.js';
import { registerScreenCorners } from './screenCorners.js';
import { registerSplashScreen } from './splashScreen.js';
import { registerUpdater } from './updater.js';

export function registerCapacitor() {
  registerPlatformClass();
  registerFullscreen();
  registerAppLock();
  registerSplashScreen();
  registerUpdater();
  registerKeyboard();
  registerDeepLinks();
  registerDownloadCleanup();
  registerScreenCorners();
}
