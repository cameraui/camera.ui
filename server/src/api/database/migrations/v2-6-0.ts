import type { Migration } from './types.js';

const migration: Migration = {
  version: '2.6.0',
  description: 'Assistant models can be switched off, existing ones stay on',
  async up(ctx) {
    const { assistantDB } = ctx.db;
    const settings = assistantDB.get('assistant');
    if (!settings) return;
    const models = settings.models.map((entry) => ({ ...entry, enabled: true }));
    await assistantDB.put('assistant', { ...settings, models });
  },
};

export default migration;
