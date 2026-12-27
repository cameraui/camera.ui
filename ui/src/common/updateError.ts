import { i18n } from '@/i18n/index.js';

import type { UpdateFailure } from '@shared/types';

export function updateErrorText({ error, failure }: { error?: string; failure?: UpdateFailure }): string | undefined {
  return failure ? i18n.global.t(`updates.failure.${failure.code}`, failure.params ?? {}) : error;
}
