import { resetNvrData } from '@camera.ui/nvr';

import { resolveLandingPage } from '@/router/index.js';

export function useAccessSync(): void {
  const authStore = useAuthStore();
  const queryClient = useQueryClient();
  const router = useRouter();
  const channel = useSocket('/camera.ui');
  const log = useLogger('Access');

  channel.on('access-changed', () => {
    authStore.refreshUser();
  });

  watch(
    [() => authStore.user?._id, () => authStore.access.id],
    async ([userId], [previousUserId]) => {
      if (!userId || userId !== previousUserId) return;

      const route = router.currentRoute.value;
      if (!canOpen(route)) await router.replace(resolveLandingPage());

      // what nobody shows right now could still hold a camera that is gone
      queryClient.removeQueries({ type: 'inactive' });
      queryClient.invalidateQueries();
      resetNvrData().catch((err) => log.warn('failed to load the recordings again:', err));
    },
    { flush: 'post' },
  );
}
