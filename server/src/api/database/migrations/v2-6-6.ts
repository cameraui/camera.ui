import { randomUUID } from 'node:crypto';

import { dbRoomCatalogSchema } from '../record-schemas.js';

import type { DBRoom } from '../types.js';
import type { Migration } from './types.js';

const migration: Migration = {
  version: '2.6.6',
  description: 'every sensor outside a camera has a room, one without goes to the Default room',
  async up(ctx) {
    const catalog = ctx.db.roomsDB.get('rooms') ?? dbRoomCatalogSchema.parse({});
    const roomIds = new Set(catalog.rooms.map((room) => room.id));
    const homeless = [...ctx.db.sensorsDB.getRange()].filter(({ value }) => !value.boundCameraId && !(value.roomId && roomIds.has(value.roomId)));
    if (!homeless.length) return;

    let fallback = catalog.rooms.find((room) => room.name.toLowerCase() === 'default');
    if (!fallback) {
      const room: DBRoom = { id: randomUUID(), name: 'Default', levelId: null, outdoor: false, publicSpace: false, note: '' };
      await ctx.db.roomsDB.put('rooms', { ...catalog, rooms: [...catalog.rooms, room] });
      fallback = room;
    }

    const roomId = fallback.id;
    await ctx.db.sensorsDB.transaction(() => {
      for (const { key, value } of homeless) ctx.db.sensorsDB.put(key, { ...value, roomId });
    });
    ctx.logger.log(`Sensors: ${homeless.length} sensor(s) without a room are now in the Default room`);
  },
};

export default migration;
