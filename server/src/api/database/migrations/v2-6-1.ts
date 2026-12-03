import type { AssignedPlugin } from '@camera.ui/sdk';
import type { DBCamera, DBSensor } from '../types.js';
import type { Migration } from './types.js';

type Slots = Record<string, AssignedPlugin | AssignedPlugin[] | undefined>;

const CORE_KEYS = ['ptz', 'battery'];
const DETECTION_KEYS = ['motion', 'object', 'audio', 'face', 'licensePlate', 'clip', 'faceEmbedder', 'personEmbedder', 'segmenter'];
const SINGLE_KEYS = new Set([...CORE_KEYS, ...DETECTION_KEYS, 'objectAssist']);
const VIRTUAL_OWNER_ID = 'cameraui.virtual';

function entryOf(sensor: DBSensor): AssignedPlugin {
  return { id: sensor.pluginInfo.id, name: sensor.pluginInfo.name, sensorId: sensor._id };
}

function shownBefore(camera: DBCamera, sensor: DBSensor, slot: AssignedPlugin[]): boolean {
  if (!sensor.boundCameraId || sensor.pluginInfo.id === VIRTUAL_OWNER_ID || sensor.boundCameraId !== camera._id) return true;
  if (sensor.pluginInfo.id === camera.pluginInfo?.id || camera.assignments?.cameraController?.id === sensor.pluginInfo.id) return true;
  return slot.some((entry) => entry.id === sensor.pluginInfo.id);
}

function settleSingle(slots: Slots, key: string, sensors: DBSensor[]): boolean {
  const slot = slots[key];
  if (Array.isArray(slot) || slot?.sensorId) return false;

  const ofType = sensors.filter((sensor) => String(sensor.type) === key);
  const own = slot ? ofType.find((sensor) => sensor.pluginInfo.id === slot.id) : undefined;
  if (own) {
    slots[key] = entryOf(own);
    return true;
  }

  if (!CORE_KEYS.includes(key)) return false;

  const only = ofType.length === 1 ? ofType[0] : undefined;
  if (!only && !slot) return false;
  slots[key] = only ? entryOf(only) : undefined;
  return true;
}

function settleMulti(camera: DBCamera, slots: Slots, sensors: DBSensor[]): boolean {
  let changed = false;
  const keys = new Set([...Object.keys(slots).filter((key) => Array.isArray(slots[key]) && key !== 'hub'), ...sensors.map((sensor) => sensor.type)]);

  for (const key of keys) {
    if (SINGLE_KEYS.has(key)) continue;
    const slot = (slots[key] as AssignedPlugin[] | undefined) ?? [];
    const kept = slot.filter((entry) => entry.sensorId);
    const added = sensors
      .filter((sensor) => String(sensor.type) === key && !kept.some((entry) => entry.sensorId === sensor._id))
      .filter((sensor) => (key === 'classifier' ? slot.some((entry) => entry.id === sensor.pluginInfo.id) : shownBefore(camera, sensor, slot)))
      .map(entryOf);

    if (added.length === 0 && kept.length === slot.length) continue;
    slots[key] = [...kept, ...added];
    changed = true;
  }

  return changed;
}

const migration: Migration = {
  version: '2.6.1',
  description: 'Camera slots name the sensor a camera uses, and each accessory is in use on its own',
  async up(ctx) {
    const packages = new Map([...ctx.db.pluginsDB.getRange()].map(({ key, value }) => [key, value.pluginName]));
    const sensors = [...ctx.db.sensorsDB.getRange()]
      .map(({ value }) => ({ ...value, pluginInfo: { ...value.pluginInfo, name: packages.get(value.pluginInfo.id) ?? value.pluginInfo.name } }))
      .sort((a, b) => a.createdAt - b.createdAt);

    await ctx.db.camerasDB.transaction(() => {
      for (const { key, value: camera } of ctx.db.camerasDB.getRange()) {
        const slots = (camera.assignments ??= {}) as Slots;
        const onCamera = sensors.filter((sensor) => sensor.assignedCameraIds?.includes(camera._id));

        let changed = false;
        for (const slotKey of [...CORE_KEYS, ...DETECTION_KEYS]) {
          changed = settleSingle(slots, slotKey, onCamera) || changed;
        }
        changed = settleMulti(camera, slots, onCamera) || changed;

        if (!changed) continue;
        ctx.db.camerasDB.put(key, camera);
        ctx.logger.log(`Camera "${camera.name}": its slots now name the sensors in use`);
      }
    });
  },
};

export default migration;
