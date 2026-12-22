import { UnitSystem } from '@camera.ui/sdk';

import { tryInject } from '../container.js';
import { translate } from './translate.js';

import type { LanguageAbbreviations } from '../api/schemas/users.schema.js';
import type { MessageKey } from './translate.js';

export type { Messages } from './translate.js';

export function instanceLanguage(): LanguageAbbreviations {
  return tryInject('dbs')?.settingsDB.get('settings')?.language ?? 'en';
}

export function instanceUnitSystem(): UnitSystem {
  return tryInject('dbs')?.settingsDB.get('settings')?.unitSystem ?? UnitSystem.Metric;
}

export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  return translate(instanceLanguage(), key, params);
}
