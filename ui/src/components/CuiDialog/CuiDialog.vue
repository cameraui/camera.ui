<template>
  <div class="p-dialog-content non-draggable-region">
    <div
      ref="dialogHeader"
      class="p-dialog-header justify-start gap-1"
      :class="{
        'touch-none': swipeRoot,
        'cursor-move': draggable,
        'pt-6!': isElectronApp && !floating,
        'pt-3! pr-3! pl-6!': floating,
      }"
    >
      <Transition name="slide-left">
        <div v-if="showBackButton" class="p-dialog-header-actions">
          <Button severity="secondary" text rounded class="p-dialog-back-button" @click="stepper?.goToMainTab">
            <template #icon>
              <i-octicon:chevron-left-16 width="100%" height="100%" />
            </template>
          </Button>
        </div>
      </Transition>

      <span class="p-dialog-title truncate min-w-0 flex-1">{{ dialogTitle }}</span>

      <div class="p-dialog-header-actions ml-auto gap-2">
        <Button
          v-for="(action, idx) in headerActions ?? []"
          :key="idx"
          v-tooltip.bottom="action.tooltip ? { value: action.tooltip } : undefined"
          severity="secondary"
          text
          rounded
          :loading="action.loading"
          :disabled="action.disabled"
          class="p-dialog-close-button"
          :class="{ '!text-primary': action.toggle && headerActionToggles[idx] }"
          @click="
            () => {
              if (action.toggle) headerActionToggles[idx] = !headerActionToggles[idx];
              action.onClick();
            }
          "
        >
          <template #icon>
            <component :is="action.icon" width="100%" height="100%" />
          </template>
        </Button>
        <Button
          v-if="goTo"
          v-tooltip.bottom="{ value: $t('common.action.open') }"
          severity="secondary"
          text
          rounded
          class="p-dialog-close-button"
          @click="goToPage(goTo)"
        >
          <template #icon>
            <i-fluent:open-16-filled width="100%" height="100%" />
          </template>
        </Button>
        <Button v-if="closable" severity="secondary" text rounded class="p-dialog-close-button" @click="dialogRef.close">
          <template #icon>
            <i-mdi:close width="100%" height="100%" />
          </template>
        </Button>
      </div>
    </div>

    <div
      ref="dialogBody"
      :class="[
        'p-dialog-body flex justify-center w-full overflow-y-auto py-1',
        floating ? 'px-6' : 'px-5',
        {
          'h-full': fullscreen,
          'cursor-pointer': contentClickConfirms,
          'cui-dialog-edge not-md:px-0': mobileEdgeToEdge,
        },
        dialogContentClass,
      ]"
      :style="dialogContentStyle"
      @click="onBodyClick"
    >
      <span v-if="contentText && !md" class="text-wrap">{{ contentText }}</span>
      <CuiMarkdownContent v-else-if="contentText && md" :content="contentText" />
      <CuiImage v-else-if="src" :src :alt="dialogTitle" image-container-class="w-full h-full" />
      <component :is="templates?.content" v-else ref="componentRef" class="w-full h-full relative" v-bind="contentProps" v-on="dialogRef.options.events || {}" />
    </div>

    <div class="mt-auto"></div>

    <div
      v-if="!hideCancelButton || !hideConfirmButton"
      class="flex items-center justify-center shrink-0 w-full p-5 pb-safe-offset-5 mt-5 self-end"
      :class="{ 'px-6': floating, 'not-md:mt-0': mobileEdgeToEdge }"
      :style="{
        background: 'var(--border-color)',
      }"
    >
      <Button v-if="!hideCancelButton" v-bind="cancelProps" :loading="isLoading" class="cui-button-medium" @click="onCancel" />
      <div class="ml-auto" />
      <Button
        v-if="!hideConfirmButton"
        v-bind="confirmProps"
        :loading="isLoading"
        :disabled="disabled || contentPending || isLoading"
        class="cui-button-medium"
        @click="onConfirm"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { appRootElement } from '@/common/appRoot.js';
import { asyncComponent } from '@/common/asyncComponent.js';

