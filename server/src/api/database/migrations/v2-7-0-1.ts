import type { Migration } from './types.js';

const REMOVED = ['minConfidence', 'minTargetSize', 'maxTargetSize'];

const migration: Migration = {
  version: '2.7.0-1',
  description: 'autotracking no longer has its own confidence and object sizes',
  async up(ctx) {
    const { camerasDB, automationsDB } = ctx.db;
    await camerasDB.transaction(() => {
      for (const { key, value } of camerasDB.getRange()) {
        const autotrack = Object.entries(value.ptzAutotrack ?? {});
        const kept = autotrack.filter(([field]) => !REMOVED.includes(field));
        if (kept.length === autotrack.length) continue;
        camerasDB.put(key, { ...value, ptzAutotrack: Object.fromEntries(kept) as typeof value.ptzAutotrack });
      }
    });

    await automationsDB.transaction(() => {
      for (const { key, value: automation } of automationsDB.getRange()) {
        let changed = false;
        for (const node of automation.nodes ?? []) {
          const properties = node.type === 'action-camera-control' ? node.data.properties : undefined;
          if (!Array.isArray(properties)) continue;
          const kept = properties.filter((entry: { property?: string }) => entry.property !== 'ptzAutotrack.minConfidence');
          if (kept.length === properties.length) continue;
          node.data.properties = kept;
          changed = true;
        }
        if (changed) automationsDB.put(key, automation);
      }
    });
  },
};

export default migration;
