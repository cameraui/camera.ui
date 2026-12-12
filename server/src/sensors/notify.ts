import { isEqual } from '@camera.ui/common/utils';
import { SENSOR_META, Severity } from '@camera.ui/sdk';

import { inject } from '../container.js';
import { t } from '../i18n/index.js';
import { resolveSensorRoom } from './room.js';
import { SENSOR_TYPE_CONFIG } from './types.js';

import type { SensorMeta, SensorNotify, SensorNotifyState } from '@camera.ui/sdk';
import type { DBCamera, DBNotificationSettings, DBSensor } from '../api/database/types.js';
import type { InternalEventPayload, SensorPropertyChangedPayload } from '../internal-bus.js';
import type { SensorNotificationSource } from '../manager/types.js';

const REPEAT_WINDOW = 60_000;

const NOTIFY_RULES: ReadonlyMap<string, SensorNotify> = new Map(
  (SENSOR_META as readonly SensorMeta[]).flatMap((meta) => (meta.notify ? [[meta.type, meta.notify] as const] : [])),
);

export function sensorNotifyStates(): SensorNotifyState[] {
  return [...NOTIFY_RULES.values()].flatMap((rule) => rule.states);
}

export function sensorPushWanted(settings: Pick<DBNotificationSettings, 'sensors'>, sensorId: string, sensorType: string | undefined): boolean {
  return settings.sensors?.[sensorId] ?? (sensorType ? NOTIFY_RULES.get(sensorType)?.defaultOn : undefined) ?? false;
}

export function reportingCamera(record: DBSensor, cameraById: (cameraId: string) => DBCamera | undefined): DBCamera | undefined {
  const config = SENSOR_TYPE_CONFIG[record.type];
  const triggerType = config?.cascadeTrigger?.triggerType;

  for (const cameraId of record.assignedCameraIds) {
    const camera = cameraById(cameraId);
    if (!camera) continue;
    // a camera's own detector reports through its events
    if (config?.isDetectionType) return camera;
    if (!triggerType || !camera.detectionSettings.sensor.triggers.includes(record._id)) continue;
    if (camera.notificationSettings.enabled && camera.notificationSettings.sensors.includes(triggerType)) return camera;
  }
  return undefined;
}

export function sensorNotificationSources(
  records: DBSensor[],
  cameraById: (cameraId: string) => DBCamera | undefined,
  nameOf: (record: DBSensor) => string,
): SensorNotificationSource[] {
  return records.flatMap((record) => {
    const rule = NOTIFY_RULES.get(record.type);
    if (!rule) return [];
    const camera = reportingCamera(record, cameraById);
    // a camera's own detector is part of that camera, not a sensor to pick
    if (camera && SENSOR_TYPE_CONFIG[record.type]?.isDetectionType) return [];
    const room = resolveSensorRoom(record);
    const address = record.address ?? record.nativeId;
    return [
      {
        id: record._id,
        name: nameOf(record),
        type: record.type,
        defaultOn: rule.defaultOn,
        ...(address && { address }),
        ...(room && { room }),
        ...(camera && { camera: { id: camera._id, name: camera.name } }),
      },
    ];
  });
}

export class SensorNotifier {
  private lastSent = new Map<string, number>();
  private onChanged = (payload: InternalEventPayload) => this.changed(payload as SensorPropertyChangedPayload);

  constructor() {
    inject('internalBus').onEvent('sensor:property:changed', this.onChanged);
  }

  public destroy(): void {
    inject('internalBus').offEvent('sensor:property:changed', this.onChanged);
    this.lastSent.clear();
  }

  private changed(change: SensorPropertyChangedPayload): void {
    // the first report after pairing is no change
    if (change.previousValue === undefined) return;

    const state = NOTIFY_RULES.get(change.sensorType)?.states.find((s) => s.property === change.property && isEqual(s.value, change.value));
    if (!state) return;

    const registry = inject('sensorRegistry');
    const record = registry.getRecord(change.sensorId);
    if (!record) return;

    const dbs = inject('dbs');
    if (reportingCamera(record, (cameraId) => dbs.camerasDB.get(cameraId))) return;
    if (this.repeated(record._id, state)) return;

    const room = resolveSensorRoom(record);
    inject('proxy')
      .notificationManager.notify({
        notification: {
          title: registry.displayNameOf(record),
          subtitle: room?.name,
          body: t(`sensors.${state.state}` as Parameters<typeof t>[0]),
          severity: state.severity,
          deepLink: `/home?sensorHistory=${encodeURIComponent(record._id)}`,
          data: { sensorId: record._id, sensorType: record.type, state: state.state },
        },
        source: { kind: 'sensor', id: record._id },
      })
      .catch((error: unknown) => inject('logger').warn(`Sensor notification for "${record.name}" failed:`, error));
  }

  private repeated(sensorId: string, state: SensorNotifyState): boolean {
    if (state.severity === Severity.Critical) return false;

    const key = `${sensorId}:${state.state}`;
    const now = Date.now();
    const last = this.lastSent.get(key);
    if (last !== undefined && now - last < REPEAT_WINDOW) return true;

    this.lastSent.set(key, now);
    return false;
  }
}
