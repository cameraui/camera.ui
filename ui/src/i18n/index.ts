import { LANGUAGES } from '@camera.ui/locales';
import { loadInterface } from '@camera.ui/locales/interface';
import { createI18n } from 'vue-i18n';

import type { LanguageCode } from '@camera.ui/locales';
import type { Messages } from '@camera.ui/locales/interface';

export const DEFAULT_LANGUAGE: LanguageCode = 'en';

export const i18n = createI18n({
  locale: DEFAULT_LANGUAGE as LanguageCode,
  fallbackLocale: DEFAULT_LANGUAGE,
  legacy: false,
  globalInjection: true,
  missingWarn: import.meta.env.DEV,
  fallbackWarn: false,
  messages: {} as Record<LanguageCode, Messages>,
});

export const componentTexts = shallowRef<Record<string, unknown>>({});

let wanted: LanguageCode | undefined;

export async function showLanguage(language: LanguageCode): Promise<void> {
  wanted = language;
  const { messages, components } = await loadInterface(language);
  if (wanted !== language) return;
  i18n.global.setLocaleMessage(language, messages);
  i18n.global.locale.value = language;
  componentTexts.value = components;
}

export function supportedLanguage(tag: string = navigator.language): LanguageCode {
  const base = tag.toLowerCase().split(/[-_]/)[0];
  return LANGUAGES.find(({ code }) => code === base)?.code ?? DEFAULT_LANGUAGE;
}
