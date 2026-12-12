import type { SunEvent } from '../types.js';

export function useSunEventOptions(): { label: string; value: SunEvent }[] {
  const { t } = useI18n();
  return (['dawn', 'sunrise', 'sunset', 'dusk'] as const).map((value) => ({ label: t(`components.automation_nodes.sun_${value}`), value }));
}
