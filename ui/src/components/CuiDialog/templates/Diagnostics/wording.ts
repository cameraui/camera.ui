import { translate } from '@camera.ui/locales';
import texts from '@camera.ui/locales/diagnostics/en';

import { formatList, formatNumber } from '@/common/format.js';
import { i18n } from '@/i18n/index.js';

import type { TextKey } from '@camera.ui/locales';
import type { InterfaceTexts } from '@camera.ui/locales/interface';

type DiagnosticsKey = TextKey<Pick<InterfaceTexts, 'diagnostics'>>;

export interface Wording {
  text: (key: DiagnosticsKey, params?: Record<string, string>) => string;
  number: (value: number, options?: Intl.NumberFormatOptions) => string;
  list: (items: string[]) => string;
}

export const interfaceWording: Wording = {
  text: (key, params = {}) => i18n.global.t(key, params),
  number: formatNumber,
  list: formatList,
};

export const reportWording: Wording = {
  text: (key, params) => translate({ en: { diagnostics: texts } }, 'en', key, params),
  number: (value, options) => value.toLocaleString('en', options),
  list: (items) => new Intl.ListFormat('en').format(items),
};
