import { formatRelativeTime } from '@/common/format.js';

const MINUTE = 60_000;

export function useRelativeTime() {
  const { t } = useI18n();
  const now = useNow({ scheduler: (tick) => useIntervalFn(tick, 30_000) });

  function timeAgo(time: number): string {
    const elapsed = now.value.getTime() - time;
    if (elapsed < MINUTE) return t('sensors.history.just_now');
    return formatRelativeTime(time, now.value.getTime(), 'short');
  }

  return { now, timeAgo };
}
