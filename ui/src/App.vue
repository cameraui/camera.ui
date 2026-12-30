<template>
  <div v-if="routeMeta.standalone.value" class="fixed inset-0 overflow-hidden" :style="{ background: routeMeta.background.value }">
    <RouterView v-if="!showLoadingScreen" />
  </div>

  <div
    v-else-if="showLoadingScreen"
    class="flex w-full h-full justify-center items-center absolute z-50"
    :style="{ minHeight: isPWA ? '100vh !important' : '100dvh !important' }"
  >
    <CuiLoadingScreen :reload="!isCapacitor" :text="switchingText" />
  </div>

  <div class="app" v-else :style="layoutVars">
    <CuiToast />

    <DynamicDialog />

    <CuiEntryMenu />

    <CuiCameraDrawer />

    <CuiAssistantDrawer v-if="showTopbar && assistantDrawerOpened" />

    <CuiTopbar v-if="showTopbar" ref="topbarRef" class="z-2 top-0" :offset-left="mdBreakpoint ? 0 : navbarTargetWidth" :animate="layoutReady" />

    <CuiBottombar v-if="showBottombar" class="z-2" />

    <CuiNavbar v-if="showNavbar" ref="navbarRef" class="z-3 top-0 left-0" />

    <main
      id="container"
      class="relative w-dvw z-1 overflow-x-hidden"
      :style="{
        transition: layoutReady ? 'padding-left 200ms' : undefined,
        paddingTop: topInset,
        paddingLeft: navbarPaddingLeft,
        paddingRight: edgeToEdge ? '0px' : 'var(--safe-area-inset-right)',
        paddingBottom: 'var(--cui-bottom-bar)',
      }"
    >
      <div
        class="w-full max-w-full h-full grid"
        :class="{
          'p-2': routeMeta.padding.value,
          'pt-0': routeMeta.paddingTop.value === false,
          'pl-0': routeMeta.paddingLeft.value === false,
          'pr-0': routeMeta.paddingRight.value === false,
        }"
        :style="{
          paddingBottom: containerPaddingBottom,
          minHeight: containerHeight,
          maxHeight: routeMeta.disableScroll.value ? containerHeight : undefined,
          height: routeMeta.disableScroll.value ? containerHeight : undefined,
          overflow: routeMeta.disableScroll.value ? 'hidden' : undefined,
        }"
      >
        <RouterView v-slot="{ Component }">
          <component
            :key="instanceStore.switchKey"
            class="w-full h-full relative min-w-0"
            :class="{ 'overflow-x-hidden': !routeMeta.allowOverflowX.value }"
            :is="Component"
            :navbar-width="navbarTargetWidth"
            :navbar-left="navbarLeft"
          />
        </RouterView>
      </div>
    </main>

    <CuiWindowButtons v-if="isElectronApp" />

    <Teleport v-if="navbarState === 'opened' || (subbarState === 'opened' && mdBreakpoint)" :to="navbarState === 'opened' ? '#app' : '#container'" defer>
      <div
        v-if="mdBreakpoint"
        class="fixed top-0 left-0 right-0 bottom-0 w-full h-full bg-black/50 z-1"
        :class="{
          'z-2': navbarState === 'opened',
        }"
      ></div>
    </Teleport>

    <div
      class="fixed-bg"
      :style="{
        background: routeMeta.background.value ?? 'var(--ground-background)',
      }"
    ></div>

    <CuiAccessPreview v-if="user?.previewOf" :name="user.previewOf" />
    <CuiConnectionIndicator />
    <CuiUpdateIndicator />
    <CuiUpdatesIndicator />
    <CuiPushSyncIndicator v-if="isCapacitor" />
    <CuiDownloadIndicator />

    <CuiAppLockOverlay />
  </div>
</template>

<script setup lang="ts">
import { TimelineOverlayKey } from '@camera.ui/nvr';

