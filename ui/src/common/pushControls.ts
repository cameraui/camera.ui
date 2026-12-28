import { cameraPath } from './entryMenu.js';

export const PUSH_SENSOR_MODES = ['always', 'locked', 'live', 'off'] as const;

export type PushSensorMode = (typeof PUSH_SENSOR_MODES)[number];

export interface PushAccess {
  token: string;
  internalAddresses: readonly string[];
  externalAddresses: readonly string[];
  ca?: string;
}

interface PushControlsPlugin {
  getToken(options: { serverId: string }): Promise<{ token?: string }>;
  setAccess(options: PushAccess & { serverId: string }): Promise<void>;
  removeAccess(options: { serverId: string }): Promise<void>;
  getSensors(): Promise<{ sensors: PushSensorMode }>;
  setSensors(options: { sensors: PushSensorMode }): Promise<void>;
  setLanguage(options: { language: string }): Promise<void>;
  takeTalkRequest(): Promise<{ camera?: string }>;
}

const log = useLogger('PushControls');

let pluginPromise: Promise<{ plugin: PushControlsPlugin | null }> | null = null;

function getPlugin(): Promise<{ plugin: PushControlsPlugin | null }> {
  pluginPromise ??= (async () => {
    if (!__CAPACITOR__) return { plugin: null };
    const { Capacitor, registerPlugin } = await import('@capacitor/core');
    if (!Capacitor.isPluginAvailable('PushControls')) return { plugin: null };
    return { plugin: registerPlugin<PushControlsPlugin>('PushControls') };
  })();
  return pluginPromise;
}

export async function hasPushControls(): Promise<boolean> {
  return (await getPlugin()).plugin !== null;
}

export async function getPushToken(serverId: string): Promise<string | undefined> {
  const { plugin } = await getPlugin();
  return (await plugin?.getToken({ serverId }))?.token;
}

export async function setPushAccess(serverId: string, access: PushAccess): Promise<void> {
  const { plugin } = await getPlugin();
  await plugin?.setAccess({ serverId, ...access });
}

export async function removePushAccess(serverId: string): Promise<void> {
  const { plugin } = await getPlugin();
  await plugin?.removeAccess({ serverId });
}

export async function getPushSensors(): Promise<PushSensorMode | undefined> {
  const { plugin } = await getPlugin();
  return (await plugin?.getSensors())?.sensors;
}

export async function setPushSensors(sensors: PushSensorMode): Promise<void> {
  const { plugin } = await getPlugin();
  await plugin?.setSensors({ sensors });
}

export async function setPushLanguage(language: string): Promise<void> {
  try {
    const { plugin } = await getPlugin();
    await plugin?.setLanguage({ language });
  } catch (error) {
    log.warn('could not hand the language to the push view:', error);
  }
}

export async function takeTalkPath(): Promise<string | undefined> {
  try {
    const { plugin } = await getPlugin();
    const camera = (await plugin?.takeTalkRequest())?.camera;
    return camera && `${cameraPath(camera)}?talk=1`;
  } catch (error) {
    log.warn('could not read the talk request:', error);
    return undefined;
  }
}
