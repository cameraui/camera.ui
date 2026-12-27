import { Severity } from '@camera.ui/sdk';
import { isCameraEventNotification, notificationCameraId, notificationPluginId } from '@shared/types';
import CameraIcon from '~icons/bx/cctv';
import AutomationIcon from '~icons/material-symbols/automation-outline';
import SensorIcon from '~icons/material-symbols/home-iot-device-outline';
import AlarmIcon from '~icons/mdi/alarm-light';
import WarnIcon from '~icons/mdi/alert';
import ErrorIcon from '~icons/mdi/alert-circle';
import CheckIcon from '~icons/mdi/check';
import TrashIcon from '~icons/mdi/delete-outline';
import PluginIcon from '~icons/mdi/puzzle-outline';
import SystemIcon from '~icons/mdi/server-outline';
import AssistantIcon from '~icons/tabler/sparkles';

import { formatMoment, formatTime } from '@/common/format.js';
import { sensorStateIcon } from '@/common/sensorDisplay.js';
import { notificationImageUrl } from '@/common/utils.js';

import type { StoredNotification } from '@shared/types';
import type { Component } from 'vue';
import type { EntryMenuPreview } from '@/components/CuiEntryMenu/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';

const DAY = 24 * 60 * 60_000;

export function useNotificationDisplay() {
  const { t } = useI18n();
  const { openTextDialog } = useCuiDialog();

  function sourceOf(item: StoredNotification): { icon: Component; label: string } {
    const pluginId = notificationPluginId(item);
    if (item.source.kind === 'automation') return { icon: AutomationIcon, label: item.sourceName ?? t('common.noun.automation') };
    if (item.source.kind === 'sensor') {
      const { sensorType, state } = item.data ?? {};
      const icon = typeof sensorType === 'string' && typeof state === 'string' ? sensorStateIcon(sensorType, state) : SensorIcon;
      return { icon, label: item.sourceName ?? t('common.noun.sensor') };
    }
    if (item.source.id === 'assistant') return { icon: AssistantIcon, label: t('common.noun.assistant') };
    if (pluginId) return { icon: notificationCameraId(item) ? CameraIcon : PluginIcon, label: item.sourceName ?? pluginId };
    return { icon: SystemIcon, label: t('common.noun.system') };
  }

  function cameraNameOf(item: StoredNotification): string | undefined {
    const stored = item.data?.cameraName;
    return item.cameraName ?? (typeof stored === 'string' ? stored : undefined);
  }

  function summaryOf(item: StoredNotification): string | undefined {
    // a sensor push carries the room as subtitle, the state is in the body
    if (item.source.kind === 'sensor') return [item.body, item.subtitle].filter(Boolean).join(' · ') || undefined;
    return item.subtitle || item.body || item.log?.messages[0]?.text;
  }

  function occurrencesOf(item: StoredNotification): string | undefined {
    if (!item.log || item.log.count < 2) return undefined;

    const { count, lastAt, messages } = item.log;
    const summary = occurrenceLabel(count, lastAt);
    const others = messages.length - 1;
    return others ? `${summary} · ${t('notification_center.list.other_messages', { count: others })}` : summary;
  }

  function occurrenceLabel(count: number, lastAt: number): string {
    const time = formatTime(lastAt);
    return count === 1 ? t('notification_center.list.reported_once', { time }) : t('notification_center.list.reported_repeatedly', { count, time });
  }

  function showsSource(item: StoredNotification): boolean {
    return sourceOf(item).label !== item.title;
  }

  function imageOf(item: StoredNotification): string | undefined {
    return notificationImageUrl(item.imageUrl);
  }

  function detailOf(item: StoredNotification): string | undefined {
    if (item.log || item.source.kind === 'sensor' || !item.subtitle) return undefined;
    return item.body;
  }

  function menuPreview(item: StoredNotification, entry: HTMLElement): EntryMenuPreview | undefined {
    const poster = imageOf(item);
    const text = fullTextOf(item, entry);
    if (!poster && !text) return undefined;
    const thumbnail = entry.querySelector('img');
    return { poster, text, aspect: thumbnail?.naturalHeight ? thumbnail.naturalWidth / thumbnail.naturalHeight : undefined };
  }

  function fullTextOf(item: StoredNotification, entry: HTMLElement): string | undefined {
    const summary = entry.querySelector<HTMLElement>('[data-lift-full]');
    const clamped = !!summary && summary.scrollHeight > summary.clientHeight;
    const detail = detailOf(item);
    if (!clamped && !detail) return undefined;
    return [summaryOf(item), detail].filter(Boolean).join('\n\n');
  }

  function videoOf(item: StoredNotification): string | undefined {
    return notificationImageUrl(item.videoUrl);
  }

  function isAlarm(item: StoredNotification): boolean {
    return isCameraEventNotification(item) && item.severity === Severity.Critical;
  }

  function shownSeverity(item: StoredNotification): Severity | undefined {
    if (isCameraEventNotification(item)) return isAlarm(item) ? Severity.Critical : undefined;
    return item.severity;
  }

  function isError(item: StoredNotification): boolean {
    const severity = shownSeverity(item);
    return severity === Severity.Error || severity === Severity.Critical;
  }

  function severityLabel(item: StoredNotification): string | undefined {
    if (isAlarm(item)) return t('notification_center.list.alarm');
    if (shownSeverity(item) === Severity.Warn) return t('common.severity.warning');
    if (isError(item)) return t('common.severity.error');
    return undefined;
  }

  function severityIcon(item: StoredNotification): Component | undefined {
    if (isAlarm(item)) return AlarmIcon;
    if (shownSeverity(item) === Severity.Warn) return WarnIcon;
    if (isError(item)) return ErrorIcon;
    return undefined;
  }

  function severityTextClass(item: StoredNotification): string {
    return isError(item) ? 'text-red-500' : 'text-orange-500';
  }

  function tileClass(item: StoredNotification): string {
    if (isError(item)) return 'bg-red-500/10 text-red-500';
    if (shownSeverity(item) === Severity.Warn) return 'bg-orange-500/10 text-orange-500';
    return 'bg-primary-500/10 text-primary-500';
  }

  function dayLabel(timestamp: number): string {
    const day = new Date(timestamp).toDateString();
    if (day === new Date().toDateString()) return t('common.time.today');
    if (day === new Date(Date.now() - DAY).toDateString()) return t('common.time.yesterday');
    return formatMoment(timestamp, { weekday: 'long', day: 'numeric', month: 'long' });
  }

  function entryItems(item: StoredNotification, actions: { toggleSeen: (item: StoredNotification) => void; remove: (item: StoredNotification) => void }): MenuItem[] {
    return [
      {
        key: 'seen',
        label: item.seenAt == null ? t('notification_center.list.mark_read') : t('notification_center.list.mark_unread'),
        icon: CheckIcon,
        onClick: () => actions.toggleSeen(item),
      },
      { key: 'delete', label: t('common.action.delete'), icon: TrashIcon, buttonProps: { severity: 'danger' }, onClick: () => actions.remove(item) },
    ];
  }

  function confirmDeleteAll(onConfirm: () => void): void {
    openTextDialog({
      data: {
        title: t('notification_center.list.delete_all'),
        contentText: t('notification_center.list.delete_all_confirm'),
        confirmText: t('common.action.delete'),
        confirmButtonProps: { severity: 'danger' },
      },
      onConfirm,
    });
  }

  return {
    confirmDeleteAll,
    entryItems,
    sourceOf,
    cameraNameOf,
    summaryOf,
    occurrencesOf,
    occurrenceLabel,
    showsSource,
    imageOf,
    detailOf,
    menuPreview,
    videoOf,
    isError,
    isAlarm,
    shownSeverity,
    severityLabel,
    severityIcon,
    severityTextClass,
    tileClass,
    dayLabel,
  };
}
