import { i18n } from '@/i18n/index.js';

export function roomName(room: string): string {
  return room === 'Default' ? i18n.global.t('cameras.room.default') : room;
}
