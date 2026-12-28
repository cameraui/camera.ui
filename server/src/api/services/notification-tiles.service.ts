import { inject } from '../../container.js';
import { getSourceCodecInfo } from '../../camera/codecCache.js';
import { instanceLanguage } from '../../i18n/index.js';
import { hasTile, pickTiles, sensorTile, tileCommands } from '../../sensors/tiles.js';
import { createSourceName } from '../../utils/camera.js';
import { liveRefusal } from '../utils/live-access.js';
import { RoomsService } from './rooms.service.js';
import { SensorsService } from './sensors.service.js';

import type { TileCamera, TileCommand } from '../../sensors/tiles.js';
import type { Database } from '../database/index.js';
import type { DBCamera } from '../database/types.js';
import type { NotificationTileCamera, NotificationTileChoices, NotificationTiles } from '../types/index.js';

const LIVE_ROLES = ['low-resolution', 'mid-resolution', 'high-resolution'];

export class NotificationTilesService {
  private dbs: Database;
  private sensorsService = new SensorsService();
  private roomsService = new RoomsService();

  constructor() {
    this.dbs = inject('dbs');
  }

  public list(cameraIds: string[], admin: boolean, language: string = instanceLanguage()): NotificationTiles {
    const cameras = cameraIds.flatMap((id) => this.dbs.camerasDB.get(id) ?? []);
    const sensors = pickTiles(
      this.sensorsService.list(),
      cameras.map((camera) => this.tileCamera(camera)),
    );
    return {
      cameras: cameras.map((camera) => this.describeCamera(camera)),
      tiles: sensors.flatMap((sensor) => sensorTile(sensor, language, admin) ?? []),
    };
  }

  public choices(cameraId: string): NotificationTileChoices | undefined {
    const camera = this.dbs.camerasDB.get(cameraId);
    if (!camera) return undefined;
    const sensors = this.sensorsService.list();
    return {
      automatic: pickTiles(sensors, [{ ...this.tileCamera(camera), tiles: null }]).map((sensor) => sensor.id),
      sensorIds: sensors.filter((sensor) => hasTile(sensor.type)).map((sensor) => sensor.id),
    };
  }

  public async command(id: string, input: TileCommand): ReturnType<SensorsService['command']> {
    const sensor = this.sensorsService.getById(id);
    if (!sensor) return 'not-found';
    const commands = tileCommands(sensor, input);
    if (!commands) return 'read-only';

    for (const { property, value } of commands) {
      const result = await this.sensorsService.command(id, property, value);
      if (result !== 'ok') return result;
    }
    return 'ok';
  }

  private tileCamera(camera: DBCamera): TileCamera {
    // new sensors and cameras land in the fallback room, being there together says nothing
    const roomId = this.roomsService.isFallback(camera.roomId) ? undefined : (camera.roomId ?? undefined);
    return { id: camera._id, roomId, tiles: camera.notificationSettings.tiles };
  }

  private describeCamera(camera: DBCamera): NotificationTileCamera {
    const source = LIVE_ROLES.flatMap((role) => camera.sources.filter((candidate) => candidate.role === role))[0];
    const live = source && !liveRefusal(camera, true) ? createSourceName(camera.name, source.name) : undefined;
    const talk = camera.sources.some((candidate) => !candidate.backchannelDisabled && getSourceCodecInfo(candidate._id)?.backchannelAudioCodec !== undefined);
    return { id: camera._id, name: camera.name, aspectRatio: camera.interfaceSettings.aspectRatio, ...(live && { live, talk }) };
  }
}
