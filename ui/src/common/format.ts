import { formatLocale } from '@camera.ui/locales';

import { i18n } from '@/i18n/index.js';

type Moment = number | string | Date;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * DAY],
  ['month', 30 * DAY],
  ['week', 7 * DAY],
  ['day', DAY],
  ['hour', HOUR],
  ['minute', MINUTE],
  ['second', 1000],
];

const DATE_PICKER_PARTS: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = { day: 'dd', month: 'mm', year: 'yy' };

const formats = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat | Intl.RelativeTimeFormat | Intl.ListFormat>();

export function currentLocale(): string {
  return formatLocale(i18n.global.locale.value);
}

export function clockHours(): '12' | '24' {
  return new Intl.Locale(currentLocale()).hourCycle?.startsWith('h1') ? '12' : '24';
}

export function datePickerFormat(): { dateFormat: string; firstDayOfWeek?: number } {
  const language = currentLocale();
  const parts = new Intl.DateTimeFormat(language, { day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts();
  const dateFormat = parts.map(({ type, value }) => DATE_PICKER_PARTS[type] ?? value).join('');
  const locale = new Intl.Locale(language) as Intl.Locale & { getWeekInfo?: () => { firstDay: number } };
  const firstDay = locale.getWeekInfo?.().firstDay;
  return firstDay ? { dateFormat, firstDayOfWeek: firstDay % 7 } : { dateFormat };
}

export function formatMoment(moment: Moment, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(moment);
  if (Number.isNaN(date.getTime())) return '';
  // a formatter keeps the time zone it was created in
  const kind = `date${new Date().getTimezoneOffset()}`;
  return cached(kind, options, (locale) => new Intl.DateTimeFormat(locale, options)).format(date);
}

export function formatDateTime(moment: Moment): string {
  return formatMoment(moment, { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatDate(moment: Moment): string {
  return formatMoment(moment, { dateStyle: 'medium' });
}

export function formatTime(moment: Moment): string {
  return formatMoment(moment, { hour: '2-digit', minute: '2-digit' });
}

export function formatTimeWithSeconds(moment: Moment): string {
  return formatMoment(moment, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatTimeRange(start: number, end: number): string {
  const from = formatTime(start);
  const to = formatTime(end);
  return from === to ? from : `${from}–${to}`;
}

export function formatCardTime(moment: number): string {
  return withCardDate(moment, formatTime(moment));
}

export function formatCardTimeRange(start: number, end: number): string {
  return withCardDate(start, formatTimeRange(start, end));
}

export function formatDayTime(moment: number): string {
  return formatMoment(moment, { weekday: isToday(moment) ? undefined : 'short', hour: '2-digit', minute: '2-digit' });
}

export function formatDayName(moment: number): string {
  if (isToday(moment)) return i18n.global.t('common.time.today');
  if (isToday(moment + DAY)) return i18n.global.t('common.time.yesterday');
  return formatMoment(moment, { weekday: 'long', day: 'numeric', month: 'long' });
}

export function formatRelativeTime(moment: Moment, now = Date.now(), style: Intl.RelativeTimeFormatStyle = 'long'): string {
  const elapsed = new Date(moment).getTime() - now;
  if (Number.isNaN(elapsed)) return '';
  const [unit, length] = RELATIVE_UNITS.find(([, ms]) => Math.abs(elapsed) >= ms) ?? ['second', 1000];
  const options: Intl.RelativeTimeFormatOptions = { numeric: unit === 'second' ? 'auto' : 'always', style };
  return cached('relative', options, (locale) => new Intl.RelativeTimeFormat(locale, options)).format(Math.trunc(elapsed / length), unit);
}

export function formatAge(ms: number): string {
  const entry = RELATIVE_UNITS.find(([, length]) => ms >= length);
  if (!entry) return formatRelativeTime(0, 0);
  const [unit, length] = entry;
  return formatUnit(Math.floor(ms / length), unit);
}

export function formatNumber(value: number, options: Intl.NumberFormatOptions = {}): string {
  return cached('number', options, (locale) => new Intl.NumberFormat(locale, options)).format(value);
}

export function formatCompactNumber(value: number): string {
  return formatNumber(value, { notation: 'compact', maximumFractionDigits: 1 });
}

export function formatPercent(share: number, maximumFractionDigits = 0): string {
  return formatNumber(share, { style: 'percent', maximumFractionDigits });
}

export function formatUnit(value: number, unit: string, unitDisplay: 'short' | 'long' | 'narrow' = 'short', maximumFractionDigits = 1): string {
  return formatNumber(value, { style: 'unit', unit, unitDisplay, maximumFractionDigits });
}

export function formatDuration(ms: number, unitDisplay: 'short' | 'long' | 'narrow' = 'short'): string {
  if (ms < 1000) return formatUnit(Math.round(ms), 'millisecond', unitDisplay);
  if (ms < 10_000) return formatUnit(ms / 1000, 'second', unitDisplay);
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return formatUnit(seconds, 'second', unitDisplay);
  if (seconds < 3600) return twoUnits(Math.floor(seconds / 60), 'minute', seconds % 60, 'second', unitDisplay);
  const minutes = Math.floor(seconds / 60);
  if (minutes < 24 * 60) return twoUnits(Math.floor(minutes / 60), 'hour', minutes % 60, 'minute', unitDisplay);
  const hours = Math.floor(minutes / 60);
  return twoUnits(Math.floor(hours / 24), 'day', hours % 24, 'hour', unitDisplay);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${formatNumber(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  const step = Math.min(units.length, Math.floor(Math.log2(bytes) / 10));
  return `${formatNumber(bytes / 1024 ** step, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${units[step - 1]}`;
}

export function formatStorageSize(bytes: number): string {
  if (bytes >= 1e12) return `${formatNumber(bytes / 1e12, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TB`;
  if (bytes >= 1e9) return `${formatNumber(bytes / 1e9, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} GB`;
  if (bytes >= 1e6) return `${formatNumber(bytes / 1e6, { maximumFractionDigits: 0 })} MB`;
  return `${formatNumber(bytes / 1e3, { maximumFractionDigits: 0 })} KB`;
}

export function formatList(items: string[], type: Intl.ListFormatType = 'conjunction'): string {
  return cached('list', { type }, (locale) => new Intl.ListFormat(locale, { type })).format(items);
}

function cached<T extends Intl.DateTimeFormat | Intl.NumberFormat | Intl.RelativeTimeFormat | Intl.ListFormat>(
  kind: string,
  options: object,
  create: (locale: string) => T,
): T {
  const key = `${kind}:${i18n.global.locale.value}:${JSON.stringify(options)}`;
  let format = formats.get(key) as T | undefined;
  if (!format) {
    format = create(currentLocale());
    formats.set(key, format);
  }
  return format;
}

function twoUnits(large: number, largeUnit: string, small: number, smallUnit: string, unitDisplay: 'short' | 'long' | 'narrow'): string {
  const first = formatUnit(large, largeUnit, unitDisplay);
  return small ? `${first} ${formatUnit(small, smallUnit, unitDisplay)}` : first;
}

function isToday(moment: number): boolean {
  return new Date(moment).toDateString() === new Date().toDateString();
}

function withCardDate(moment: number, time: string): string {
  return isToday(moment) ? time : `${formatMoment(moment, { month: 'short', day: 'numeric' })} ${time}`;
}