import type { CuiButtonAttrs } from '@/components/CuiButton/types.js';
import type { ContentProps, CustomDialogComponent, DeepShallowRef, DialogTemplates } from '@/composables/useCuiDialog.js';
import type { DynamicDialogInstance } from 'openvue/dynamicdialogoptions';

const CuiMarkdownContent = asyncComponent(() => import('@/components/CuiMarkdownContent/CuiMarkdownContent.vue'));

const router = useRouter();
const toast = useCuiToast();
const { t } = useI18n();
const { mdBreakpoint } = useSharedCuiBreakpoint();
const { width: windowWidth, height: windowHeight } = useSharedWindowSize();
const { isElectronApp } = useElectron();

const dialogRef = inject<Ref<DynamicDialogInstance>>('dialogRef')!;

const dialogHeader = useTemplateRef<HTMLElement>('dialogHeader');
const dialogBody = useTemplateRef<HTMLElement>('dialogBody');
const props = toRefs(dialogRef.value.data as ContentProps) as DeepShallowRef<ContentProps>;
const {
  contentText,
  contentProps,
  loading,
  disabled,
  cancelButtonProps,
  confirmButtonProps,
  hideCancelButton,
  hideConfirmButton,
  dialogContentClass,
  dialogContentStyle,
  cancelText,
  confirmText,
  stayActive,
  awaitConfirm,
  src,
  title,
  fullscreen,
  closable,
  tabs,
  goTo,
  draggable,
  blockDragOnSelectors,
  rootId,
  markdown: md,
  headerActions,
  contentClickConfirms,
  mobileEdgeToEdge,
} = props;

provide('dialogRefProps', props);
provide('dialogConfirm', onConfirm);

const headerActionToggles = reactive<Record<number, boolean>>({});
provide('dialogHeaderToggles', headerActionToggles);

const templates = dialogRef.value.options.templates as Partial<DialogTemplates> | undefined;
const appEl = useElementSize(appRootElement());

const componentIsLoading = ref(false);
const componentRef = ref<CustomDialogComponent | null>(null);
const showBackButton = ref(false);
const dialogTitle = ref(title.value);
const hasDragged = ref(false);

provide('dialogTitle', dialogTitle);

useStatusClearance(dialogBody);

let stepper: ReturnType<typeof useCuiDialogStepper> | undefined;

const { style, x, y } = useDraggable(dialogHeader, {
  disabled: !draggable?.value,
  containerElement() {
    return appRootElement();
  },
  onStart(_position, event) {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('button')) return false;
    for (const selector of blockDragOnSelectors?.value ?? []) {
      if (target.closest(selector)) return false;
    }
  },
  onMove() {
    hasDragged.value = true;
  },
});

const swipeRoot = computed(() => {
  return mdBreakpoint.value && componentRef.value?.closesBySwipe ? dialogHeader.value?.closest<HTMLElement>('.p-dialog') : undefined;
});

const { style: swipeStyle } = useSwipeDismiss(swipeRoot, {
  enabled: ({ target }) => Boolean(dialogHeader.value?.contains(target as Node) || componentRef.value?.closesBySwipe?.(target as Node)),
  onDismiss: () => {
    swipeRoot.value?.classList.add('cui-dialog-swiped');
    dialogRef.value.close();
  },
});

const maxX = computed(() => {
  const rootElement = document.getElementById(rootId?.value || '');
  if (!rootElement) return Infinity;

  const dialogWidth = rootElement.offsetWidth;
  return appEl.width.value - dialogWidth;
});

const maxY = computed(() => {
  const rootElement = document.getElementById(rootId?.value || '');
  if (!rootElement) return Infinity;

  const dialogHeight = rootElement.offsetHeight;
  return appEl.height.value - dialogHeight;
});

const contentPending = computed(() => Boolean(templates?.content && !contentText?.value && !src?.value && !componentRef.value));
const isLoading = computed(() => Boolean(componentIsLoading.value || loading?.value || toValue(componentRef.value?.isLoading)));

const floating = computed(() => !fullscreen?.value && !mdBreakpoint.value);
const isStepper = computed(() => tabs.value !== undefined && tabs.value.length > 0);

