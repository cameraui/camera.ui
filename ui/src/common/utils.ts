import axios from 'axios';

import type { DBCamera } from '@shared/types';

export function isCancellationError(err: unknown): boolean {
  if (axios.isCancel(err)) return true;
  if (err instanceof Error) {
    const e = err as Error & { code?: string };
    if (e.code === 'ERR_CANCELED' || e.code === 'ECONNABORTED') return true;
    if (e.message === 'Request aborted' || e.message === 'canceled') return true;
  }
  return false;
}

export function isNoTargetError(err: unknown): boolean {
  return axios.isCancel(err) && err.message === 'http-transport: no target';
}

export interface FormattedTimestamp {
  timestamp: number;
  formattedTime: string;
}

export function formatDate(date: number | Date, type = 'ddd., D. MMM. YY'): string {
  if (typeof date === 'number') {
    date = new Date(date);
  }

  return useDateFormat(date, type).value;
}

export function formatTimestamp(timestamp: number, hideSeconds?: boolean): FormattedTimestamp {
  let formattedTime = useDateFormat(timestamp, 'HH:mm:ss').value;

  if (hideSeconds) {
    formattedTime = useDateFormat(timestamp, 'HH:mm').value;
  }

  return {
    timestamp,
    formattedTime,
  };
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function formatCardTime(ms: number): string {
  return withCardDate(ms, formatClock(ms));
}

export function formatCardTimeRange(startMs: number, endMs: number): string {
  return withCardDate(startMs, formatTimeRange(startMs, endMs));
}

export function formatDayTime(ms: number, locale: string): string {
  const sameDay = new Date(ms).toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(locale, { weekday: sameDay ? undefined : 'short', hour: '2-digit', minute: '2-digit' }).format(ms);
}

export function formatTimeRange(startMs: number, endMs: number): string {
  const start = formatClock(startMs);
  const end = formatClock(endMs);
  return start === end ? start : `${start}–${end}`;
}

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function withCardDate(ms: number, time: string): string {
  const date = new Date(ms);
  if (date.toDateString() === new Date().toDateString()) return time;
  return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${time}`;
}

export function formatRelativeTime(value: string | number | Date, now = Date.now()): string {
  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const seconds = Math.round((date.getTime() - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

  const divisions: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 60 * 60 * 24 * 365],
    ['month', 60 * 60 * 24 * 30],
    ['week', 60 * 60 * 24 * 7],
    ['day', 60 * 60 * 24],
    ['hour', 60 * 60],
    ['minute', 60],
    ['second', 1],
  ];

  for (const [unit, secondsInUnit] of divisions) {
    if (Math.abs(seconds) >= secondsInUnit || unit === 'second') {
      return rtf.format(Math.round(seconds / secondsInUnit), unit);
    }
  }

  return rtf.format(0, 'second');
}

export function formatCompactNumber(value: number): string {
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = -1;
  do {
    value /= 1024;
    unit++;
  } while (value >= 1024 && unit < units.length - 1);
  return `${value.toFixed(1)} ${units[unit]}`;
}

export function formatStorageSize(bytes: number): string {
  if (bytes >= 1e12) return `${(bytes / 1e12).toFixed(2)} TB`;
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(0)} MB`;
  return `${(bytes / 1e3).toFixed(0)} KB`;
}

export function notificationImageUrl(imageUrl?: string): string | undefined {
  if (!imageUrl) return undefined;

  let path = imageUrl;
  if (!path.startsWith('/')) {
    try {
      const parsed = new URL(path);
      path = parsed.pathname + parsed.search;
    } catch {
      return undefined;
    }
  }
  if (!path.startsWith('/api/')) return undefined;

  const connection = useConnection();
  const token = connection.accessToken.value;
  if (!token) return undefined;
  const origin = connection.endpoint.value ?? location.origin;
  const separator = path.includes('?') ? '&' : '?';
  return `${origin}${path}${separator}token=${token}`;
}

export function getImageUrl(img: string = 'logo-512.png'): string {
  if (img.startsWith('data:') || img.startsWith('blob:') || img.startsWith('http:') || img.startsWith('https:')) {
    return img;
  }

  const authStore = useAuthStore();
  const connection = useConnection();
  const origin = connection.endpoint.value ?? location.origin;
  const token = connection.accessToken.value;

  if (img.startsWith(location.origin)) {
    return origin + img;
  }

  if (img === 'ERROR' || img === '') {
    img = 'logo-256.png';
  }

  if (img === 'avatar') {
    const avatar = authStore.user?.avatar;
    if (token && avatar && avatar !== 'logo-256.png') {
      return `${origin}/api/files/${avatar}?token=${token}`;
    }
    img = 'logo-256.png';
  }

  if (img.includes('avatar')) {
    if (token) {
      return `${origin}/api/files/${img}?token=${token}`;
    }
    img = 'logo-256.png';
  }

  const baseDir = '/src/assets/images';
  const avatarPath = `${baseDir}/${img}`;

  const imgUrls = import.meta.glob('/src/assets/**', { eager: true }) as Record<string, { default: string }>;

  if (imgUrls[avatarPath]) {
    return imgUrls[avatarPath].default as string;
  }

  return '';
}

export async function readImgUpload(event: InputEvent): Promise<string | undefined> {
  return new Promise((resolve) => {
    event.preventDefault();

    const fileList: FileList | null = (event.target as HTMLInputElement)?.files;

    if (fileList) {
      const file = fileList[0];
      const reader = new FileReader();

      if (file) {
        reader.onload = (event: ProgressEvent<FileReader>): void => {
          const base64ImgString = event.target?.result ? (event.target?.result as string) : undefined;
          resolve(base64ImgString);
        };

        reader.readAsDataURL(file);
      } else {
        resolve(undefined);
      }
    }
  });
}

export function randomId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function randomLetter(length: number = 10): string {
  const rnd = () => Math.floor(Math.random() * 25 + 10).toString(36);
  return Array.from({ length }, rnd).join('');
}

export function deepToRaw<T extends Record<string, any>>(obj: T, seen = new WeakMap()): T {
  if (typeof obj !== 'object' || obj === null) {
    return obj;
  }

  if (seen.has(obj)) {
    return seen.get(obj);
  }

  if (Array.isArray(obj)) {
    const arr = [] as any[];
    seen.set(obj, arr);
    obj.forEach((item, index) => {
      arr[index] = deepToRaw(item, seen);
    });
    return arr as any;
  }

  const raw = {} as T;
  seen.set(obj, raw);
  Object.keys(obj).forEach((key) => {
    raw[key as keyof T] = deepToRaw(obj[key], seen);
  });

  return raw;
}

export function until(condition: () => boolean) {
  return {
    toBeTruthy: (timeout = 5000) =>
      new Promise<void>((resolve, reject) => {
        const start = Date.now();
        const check = () => {
          if (condition()) {
            resolve();
          } else if (Date.now() - start > timeout) {
            reject(new Error('Timeout waiting for condition'));
          } else {
            requestAnimationFrame(check);
          }
        };
        check();
      }),
  };
}

export function pluginMessageResponseTypeToToastType(type: 'error' | 'info' | 'success' | 'warning'): 'error' | 'info' | 'success' | 'warn' {
  switch (type) {
    case 'error':
      return 'error';
    case 'info':
      return 'info';
    case 'success':
      return 'success';
    case 'warning':
      return 'warn';
    default:
      return 'info';
  }
}

export function isNavigableRedirect(url: string): boolean {
  try {
    return !['javascript:', 'data:', 'vbscript:', 'blob:', 'file:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

export function isWebUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

export function isAppPath(url: string): boolean {
  return /^\/(?![/\\])/.test(url);
}

function legacyCopy(text: string): boolean {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('inputmode', 'none');
  ta.style.position = 'fixed';
  ta.style.top = '0';
  ta.style.left = '-9999px';
  ta.style.fontSize = '12pt';
  document.body.appendChild(ta);

  ta.focus({ preventScroll: true });
  ta.select();
  ta.setSelectionRange(0, text.length);

  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }

  ta.remove();
  return ok;
}

export function copyToClipboardSync(text: string): boolean {
  if (!text) {
    return false;
  }

  const ok = legacyCopy(text);
  navigator.clipboard?.writeText(text).catch(() => {});
  return ok;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) {
    return false;
  }

  const legacyOk = legacyCopy(text);

  let apiOk = false;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      apiOk = true;
    } catch {
      apiOk = false;
    }
  }

  return legacyOk || apiOk;
}

