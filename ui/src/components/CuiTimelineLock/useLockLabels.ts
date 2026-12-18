import { formatCardTime, formatCardTimeRange } from '@/common/utils.js';

export function useLockLabels() {
  const { t } = useI18n();

  function lockDaysLabel(days: number): string {
    return days === 0 ? t('components.player.lock_forever') : t('components.player.lock_days', days);
  }

  function lockUntilLabel(expiresMs: number): string {
    return expiresMs === 0 ? t('components.player.lock_forever') : t('components.player.lock_until', { time: formatCardTime(expiresMs) });
  }

  function lockRangeLabel(startMs: number, endMs: number): string {
    if (new Date(startMs).toDateString() === new Date(endMs).toDateString()) return formatCardTimeRange(startMs, endMs);
    return `${formatCardTime(startMs)} – ${formatCardTime(endMs)}`;
  }

  return { lockDaysLabel, lockUntilLabel, lockRangeLabel };
}
