export const INGRESS_DEVICE_PREFIX = 'ingress_';

export const PROXY_AUTH_DEVICE_PREFIX = 'proxyauth_';

export function isManagedDevice(deviceId: string | undefined): boolean {
  return !!deviceId && (deviceId.startsWith(INGRESS_DEVICE_PREFIX) || deviceId.startsWith(PROXY_AUTH_DEVICE_PREFIX));
}
