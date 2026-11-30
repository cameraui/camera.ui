import type { Migration } from './types.js';

const OBJECT_LABELS = new Set(['motion', 'person', 'vehicle', 'animal']);

const migration: Migration = {
  version: '2.6.0-2',
  description: 'Detection trigger filters are alternatives, a face, plate or sound filter no longer needs the object too',
  async up(ctx) {
    await ctx.db.automationsDB.transaction(() => {
      for (const { key, value: automation } of ctx.db.automationsDB.getRange()) {
        let touched = false;

        for (const node of automation.nodes ?? []) {
          if (node.type !== 'trigger-detection') continue;
          const { detectionLabels, faceFilter, licensePlateFilter, audioLabels } = node.data;
          if (!Array.isArray(detectionLabels) || !detectionLabels.some((label) => OBJECT_LABELS.has(label))) continue;
          const narrowed = [faceFilter, licensePlateFilter, audioLabels].some((filter) => Array.isArray(filter) && filter.length > 0);
          if (!narrowed) continue;
          node.data = { ...node.data, detectionLabels: detectionLabels.filter((label) => !OBJECT_LABELS.has(label)) };
          touched = true;
        }

        if (!touched) continue;
        ctx.db.automationsDB.put(key, automation);
        ctx.logger.log(`Automation "${automation.name}": the detection trigger now fires on its face, plate or sound filter alone`);
      }
    });
  },
};

export default migration;