const cancelLabel = computed(() => toValue(componentRef.value?.cancelText) || cancelText?.value || t('common.action.close'));
const confirmLabel = computed(() => toValue(componentRef.value?.confirmText) || confirmText?.value || t('common.action.save'));

const cancelProps = computed<CuiButtonAttrs>(() => {
  return {
    ...cancelButtonProps?.value,
    label: cancelLabel.value,
    loading: undefined, // controlled by the dialog
    size: 'small',
    severity: cancelButtonProps?.value && 'severity' in cancelButtonProps.value ? cancelButtonProps.value.severity : 'secondary',
    class: undefined,
  };
});

const confirmProps = computed<CuiButtonAttrs>(() => {
  return {
    ...confirmButtonProps?.value,
    label: confirmLabel.value,
    loading: undefined, // controlled by the dialog
    size: 'small',
    severity: confirmButtonProps?.value && 'severity' in confirmButtonProps.value ? confirmButtonProps.value.severity : 'success',
    class: 'ml-auto',
    disabled: disabled.value,
  };
});

function onBodyClick(): void {
  if (contentClickConfirms?.value) {
    onConfirm();
  }
}

function goToPage(path: string): void {
  const resolved = componentRef.value?.resolveGoTo?.();
  dialogRef.value.close();
  router.push(resolved ?? path);
}

async function onCancel() {
  try {
    componentIsLoading.value = true;
    const data = await componentRef.value?.onCancel?.();

    if (data === null) {
      return;
    }

    dialogRef.value.close({ status: 'cancel', data });
  } catch (error: any) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  } finally {
    componentIsLoading.value = false;
  }
}

async function onConfirm() {
  if (contentPending.value || isLoading.value) return;
  try {
    componentIsLoading.value = true;
    const data = await componentRef.value?.onConfirm?.();

    if (data === null) {
      return;
    }

    if (awaitConfirm?.value) {
      await dialogRef.value.options.onConfirm?.(data);
      dialogRef.value.close({ status: 'settled', data });
    } else if (!stayActive?.value) {
      dialogRef.value.close({ status: 'confirm', data });
    } else {
      dialogRef.value.options.onConfirm?.(data);
    }
  } catch (error: any) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  } finally {
    componentIsLoading.value = false;
  }
}

function bringToFront(): void {
  bringDialogToFront(rootId?.value || '');
}

if (isStepper.value) {
  stepper = useCuiDialogStepper(tabs.value ?? []);

  watch(
    stepper.isMainTab,
    (isMain) => {
      showBackButton.value = !isMain;
    },
    { immediate: true },
  );

  stepper.on('updateTabTitle', ({ tabId, title: newTitle }) => {
    if (stepper?.currentTab.value === tabId && title?.value) {
      dialogTitle.value = newTitle;
    }
  });

  stepper.on('tabChange', (tab) => {
    dialogTitle.value = tab?.title ?? title.value;
  });
}

watch(swipeStyle, (current, previous) => {
  const reset = Object.fromEntries(Object.keys(previous ?? {}).map((property) => [property, '']));
  if (swipeRoot.value) Object.assign(swipeRoot.value.style, reset, current);
});

watch([style, windowWidth, windowHeight], () => {
  if (!hasDragged.value) return;

  const rootElement = document.getElementById(rootId?.value || '');
  if (rootElement) {
    const boundedX = Math.max(0, Math.min(x.value, maxX.value));
    const boundedY = Math.max(0, Math.min(y.value, maxY.value));

    rootElement.style.left = `${boundedX}px`;
    rootElement.style.top = `${boundedY}px`;
  }
});

onMounted(() => {
  const rootElement = document.getElementById(rootId?.value || '');
  const mask = rootElement?.closest('.p-dialog-mask') as HTMLElement | null;
  if (mask) {
    mask.addEventListener('pointerdown', bringToFront);
    bringToFront();
  }
});

onUnmounted(() => {
  const rootElement = document.getElementById(rootId?.value || '');
  const mask = rootElement?.closest('.p-dialog-mask') as HTMLElement | null;
  if (mask) {
    mask.removeEventListener('pointerdown', bringToFront);
  }
});
</script>

<style scoped></style>
