import { i18n } from '@/i18n/index.js';
import { rightName } from './accessRights.js';

import type { ShownAutomation } from '@shared/types';

type LockedBy = NonNullable<ShownAutomation['lockedBy']>;

export function lockReason(lockedBy: LockedBy): string {
  if (lockedBy === 'other_user') return i18n.global.t('automations.page.other_account');
  return i18n.global.t('automations.page.needs_right', { right: rightName(lockedBy) });
}

export function refusalOf(error: unknown): string | undefined {
  const lockedBy = (error as { response?: { data?: { lockedBy?: LockedBy } } }).response?.data?.lockedBy;
  return lockedBy && lockReason(lockedBy);
}
