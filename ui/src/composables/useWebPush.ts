import { WEB_PUSH_NOTIFIER } from '@shared/types';

import { getWebPushKeyFn, registerNotifierDeviceFn, revokeNotifierDeviceFn } from '@/api/routes/notifications.js';
import { isCapacitor } from '@/connection/runtime.js';

import type { SocketChannel } from '@/connection/composables/useSocket.js';

export type WebPushSupport = 'supported' | 'home-screen' | 'unsupported';

export class WebPushBlockedError extends Error {}

interface SignedUp {
  userId: string;
  deviceId: string;
}

const LEASE_RENEW_MS = 10_000;
const WAIT_MS = 5_000;
const SIGNED_UP_KEY = 'cui.webPush.signedUp';

const support = ref<WebPushSupport>();
const deviceId = ref<string | null>(null);

export function useWebPush() {
  return { support, deviceId, refresh, enable, disable, dropSubscription };
}

export function holdWebPushForeground(channel: SocketChannel): void {
  if (browserSupport() !== 'supported') return;

  const visibility = useDocumentVisibility();
  const focused = useWindowFocus();
  let reported = false;

  function report() {
    const id = channel.connected.value && visibility.value === 'visible' && focused.value ? deviceId.value : null;
    if (!id && !reported) return;
    reported = !!id;
    channel.emit('webPush:foreground', id);
  }

  watch([channel.connected, visibility, focused, deviceId], report);
  useIntervalFn(report, LEASE_RENEW_MS);
  restore().catch(() => {});
}

export function useWebPushClicks(): void {
  const router = useRouter();
  if (browserSupport() !== 'supported') return;
  useEventListener(navigator.serviceWorker, 'message', (event: MessageEvent<{ type?: string; url?: unknown }>) => {
    if (event.data.type === 'web-push:open' && typeof event.data.url === 'string') router.push(event.data.url);
  });
}

export async function signOutWebPush(userId: string): Promise<void> {
  const last = signedUp();
  if (last?.userId !== userId) return;
  await dropSubscription();
  await revokeNotifierDeviceFn({ deviceId: last.deviceId });
}

async function refresh(): Promise<void> {
  const registration = await pushRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  support.value = registration ? 'supported' : browserSupport() === 'home-screen' ? 'home-screen' : 'unsupported';
  deviceId.value = subscription ? await endpointId(subscription.endpoint) : null;
}

async function restore(): Promise<void> {
  await refresh();
  const last = signedUp();
  if (!last || last.userId !== useAuthStore().user?._id || Notification.permission !== 'granted') return;
  if (deviceId.value !== last.deviceId) await signUp();
}

async function enable(fresh = false): Promise<void> {
  if ((await Notification.requestPermission()) === 'granted') await signUp(fresh);
}

async function signUp(fresh = false): Promise<void> {
  const registration = await pushRegistration();
  if (!registration) return;

  const key = base64UrlBytes(await getWebPushKeyFn());
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && (fresh || !sameKey(subscription.options.applicationServerKey, key))) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch((error: unknown) => {
    throw 'brave' in navigator && error instanceof DOMException && error.name === 'AbortError' ? new WebPushBlockedError() : error;
  });

  const device = await registerNotifierDeviceFn({ pluginName: WEB_PUSH_NOTIFIER, input: { ...subscription.toJSON(), name: await getDeviceName() } });
  deviceId.value = device.id;
  localStorage.setItem(SIGNED_UP_KEY, JSON.stringify({ userId: device.ownerUserId, deviceId: device.id } satisfies SignedUp));
}

async function disable(): Promise<void> {
  if (deviceId.value) await revokeNotifierDeviceFn({ deviceId: deviceId.value });
  await dropSubscription();
}

async function dropSubscription(): Promise<void> {
  await (await currentSubscription())?.unsubscribe();
  localStorage.removeItem(SIGNED_UP_KEY);
  deviceId.value = null;
}

function signedUp(): SignedUp | undefined {
  return JSON.parse(localStorage.getItem(SIGNED_UP_KEY) ?? 'null') ?? undefined;
}

async function currentSubscription(): Promise<PushSubscription | null | undefined> {
  return (await pushRegistration())?.pushManager.getSubscription();
}

function browserSupport(): WebPushSupport {
  const { isElectronApp } = useElectron();
  if (isCapacitor || isElectronApp) return 'unsupported';
  const { isIos, isPWA } = useCuiUserAgent();
  if (isIos.value && !isPWA.value) return 'home-screen';
  return window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && typeof Notification !== 'undefined' ? 'supported' : 'unsupported';
}

async function pushRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (browserSupport() !== 'supported') return undefined;
  return (
    (await navigator.serviceWorker.getRegistration()) ?? Promise.race([navigator.serviceWorker.ready, new Promise<undefined>((resolve) => setTimeout(resolve, WAIT_MS))])
  );
}

async function endpointId(endpoint: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)));
  return btoa(String.fromCharCode(...digest))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .slice(0, 22);
}

function base64UrlBytes(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
}

function sameKey(current: ArrayBuffer | null, key: Uint8Array): boolean {
  return current?.byteLength === key.length && new Uint8Array(current).every((byte, i) => byte === key[i]);
}
