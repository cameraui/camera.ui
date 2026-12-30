import { inject } from '../container.js';
import { pluginSettingsRight } from './plugins.js';
import { configuresSensor, readsDetections, readsSensor, switchesSensor } from './visible.js';

import type { DBSensor } from '../api/database/types.js';
import type { Plugin } from '../plugins/plugin.js';
import type { PluginWorker } from '../plugins/worker.js';
import type { Access } from './access.js';

type Rule = [subject: RegExp, allowed: (access: Access, first: string, second: string) => boolean];

export const SENSOR_REGISTRY_FEED = 'sensors.subject';
export const SENSOR_VALUE_FEED = 'sensor.*.subject';

const NO_RESPONDER = 'rpc.unavailable';

const OPEN_CALLS: ReadonlySet<string> = new Set([
  'cast.presence',
  'rpc.coreManager.rpc.__methods',
  'rpc.coreManager.rpc.getPlugin',
  'rpc.coreManager.rpc.getPluginsByInterface',
  'rpc.deviceManager.rpc.__methods',
  'rpc.deviceManager.rpc.getCamera',
  'rpc.sensors.rpc.__methods',
  'rpc.sensors.rpc.getSensors',
  'rpc.sensors.rpc.getSensorStates',
  'rpc.sensors.rpc.readsPrivateDetections',
  'rpc.sensors.rpc.setDisplayName',
]);

const WILDCARD = /[*>]/;
const PLUGIN_CALL = /^rpc\.plugin\.([^.]+)\.child\.rpc\.(.+)$/;
const STORAGE_CALL = '(?:__methods|getConfig|getSchema|getValue|hasSchema|hasValue|setConfig|setValue|submitValue)';

const CALLS: Rule[] = [
  [/^rpc\.camera\.([^.]+)\.controller\.rpc\.(?:snapshot|snapshotWithMeta)$/, (access, cameraId) => access.can('live:read', cameraId)],
  [/^rpc\.camera\.([^.]+)\.controller\.rpc\.onActivity$/, (access, cameraId) => readsDetections(access, cameraId)],
  [/^rpc\.camera\.([^.]+)\.controller\.rpc\.(?:__methods|probeStream|refreshStates)$/, (access, cameraId) => access.sees(cameraId)],
  [PLUGIN_CALL, callsPlugin],
  [
    new RegExp(`^rpc\\.plugin\\.([^.]+)\\.storage\\.rpc\\.${STORAGE_CALL}$`),
    (access, pluginId) => access.can(pluginSettingsRight(installedPlugin(pluginId)?.pluginName, 'write')),
  ],
  [new RegExp(`^rpc\\.plugin\\.[^.]+\\.camera\\.([^.]+)\\.cameraStorage\\.rpc\\.${STORAGE_CALL}$`), (access, cameraId) => access.can('settings:write', cameraId)],
  [new RegExp(`^rpc\\.plugin\\.[^.]+\\.sensor\\.([^.]+)\\.storage\\.rpc\\.${STORAGE_CALL}$`), onSensor(configuresSensor)],
  [/^rpc\.plugin\.[^.]+\.sensor\.([^.]+)\.rpc\.(?:__methods|updateValue)$/, onSensor(switchesSensor)],
  [/^rpc\.terminalManager\.rpc\.[^.]+$/, (access) => access.can('terminal:write')],
];

const FEEDS: Rule[] = [
  [/^(?:coreManager\.subscriber|sensors\.subject|sensor\.\*\.subject)$/, () => true],
  [/^cast\.device\.[^.*>]+$/, () => true],
  [/^camera\.([^.*>]+)\.(?:subscriber|state)$/, (access, cameraId) => access.sees(cameraId)],
  [/^sensor\.([^.*>]+)\.subject$/, onSensor(readsSensor)],
  [/^stream\.rpc\.terminalManager\.rpc\.generateOutput\.[^.*>]+\.[^.*>]+$/, (access) => access.can('terminal:write')],
];

export function publishedAs(access: Access, subject: string): string | undefined {
  if (WILDCARD.test(subject)) return undefined;
  if (OPEN_CALLS.has(subject) || allows(CALLS, access, subject)) return subject;
  return isStarting(PLUGIN_CALL.exec(subject)?.[1]) ? NO_RESPONDER : undefined;
}

export function maySubscribe(access: Access, subject: string): boolean {
  return allows(FEEDS, access, subject);
}

function allows(rules: Rule[], access: Access, subject: string): boolean {
  for (const [pattern, allowed] of rules) {
    const match = pattern.exec(subject);
    if (match) return allowed(access, match[1], match[2]);
  }
  return false;
}

function isStarting(pluginId: string | undefined): boolean {
  const worker = pluginId === undefined ? undefined : pluginWorker(pluginId);
  return !!worker && !worker.methodAccess && !worker.isRunning();
}

function callsPlugin(access: Access, pluginId: string, method: string): boolean {
  const methods = pluginWorker(pluginId)?.methodAccess;
  if (!methods) return false;
  if (method === '__methods') return true;
  return Object.hasOwn(methods, method) && access.canSomewhere(methods[method].right);
}

export function pluginWorker(pluginId: string): PluginWorker | undefined {
  return installedPlugin(pluginId)?.worker;
}

export function installedPlugin(pluginId: string): Plugin | undefined {
  for (const plugin of inject('pluginManager').plugins.values()) {
    if (plugin.id === pluginId) return plugin;
  }
  return undefined;
}

function onSensor(allowed: (access: Access, record: DBSensor) => boolean): Rule[1] {
  return (access, sensorId) => {
    const record = inject('sensorRegistry').getRecord(sensorId);
    return !!record && allowed(access, record);
  };
}
