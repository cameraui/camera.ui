import { i18n } from '@/i18n/index.js';

export function textOr(key: string, fallback: string): string {
  const { t, te } = i18n.global;
  return te(key) ? t(key) : fallback;
}
