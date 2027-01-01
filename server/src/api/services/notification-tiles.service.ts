import { readsSensor, switchesSensor } from '../../access/visible.js';
import { inject } from '../../container.js';
import { getSourceCodecInfo } from '../../camera/codecCache.js';
import { instanceLanguage } from '../../i18n/index.js';
import { hasTile, pickTiles, sensorTile, tileCommands } from '../../sensors/tiles.js';
import { activeSources, createSourceName } from '../../utils/camera.js';
import { liveRefusal } from '../utils/live-access.js';
import { RoomsService } from './rooms.service.js';
import { SensorsService } from './sensors.service.js';

import type { Access } from '../../access/access.js';
import type { TileCamera, TileCommand } from '../../sensors/tiles.js';
import type { Database } from '../database/index.js';
import type { DBCamera } from '../database/types.js';
import type { NotificationTileCamera, NotificationTileChoices, NotificationTiles } from '../types/index.js';
import type { TransformedSensor } from './sensors.service.js';

const LIVE_ROLES = ['low-resolution', 'mid-resolution', 'high-resolution'];

export class NotificationTilesService {
  private dbs: Database;
  private sensorsService = new SensorsService();
  private roomsService = new RoomsService();

  constructor() {
    this.dbs = inject('dbs');
  }

  public list(cameraIds: string[], access: Access, language: string = instanceLanguage()): NotificationTiles {
    const cameras = cameraIds.filter((id) => access.sees(id)).flatMap((id) => this.dbs.camerasDB.get(id) ?? []);
    const sensors = pickTiles(
      this.sensorsService.list().filter((sensor) => readsSensor(access, sensor)),
      cameras.map((camera) => this.tileCamera(camera)),
    );
    return {
      cameras: cameras.map((camera) => this.describeCamera(camera, access)),
      tiles: sensors.flatMap((sensor) => sensorTile(sensor, language, switchesSensor(access, sensor)) ?? []),
    };
  }

  public choices(cameraId: string, access: Access): NotificationTileChoices | undefined {
    const camera = this.dbs.camerasDB.get(cameraId);
    if (!camera || !access.sees(cameraId)) return undefined;
    const sensors = this.sensorsService.list().filter((sensor) => readsSensor(access, sensor));
    return {
      automatic: pickTiles(sensors, [{ ...this.tileCamera(camera), tiles: null }]).map((sensor) => sensor.id),
      sensorIds: sensors.filter((sensor) => hasTile(sensor.type)).map((sensor) => sensor.id),
    };
  }

  public sensor(id: string, access: Access): TransformedSensor | undefined {
    const sensor = this.sensorsService.getById(id);
    return sensor && readsSensor(access, sensor) ? sensor : undefined;
  }

  public async command(sensor: TransformedSensor, input: TileCommand, access: Access): Promise<Awaited<ReturnType<SensorsService['command']>> | 'forbidden'> {
    if (!switchesSensor(access, sensor)) return 'forbidden';
    const commands = tileCommands(sensor, input);
    if (!commands) return 'read-only';

    for (const { property, value } of commands) {
      const result = await this.sensorsService.command(sensor.id, property, value);
      if (result !== 'ok') return result;
    }
    return 'ok';
  }

  private tileCamera(camera: DBCamera): TileCamera {
    // new sensors and cameras land in the fallback room, being there together says nothing
    const roomId = this.roomsService.isFallback(camera.roomId) ? undefined : (camera.roomId ?? undefined);
    return { id: camera._id, roomId, tiles: camera.notificationSettings.tiles };
  }

  private describeCamera(camera: DBCamera, access: Access): NotificationTileCamera {
    const sources = activeSources(camera);
    const source = LIVE_ROLES.flatMap((role) => sources.filter((candidate) => candidate.role === role))[0];
    const live = source && access.can('live:read', camera._id) && !liveRefusal(camera, true) ? createSourceName(camera.name, source.name) : undefined;
    const talk =
      access.can('talk:write', camera._id) &&
      sources.some((candidate) => !candidate.backchannelDisabled && getSourceCodecInfo(candidate._id)?.backchannelAudioCodec !== undefined);
    return { id: camera._id, name: camera.name, aspectRatio: camera.interfaceSettings.aspectRatio, ...(live && { live, talk }) };
  }
}
