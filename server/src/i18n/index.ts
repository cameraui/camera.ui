import { translate } from '@camera.ui/locales';
import notifications from '@camera.ui/locales/server_notifications';
import { UnitSystem } from '@camera.ui/sdk';

import { tryInject } from '../container.js';

import type { Params, TextKey } from '@camera.ui/locales';
import type { Texts } from '@camera.ui/locales/server_notifications';
import type { LanguageAbbreviations } from '../api/schemas/users.schema.js';

export type MessageKey = TextKey<Texts>;

export function instanceLanguage(): LanguageAbbreviations {
  return tryInject('dbs')?.settingsDB.get('settings')?.language ?? 'en';
}

export function instanceUnitSystem(): UnitSystem {
  return tryInject('dbs')?.settingsDB.get('settings')?.unitSystem ?? UnitSystem.Metric;
}

export function t(key: MessageKey, params: Params = {}): string {
  return translate(notifications, instanceLanguage(), key, params);
}
