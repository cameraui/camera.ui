import axios from 'axios';

import { extractErrorMessage, isNoTargetError } from '@/common/utils.js';
import { i18n } from '@/i18n/index.js';

import type { CuiToastDismissEvent, CuiToastMessage } from '@/components/CuiToast/types.js';
import type { InterfaceKey } from '@camera.ui/locales/interface';

const SERVER_MESSAGES: Record<string, InterfaceKey> = {
  'Invalid username or password': 'login.sign_in.wrong_credentials',
  'Too many attempts. Try again later.': 'login.sign_in.too_many_attempts',
  'Invalid code': 'login.two_factor.invalid_code',
  'Current password is wrong': 'account.password.wrong_current',
};

export const cuiToastBus = useEventBus<CuiToastMessage | CuiToastDismissEvent>('cui-toast');

function isErrorMessage(detail: string | Error | unknown): detail is Error {
  return detail instanceof Error;
}

function detailText(detail: CuiToastMessage['detail']) {
  const text = isErrorMessage(detail) ? extractErrorMessage(detail) : detail;
  const key = typeof text === 'string' ? SERVER_MESSAGES[text] : undefined;
  return key ? i18n.global.t(key) : text;
}

export function useCuiToast() {
  const log = useLogger();

  const add = (message: CuiToastMessage) => {
    if (message.severity === 'error' && axios.isCancel(message.detail)) {
      if (!isNoTargetError(message.detail)) return;
      message.detail = i18n.global.t('servers.connection.not_connected');
    }

    if (message.detail === '') {
      message.detail = undefined;
    }

    if (message.severity === 'error' && message.detail) {
      log.error('Error detail:', message.detail);
    }

    cuiToastBus.emit({
      ...message,
      detail: detailText(message.detail),
    });
  };

  const dismiss = (id: string) => {
    cuiToastBus.emit({ type: 'dismiss', id });
  };

  return { add, dismiss };
}
