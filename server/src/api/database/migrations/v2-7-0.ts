import type { Migration } from './types.js';

const migration: Migration = {
  version: '2.7.0',
  description: 'the live view of cameras on high resolution adapts to the connection',
  async up(ctx) {
    const { camerasDB } = ctx.db;
    await camerasDB.transaction(() => {
      for (const { key, value } of camerasDB.getRange()) {
        if (value.interfaceSettings?.streamingSource !== 'high-resolution') continue;
        camerasDB.put(key, { ...value, interfaceSettings: { ...value.interfaceSettings, streamingSource: 'auto' } });
      }
    });
  },
};

export default migration;