export function extractErrorMessage(error: unknown, fallback?: string): string {
  if (typeof error === 'object' && error !== null) {
    const responseData = (error as { response?: { data?: { message?: string } } }).response?.data;
    if (typeof responseData?.message === 'string') return responseData.message;
    if ('message' in error && typeof (error as { message: unknown }).message === 'string') {
      return (error as { message: string }).message;
    }
  }
  return fallback ?? String(error);
}

function isShallowEqual(a: object, b: object): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => (a as Record<string, unknown>)[key] === (b as Record<string, unknown>)[key]);
}

export function keepUnchangedItems<T extends object>(previous: T[] | undefined, next: T[], key: (item: T) => string): T[] {
  if (!previous) return next;

  const previousByKey = new Map(previous.map((item) => [key(item), item]));
  const items = next.map((item) => {
    const old = previousByKey.get(key(item));
    return old && isShallowEqual(old, item) ? old : item;
  });

  return items.length === previous.length && items.every((item, index) => item === previous[index]) ? previous : items;
}

export function cameraAspectRatio(camera?: DBCamera): number {
  const [width, height] = (camera?.interfaceSettings.aspectRatio ?? '16:9').split(':').map(Number);
  return width && height ? width / height : 16 / 9;
}

export function spanProgress(at: number, from: number, to: number): number | undefined {
  if (!at || to <= from) return undefined;
  return Math.min(Math.max((at - from) / (to - from), 0), 1);
}
