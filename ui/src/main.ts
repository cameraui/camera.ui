import '@/plugins/logger.js';

import '@/assets/css/tailwind.css';
import '@camera.ui/nvr/style.css';

import '@/assets/css/duo.css';
import '@/assets/css/extras.css';
import '@/assets/css/inter.css';
import '@/assets/css/main.css';
import '@/assets/css/markdown.css';
import '@/assets/css/overrides.css';
import '@/assets/css/theme.css';
import '@/assets/css/transitions.css';
import '@/assets/css/utils.css';

import { Logger } from '@camera.ui/logger';
import { createApp } from 'vue';

import { bridgeConnectionToQueryOnline, installApiErrorHandling } from '@/api/index.js';
import AppRoot from '@/App.vue';
import { isEmbedded, isProxySignIn } from '@/common/base.js';
import { installCertTrustBridge } from '@/common/certTrustService.js';
import { attemptChunkReload, markLoadStable } from '@/common/chunkReload.js';
import { installSwitchHaptics } from '@/common/haptics.js';
import { initHostSync, reportHostRoute } from '@/common/hostSync.js';
import { logLastReload, noteReload } from '@/common/reloadReason.js';
import { bootApp, consumeAuthParam, consumeEmbedSession } from '@/connection/index.js';
import { instanceOverride } from '@/connection/instance.js';
import { registerEcosystemPlugins } from '@/plugins/cameraui.js';
import { registerCapacitor } from '@/plugins/capacitor/index.js';
import { installContextMenuGate } from '@/plugins/contextMenu.js';
import { installDecimalInput } from '@/plugins/decimalInput.js';
import { installHoverGate } from '@/plugins/hover.js';
import { registerUiPlugins } from '@/plugins/index.js';
import { installValidationMessages } from '@/plugins/validation.js';
import Router from '@/router/index.js';
import { loadStartLanguage } from '@/stores/locale.js';

logLastReload();

window.addEventListener('vite:preloadError', () =>
  attemptChunkReload(() => {
    noteReload('because a file of the app failed to load');
    window.location.reload();
  }),
);

installCertTrustBridge();

const [{ connection }] = await Promise.all([bootApp({ logger: new Logger('Connection') }), loadStartLanguage()]);

installApiErrorHandling();

const app = createApp(AppRoot);

const vueLog = new Logger('Vue');
app.config.errorHandler = (err, _instance, info) => vueLog.error(`[${info}]`, err);

registerUiPlugins(app);
installHoverGate();
installContextMenuGate();
installDecimalInput();
installSwitchHaptics();
installValidationMessages();
bridgeConnectionToQueryOnline(connection);
registerEcosystemPlugins(app, connection);

useInstanceStore().restoreActiveOverride();
useLocaleStore();
initHostSync({
  onTheme: (mode) => useThemeStore().applyHostTheme(mode),
  onLanguage: (language) => useLocaleStore().applyHostLanguage(language),
  onNavigate: (path) => Router.push(path),
  onSidebar: setHostMenuState,
  onBadge: setHostMenuBadge,
});
Router.afterEach((to, _from, failure) => {
  if (!failure) reportHostRoute(to.fullPath);
});

let seeded = await consumeAuthParam(connection, {
  onUser: (user) => useAuthStore().setUserFromLogin(user),
  onRedirectInfo: (info) => {
    useInstanceStore().redirectInfo = info;
  },
  onReset: () => {
    useInstanceStore().activeId = null;
    instanceOverride.value = null;
  },
});

if (!seeded && (isEmbedded() || isProxySignIn())) {
  seeded = await consumeEmbedSession(connection, {
    onUser: (user) => useAuthStore().setUserFromLogin(user),
  });
}

app.use(Router);
app.mount('#app');

markLoadStable();

if (__CAPACITOR__) {
  registerCapacitor();
}

if (!seeded) {
  connection.boot('default');
}
