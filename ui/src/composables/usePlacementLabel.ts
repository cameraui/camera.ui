import { formatCardTime, formatTimeWithSeconds } from '@/common/format.js';
import { textOr } from '@/common/textOr.js';

import type { PlacementInfo } from '@shared/types';

export interface PlacementLabelOptions {
  until?: number;
  version?: string;
}

export function usePlacementLabel() {
  const { t } = useI18n();

  function placementLabel(placement: PlacementInfo | undefined, options: PlacementLabelOptions = {}): string | undefined {
    if (!placement) return undefined;
    const worker = placement.worker ?? placement.host;

    switch (placement.phase) {
      case 'local':
        return t('workers.placement.local');
      case 'pending':
        return t('workers.placement.pending', { worker });
      case 'provisioning':
        return options.version ? t('workers.placement.provisioning_version', { worker, version: options.version }) : t('workers.placement.provisioning', { worker });
      case 'spawned':
      case 'handshaking':
        return t('workers.placement.starting', { worker });
      case 'adopting':
        return t('workers.placement.adopting', { worker });
      case 'bound':
        return t('workers.placement.bound', { worker });
      case 'restarting':
        return t('workers.placement.restarting', { worker });
      case 'held':
        return options.until
          ? t('workers.placement.held_until', { worker, time: formatTimeWithSeconds(options.until) })
          : t('workers.placement.held', { worker, time: formatCardTime(placement.since) });
      case 'releasing':
        return t('workers.placement.releasing', { worker });
      case 'failed':
        return t('workers.placement.failed', { worker });
      case 'waiting-for-worker':
        return t('workers.placement.waiting', { worker });
      default:
        return undefined;
    }
  }

  function placementDetail(placement: PlacementInfo | undefined): string | undefined {
    if (!placement || placement.phase === 'local' || placement.phase === 'bound') return undefined;
    return placement.code ? textOr(`workers.placement_reason.${placement.code}`, placement.reason ?? '') : placement.reason;
  }

  function statusWithPlacement(status: string, placement: PlacementInfo | undefined): string {
    if (placement?.phase === 'waiting-for-worker') return placementLabel(placement) ?? status;
    const where = placement && placement.phase !== 'local' ? placementLabel(placement) : undefined;
    return where ? `${status}. ${where}` : status;
  }

  return {
    placementLabel,
    placementDetail,
    statusWithPlacement,
  };
}