import { loadUnitSystem } from '@/api/routes/server.js';
import { takeTalkPath } from '@/common/pushControls.js';
import { clearPendingIntent, readPendingIntent } from '@/common/pushIntent';
import { NAVBAR_SIZE } from '@/components/CuiNavbar/types.js';
import CuiPopoverSheet from '@/components/CuiPopoverSheet/CuiPopoverSheet.vue';
import { getConnection, isConnectionBooted } from '@/connection/index.js';

const CuiAssistantDrawer = defineAsyncComponent(() => import('@/components/CuiAssistantDrawer/CuiAssistantDrawer.vue'));

const { navbarState, subbarState, showBottombar, bottombarHeight, phoneChrome, verticalBars, railShort, edgeToEdge, cameraFold, showNavbar, showTopbar } =
  useSharedCuiStates();
const routeMeta = useRouteMeta();
const route = useRoute();
const router = useRouter();
const { mdBreakpoint } = useSharedCuiBreakpoint();
const { isPWA } = useSharedCuiUserAgent();
const { t } = useI18n();
const log = useLogger('App');
const connection = useConnection();
const { isElectronApp } = useElectron();
const assistantDrawer = useCuiAssistantDrawer();

useLocaleStore();
setupAppUpdate();
usePushHandler();
useServerCompatibility();
useDirectServerSync();
useBackupRestoreDialog(() => !showLoadingScreen.value);
useAccessSync();
watchNvrVersion();
provideTimelineFilter();
provide(TimelineOverlayKey, CuiPopoverSheet);
useElectronNotifications();
useWebPushClicks();
useElectronDeepLinks();
useElectronDownloads();
registerKeyboardInset();
registerFoldable();

const themeStore = useThemeStore();
const { theme } = storeToRefs(themeStore);

const authStore = useAuthStore();
const { isLoggedIn, user } = storeToRefs(authStore);

const instanceStore = useInstanceStore();

const PENDING_INTENT_WAIT_MS = 60_000;

const navbarRef = useTemplateRef<HTMLElement>('navbarRef');
const topbarRef = useTemplateRef<HTMLElement>('topbarRef');
const loading = ref(true);
const layoutReady = ref(false);
const assistantDrawerOpened = ref(assistantDrawer.visible.value);

const topbar = useElementSize(topbarRef, { width: 0, height: 0 }, { box: 'border-box' });

const navbarTargetWidth = computed(() => {
  if (!navbarState.value) return NAVBAR_SIZE.CLOSED;
  if (navbarState.value === 'closed' || navbarState.value === 'minified') {
    return mdBreakpoint.value ? NAVBAR_SIZE.CLOSED : NAVBAR_SIZE.MINIFIED;
  }
  return NAVBAR_SIZE.EXPANDED;
});

const navbarLeft = computed(() => {
  if (!navbarState.value || navbarState.value === 'closed') {
    return 0;
  }
  return 8;
});

const navbarPaddingLeft = computed(() => {
  if (edgeToEdge.value) return '0px';
  if (!navbarRef.value || mdBreakpoint.value) {
    return 'var(--safe-area-inset-left)';
  }
  return `calc(${navbarTargetWidth.value}px + max(${navbarLeft.value}px, var(--safe-area-inset-left)))`;
});

const appBG = computed(() => {
  if (routeMeta.showTopbar.value) return 'var(--topbar-background)';
  if (routeMeta.background.value) return routeMeta.background.value;
  return 'var(--ground-background)';
});

const topInset = computed(() => {
  if (topbarRef.value) return `${topbar.height.value}px`;
  return cameraFold.value?.posture === 'tabletop' ? '0px' : 'var(--safe-area-inset-top)';
});

const containerHeight = computed(() => `calc(100dvh - ${topInset.value} - var(--cui-bottom-bar))`);
const railBottomLine = computed(() => verticalBars.value && !railShort.value);
const bottomInset = computed(() => (railBottomLine.value ? 'var(--cui-rail-bottom)' : 'var(--safe-area-inset-bottom)'));

const previewLift = computed(() => (user.value?.previewOf && phoneChrome.value ? '3.75rem' : '0px'));

