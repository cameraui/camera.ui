import { installValidationText } from '@shared/types';
import * as zod from 'zod';
import { de, en } from 'zod/locales';

import { i18n } from '@/i18n/index.js';

import type { SupportedLanguageAbbreviatons } from '@shared/types';

const ZOD_LOCALES: Record<SupportedLanguageAbbreviatons, zod.core.$ZodErrorMap> = { de: de().localeError, en: en().localeError };

export function installValidationMessages(): void {
  installValidationText((key, values) => i18n.global.t(`components.form.validation.${key}`, values));
  zod.config({ localeError: (issue) => ZOD_LOCALES[i18n.global.locale.value](issue) });
}
