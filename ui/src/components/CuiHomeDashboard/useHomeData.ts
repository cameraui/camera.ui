import { useAllSensors } from '@camera.ui/browser';
import { SensorType } from '@camera.ui/sdk';

import { getAutomationsFn } from '@/api/routes/automations.js';
import { CamerasQuery } from '@/api/routes/cameras.js';
import { RoomsQuery } from '@/api/routes/rooms.js';
import { SensorsQuery } from '@/api/routes/sensors.js';

import { buildHomeRooms, hasHomeTile, runsByHand, showsOnHome } from './home.js';
import { roomName } from '@/common/roomName.js';

import type { HomeDevice, HomeLevel, HomePageContent } from './types.js';

export function useHomeData() {
  const { data: cameraList } = new CamerasQuery().getCamerasQuery({ page: 1, pageSize: -1 });
  const { data: sensorList } = new SensorsQuery().getSensorsQuery();
  const { data: catalog } = new RoomsQuery().getRoomsQuery();
  const homeSensorIds = computed(() =>
    (sensorList.value ?? [])
      .filter((sensor) => showsOnHome(sensor) || (sensor.device && hasHomeTile(sensor)) || sensor.type === SensorType.Battery)
      .map((sensor) => sensor.id),
  );
  const { sensors: live, isLoading: sensorsLoading } = useAllSensors({ sensorIds: homeSensorIds });
  const runsAutomations = computed(() => can('automations_run:write'));
  const { data: automations, isFetched: automationsFetched } = useQueryEnhanced({
    queryKey: ['automationsList'],
    queryFn: ({ signal }) => getAutomationsFn({ signal }),
    enabled: runsAutomations,
  });

  const cameras = computed(() => cameraList.value?.result ?? []);
  const tiles = computed(() => {
    const shown = new Set((sensorList.value ?? []).filter(showsOnHome).map((sensor) => sensor.id));
    return live.value.filter((sensor) => shown.has(sensor.id) && (sensor.type !== SensorType.Scene || canControl(sensor)));
  });

  const devices = computed(() => {
    const byId = new Map(live.value.map((sensor) => [sensor.id, sensor]));
    const found = new Map<string, HomeDevice>();
    for (const sensor of sensorList.value ?? []) {
      const member = byId.get(sensor.id);
      if (!sensor.device || !member || !hasHomeTile(sensor)) continue;
      const device = found.get(sensor.device.id) ?? { id: sensor.device.id, name: sensor.device.name, sensors: [] };
      device.sensors.push(member);
      found.set(device.id, device);
    }
    return [...found.values()].filter((device) => device.sensors.length > 1);
  });

  const groupMembers = computed(() => {
    const own = new Set(tiles.value.map((sensor) => sensor.id));
    return devices.value.flatMap((device) => device.sensors).filter((sensor) => !own.has(sensor.id));
  });
  const batteries = computed(() => live.value.filter((sensor) => sensor.type === SensorType.Battery));
  const everything = computed<HomePageContent>(() => ({
    cameras: cameras.value,
    tiles: tiles.value,
    groupMembers: groupMembers.value,
    batteries: batteries.value,
  }));
  const rooms = computed(() => buildHomeRooms(catalog.value, everything.value));
  const roomNames = computed(() => new Map((catalog.value?.rooms ?? []).map((room) => [room.id, roomName(room.name)])));
  const scenes = computed(() => (automations.value ?? []).filter(runsByHand));
  const levels = computed<HomeLevel[]>(() =>
    [...(catalog.value?.levels ?? [])]
      .sort((a, b) => a.order - b.order)
      .filter((level) => catalog.value?.rooms.some((room) => room.levelId === level.id))
      .map(({ id, name }) => ({ id, name })),
  );

  const waiting = computed(() => ({
    cameras: !cameraList.value,
    sensors: !sensorList.value || sensorsLoading.value,
    rooms: !catalog.value,
    automations: runsAutomations.value && !automationsFetched.value,
  }));
  const ready = computed(() => !Object.values(waiting.value).some(Boolean));

  return { cameras, tiles, devices, batteries, everything, rooms, roomNames, scenes, levels, waiting, ready };
}
