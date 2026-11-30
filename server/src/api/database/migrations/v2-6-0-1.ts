import type { Migration } from './types.js';

const migration: Migration = {
  version: '2.6.0-1',
  description: 'Detection triggers take a list of cameras, empty watches every camera',
  async up(ctx) {
    await ctx.db.automationsDB.transaction(() => {
      for (const { key, value: automation } of ctx.db.automationsDB.getRange()) {
        let touched = false;
        let widened = false;

        for (const node of automation.nodes ?? []) {
          if (node.type !== 'trigger-detection' || Array.isArray(node.data.cameraIds)) continue;
          const { cameraId, ...data } = node.data;
          const picked = typeof cameraId === 'string' && cameraId !== '';
          node.data = { ...data, cameraIds: picked ? [cameraId] : [] };
          touched = true;
          if (!picked) widened = true;
        }

        if (!touched) continue;
        const disabled = widened && automation.enabled;
        if (disabled) automation.enabled = false;
        ctx.db.automationsDB.put(key, automation);
        if (disabled) ctx.logger.log(`Automation "${automation.name}": a detection trigger had no camera, it now watches every camera and the flow was switched off`);
      }
    });
  },
};

export default migration;
