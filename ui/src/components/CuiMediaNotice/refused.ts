import type { PlaybackNotice } from './types.js';

export function refusedNotice(): PlaybackNotice {
  return nvrUpdatePending() ? 'nvr_updating' : 'forbidden';
}
