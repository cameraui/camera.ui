import { getServerIdentityFn } from '@/api/routes/instances.js';
import { getServerEndpointsFn } from '@/api/routes/server.js';
import { getDirectServer, routeNoteFor, screenTunnelAddresses, trustDirectServer, updateDirectServer } from '@/connection/index.js';

const log = useLogger('DirectServer');

export function useDirectServerSync() {
  if (!__CAPACITOR__ || !getDirectServer()) return;

  const { t } = useI18n();
  const toast = useCuiToast();
  const instanceStore = useInstanceStore();
  const { isLoggedIn } = storeToRefs(useAuthStore());

  async function sync(): Promise<void> {
    const before = getDirectServer();
    if (!before) return;

    try {
      const [endpoints, identity] = await Promise.all([getServerEndpointsFn(), getServerIdentityFn().catch(() => null)]);
      const { internalAddresses, externalAddresses } = screenTunnelAddresses(endpoints.internalAddresses, endpoints.externalAddresses);
      const routeNote = routeNoteFor(externalAddresses);

      await updateDirectServer({ name: identity?.name || before.name, internalAddresses, externalAddresses, ca: endpoints.ca ?? before.ca, routeNote });
      await trustDirectServer(getDirectServer()!);

      if (routeNote && routeNote !== before.routeNote) {
        toast.add({ severity: 'info', detail: t(routeNote === 'home-only' ? 'servers.trouble.home_only' : 'servers.connection.changing_address'), life: 10_000 });
      }
    } catch (err) {
      log.debug('direct server sync failed', err);
    }
  }

  watch(
    () => isLoggedIn.value && instanceStore.isHomeActive,
    (ready) => {
      if (ready) sync();
    },
    { immediate: true },
  );
}
