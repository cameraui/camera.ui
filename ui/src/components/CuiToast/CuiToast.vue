<template>
  <Toaster rich-colors :position="mdBreakpoint ? 'top-center' : 'bottom-right'" :visible-toasts="3" :theme="theme" />
</template>

<script setup lang="ts">
import { Toaster, toast } from 'vue-sonner';

import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { CuiToastDismissEvent, CuiToastMessage, CuiToastSeverity } from './types.js';

const log = useLogger();
const { t } = useI18n();
const { mdBreakpoint } = useSharedCuiBreakpoint();

const themeStore = useThemeStore();
const { theme } = storeToRefs(themeStore);

const severityMap = {
  success: toast.success,
  error: toast.error,
  warn: toast.warning,
  warning: toast.warning,
  info: toast.info,
} as const;

const TITLE_KEYS: Record<CuiToastSeverity, InterfaceKey> = {
  success: 'common.severity.success',
  error: 'common.severity.error',
  warn: 'common.severity.warning',
  warning: 'common.severity.warning',
  info: 'common.severity.info',
};

function isDismissEvent(payload: CuiToastMessage | CuiToastDismissEvent): payload is CuiToastDismissEvent {
  return (payload as CuiToastDismissEvent).type === 'dismiss';
}

const stopBus = cuiToastBus.on((payload: CuiToastMessage | CuiToastDismissEvent) => {
  if (isDismissEvent(payload)) {
    toast.dismiss(payload.id);
    return;
  }

  const message = payload;
  const toastFn = severityMap[message.severity] || toast;
  const title = message.summary || t(TITLE_KEYS[message.severity]);

  let actionConfig: { label: string; onClick: (e: MouseEvent) => void } | undefined;
  if (message.action) {
    const { label, loadingLabel, onClick } = message.action;
    const id = message.id;
    actionConfig = {
      label,
      onClick: (e: MouseEvent) => {
        // keeps the toast open, the caller dismisses it
        e.preventDefault();
        e.stopPropagation();
        const result = onClick();
        if (result instanceof Promise && id) {
          toast.loading(loadingLabel ?? label, { id, duration: Number.POSITIVE_INFINITY });
          result.catch((err) => {
            log.error('action failed', err);
            toast.error(t('common.severity.error'), { id });
          });
        }
      },
    };
  }

  toastFn(title, {
    id: message.id,
    description: message.detail as string | undefined,
    duration: message.persistent ? Number.POSITIVE_INFINITY : (message.life ?? 3000),
    action: actionConfig,
  });
});

tryOnScopeDispose(stopBus);
</script>
