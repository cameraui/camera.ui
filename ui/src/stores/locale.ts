import { LANGUAGES } from '@camera.ui/locales';
import { Logger } from '@camera.ui/logger';
import { usePrimeVue } from 'openvue/config';

import { isHomeAssistant } from '@/common/base.js';
import { datePickerFormat } from '@/common/format.js';
import { setPushLanguage } from '@/common/pushControls.js';
import { componentTexts, i18n, showLanguage, supportedLanguage } from '@/i18n/index.js';

import type { LanguageCode } from '@camera.ui/locales';
import type { UserLanguage } from '@shared/types';

const log = new Logger('Language');

const HA_LANGUAGE_KEY = 'selectedLanguage';

const language = useLocalStorage<UserLanguage>('language', 'auto');
const locale = computed<LanguageCode>(() => (language.value === 'auto' ? supportedLanguage() : supportedLanguage(language.value)));

function readHaLanguage(): string | null {
  const raw = localStorage.getItem(HA_LANGUAGE_KEY);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    return typeof value === 'string' ? value : null;
  } catch {
    return raw;
  }
}

function readHostLanguage(): string | null {
  if (typeof window === 'undefined') return null;
  const param = new URLSearchParams(window.location.search).get('cui_lang');
  if (param) return param;
  return isHomeAssistant() ? readHaLanguage() : null;
}

export async function loadStartLanguage(): Promise<void> {
  const host = readHostLanguage();
  await showLanguage(host ? supportedLanguage(host) : locale.value);
}

export const useLocaleStore = defineStore('locale', () => {
  const authStore = useAuthStore();
  const primevue = usePrimeVue();
  const { electron } = useElectron();

  const languageOptions = computed(() => [
    { label: i18n.global.t('appearance.language.system'), value: 'auto' as UserLanguage },
    ...LANGUAGES.map(({ code, name }) => ({ label: name, value: code as UserLanguage })),
  ]);

  let serverLanguage: UserLanguage | null = null;

  function applyServerLanguage(l: UserLanguage) {
    serverLanguage = l;
    language.value = l;
  }

  function applyHostLanguage(hostLang: string) {
    applyServerLanguage(supportedLanguage(hostLang));
  }

  watch(language, (l) => {
    if (l === serverLanguage) return;
    serverLanguage = l;
    if (authStore.isLoggedIn) {
      authStore.updateUser({ preferences: { language: l } });
    }
  });

  watch(locale, (l) => {
    electron?.send('change-language', l);
    setPushLanguage(l);
    showLanguage(l).catch((error) => log.error('The language could not be loaded', error));
  });

  watch(
    componentTexts,
    (texts) => {
      const aria = {
        ...primevue.config.locale?.aria,
        ...(texts.aria as object | undefined),
        showPassword: i18n.global.t('common.action.show_password'),
        hidePassword: i18n.global.t('common.action.hide_password'),
      };
      primevue.config.locale = { ...primevue.config.locale, ...texts, ...datePickerFormat(), aria } as typeof primevue.config.locale;
    },
    { immediate: true },
  );

  if (!isHomeAssistant()) {
    watch(
      i18n.global.locale,
      (l) => {
        document.documentElement.lang = l;
      },
      { immediate: true },
    );
  }

  const hostLanguage = readHostLanguage();
  if (hostLanguage) {
    applyHostLanguage(hostLanguage);
  }

  if (isHomeAssistant() && typeof window !== 'undefined') {
    window.addEventListener('storage', (event) => {
      if (event.key !== HA_LANGUAGE_KEY) return;
      const lang = readHaLanguage();
      if (lang) applyHostLanguage(lang);
    });
  }

  electron?.send('change-language', locale.value);
  setPushLanguage(locale.value);

  const channel = useSocket('/camera.ui');
  channel.on<{ language: UserLanguage }>('user-language', (payload) => {
    if (payload?.language) {
      applyServerLanguage(payload.language);
    }
  });

  return {
    language,
    languageOptions,
    locale,
    applyServerLanguage,
    applyHostLanguage,
  };
});
