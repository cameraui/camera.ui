import { isCameraPage } from '@/common/entryMenu.js';

const kept = new Map<string, unknown>();

export function useReturnPlace<T>(read: () => T | undefined): T | undefined {
  const { path } = useRoute();
  const { routeFrom, cameraOpener } = useRouterStore();

  const place = kept.get(path) as T | undefined;
  kept.delete(path);

  onBeforeRouteLeave((to) => {
    if (isCameraPage(to.path)) kept.set(path, read());
  });

  return routeFrom && isCameraPage(routeFrom) && cameraOpener === path ? place : undefined;
}
