import { isCameraPage } from '@/common/entryMenu.js';

export const useRouterStore = defineStore('routerState', () => {
  const routerLoading = ref(true);
  const routeFrom = ref<string>();
  const routeTo = ref<string>();
  const previousRouteFrom = ref<string>();
  const previousRouteTo = ref<string>();
  const isTransitioning = ref(false);
  const cameraOpener = ref<string>();

  const morphCamera = computed(() => cameraFromPath(routeTo.value) ?? cameraFromPath(routeFrom.value));

  function setRoutes(from: string, to: string) {
    previousRouteFrom.value = routeFrom.value;
    previousRouteTo.value = routeTo.value;
    routeFrom.value = from;
    routeTo.value = to;
  }

  function cameraOpened(back: unknown) {
    const opener = typeof back === 'string' ? withoutQuery(back) : undefined;
    if (!opener || !isCameraPage(opener)) cameraOpener.value = opener;
  }

  return {
    routerLoading,
    routeFrom,
    routeTo,
    previousRouteFrom,
    previousRouteTo,
    isTransitioning,
    cameraOpener,
    morphCamera,
    setRoutes,
    cameraOpened,
  };
});

function withoutQuery(path: string): string {
  return path.split(/[?#]/)[0];
}

function cameraFromPath(path?: string): string | undefined {
  const match = path?.match(/^\/cameras\/([^/?#]+)/);
  if (!match) return undefined;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}
