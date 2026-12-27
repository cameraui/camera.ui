import { installValidationText } from '@shared/types';
import * as zod from 'zod';
import { de, en } from 'zod/locales';

import { i18n } from '@/i18n/index.js';

import type { LanguageCode } from '@camera.ui/locales';

const FALLBACK = en().localeError;
const ZOD_LOCALES: Partial<Record<LanguageCode, zod.core.$ZodErrorMap>> = { de: de().localeError };

export function installValidationMessages(): void {
  installValidationText((key, values) => i18n.global.t(`common.validation.${key}`, values));
  zod.config({ localeError: (issue) => (ZOD_LOCALES[i18n.global.locale.value] ?? FALLBACK)(issue) });
}