const layoutVars = computed(() => ({
  '--cui-top-bar': topInset.value,
  '--cui-bottom-bar': bottombarHeight.value
    ? `max(calc(${bottombarHeight.value}px + var(--safe-area-inset-bottom)), var(--keyboard-inset, 0px))`
    : 'var(--keyboard-inset, 0px)',
  '--cui-bottom-gap': bottombarHeight.value ? '8px' : `max(8px, calc(${bottomInset.value} - var(--keyboard-inset, 0px)))`,
  '--cui-fab-bottom': railBottomLine.value
    ? 'var(--cui-rail-bottom)'
    : `calc(${bottombarHeight.value}px + 1.25rem + ${previewLift.value} + var(--safe-area-inset-bottom))`,
  '--cui-nav-left': navbarPaddingLeft.value,
}));

const containerPaddingBottom = computed(() => (routeMeta.paddingBottom.value === false || routeMeta.flushBottom.value ? '0px' : 'var(--cui-bottom-gap)'));

const showLoadingScreen = computed(() => {
  return (route.meta.auth?.requiresAuth && !isLoggedIn.value) || loading.value || instanceStore.isSwitching;
});

const switchingText = computed(() => {
  if (!instanceStore.isSwitching || !instanceStore.switchTargetName) return undefined;
  return t('servers.switch.switching', { name: instanceStore.switchTargetName });
});

async function consumePendingIntent(): Promise<void> {
  if (!__CAPACITOR__ || !isConnectionBooted()) return;
  let intent;
  try {
    intent = await readPendingIntent();
  } catch {
    return;
  }
  if (!intent) return;
  if (intent.kind !== 'open-server' || !intent.deepLink) {
    await clearPendingIntent();
    return;
  }

  await instanceStore.leaveRemote();
  const ready = await getConnection().whenOnline({ timeoutMs: PENDING_INTENT_WAIT_MS });
  await clearPendingIntent();
  if (!ready) return;
  try {
    await router.push((await takeTalkPath()) ?? intent.deepLink);
  } catch {
    // rejected by a navigation guard
  }
}

async function onConnectionReady(): Promise<void> {
  await authStore.refreshUser();
  instanceStore.saveCurrentTokens();
  if (authStore.mustSetPassword) return;

  loadUnitSystem().catch((err) => log.warn('failed to load the unit system:', err));
  instanceStore.fetchInstances();
}

watch(
  [isLoggedIn, () => connection.isOnline.value],
  ([loggedIn, online], prev) => {
    if (instanceStore.isSwitching) return;
    const wasReady = prev?.[0] === true && prev?.[1] === true;
    const isReady = loggedIn && online;
    if (isReady && !wasReady) onConnectionReady();
  },
  { immediate: true },
);

watch(
  [appBG, theme],
  () => {
    nextTick(() => {
      const varRegex = /^var\([^)]+\)$/;
      if (varRegex.test(appBG.value)) {
        const style = window.getComputedStyle(document.body);
        const cssVar = appBG.value.split('var(')[1].split(')')[0];
        const cssValue = style.getPropertyValue(cssVar);
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', cssValue);
      } else {
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', appBG.value);
      }
    });
  },
  { immediate: true },
);

watch(assistantDrawer.visible, (visible) => {
  if (visible) assistantDrawerOpened.value = true;
});

watch(
  () => routeMeta.disableScroll.value,
  (disabled) => {
    document.body.classList.toggle('disable-overflow-scroll', disabled);
    document.documentElement.classList.toggle('disable-overflow-scroll', disabled);
  },
  { immediate: true },
);

onMounted(async () => {
  await router.isReady();
  consumePendingIntent();
  loading.value = false;
  requestAnimationFrame(() => {
    layoutReady.value = true;
  });
});
</script>

<style scoped>
.fixed-bg {
  position: fixed;
  top: calc(0px - var(--safe-area-inset-top) - 10px);
  left: calc(0px - var(--safe-area-inset-left) - 10px);
  right: calc(0px - var(--safe-area-inset-right) - 10px);
  bottom: calc(0px - var(--safe-area-inset-bottom) - 10px);
  z-index: 0;
}
</style>
