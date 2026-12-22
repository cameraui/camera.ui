import type { StorageStats } from '@camera.ui/nvr';

export interface StorageForecast {
  perDayGB: number;
  neededGB?: number;
  lastsDays?: number;
}

const MAX_DAYS = 3650;

interface CameraDemand {
  perDayGB: number;
  days: number;
  capGB: number;
}

export function storageForecast(stats: StorageStats): StorageForecast | undefined {
  const demands = Object.values(stats.cameras)
    .filter((cam) => !cam.released && cam.recordingEnabled !== false && cam.bandwidthMBh > 0)
    .map((cam) => ({
      perDayGB: (cam.bandwidthMBh * 24) / 1000,
      days: (cam.ownLimits ? cam.retentionDays : stats.retentionDays) || Infinity,
      capGB: (cam.ownLimits && cam.maxStorageGB) || Infinity,
    }));
  if (!demands.length) return undefined;

  const needed = usageAfter(demands, Infinity);
  return {
    perDayGB: demands.reduce((sum, demand) => sum + demand.perDayGB, 0),
    neededGB: Number.isFinite(needed) ? needed : undefined,
    lastsDays: daysUntilFull(demands, needed, roomGB(stats)),
  };
}

function usageAfter(demands: CameraDemand[], days: number): number {
  return demands.reduce((sum, demand) => sum + Math.min(demand.perDayGB * Math.min(days, demand.days), demand.capGB), 0);
}

function roomGB(stats: StorageStats): number | undefined {
  if (stats.reserveGB === undefined) return undefined;
  const room = Math.max(0, stats.nvrUsedGB + stats.diskFreeGB - stats.reserveGB);
  return stats.nvrQuotaGB > 0 ? Math.min(stats.nvrQuotaGB, room) : room;
}

function daysUntilFull(demands: CameraDemand[], needed: number, room: number | undefined): number | undefined {
  if (room === undefined || needed <= room) return undefined;
  let days = 0;
  while (days < MAX_DAYS && usageAfter(demands, days + 1) <= room) days++;
  return days < MAX_DAYS ? days : undefined;
}
