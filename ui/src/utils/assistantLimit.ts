import { i18n } from '@/i18n/index.js';

export function assistantLimitText(error: { status?: number }): string | undefined {
  if (error.status === 402) return i18n.global.t('assistant.failure.cost_limit');
  if (error.status === 429) return i18n.global.t('assistant.failure.too_fast');
  return undefined;
}
