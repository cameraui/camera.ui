<template>
  <header
    class="cui-topbar fixed flex flex-row items-center top-0 left-0 right-0 pt-safe pr-safe draggable-region"
    :class="{
      '!border-none': phoneChrome,
    }"
    :style="{
      height: `calc(${topbarHeight}px + var(--safe-area-inset-top) + ${TOPBAR_SIZE.ELECTRON_OFFSET}px)`,
      viewTransitionName: 'cui-topbar',
      background: phoneChrome ? 'var(--ground-background)' : undefined,
      paddingTop: isElectronApp ? `calc(${TOPBAR_SIZE.ELECTRON_OFFSET}px + var(--safe-area-inset-top))` : statusCorner ? 'var(--safe-area-inset-top)' : undefined,
      paddingLeft: phoneChrome ? paddingLeft : undefined,
      paddingRight,
    }"
  >
    <div v-if="phoneChrome && !minifiedTopbar" class="flex flex-row items-center flex-1 p-2 gap-1">
      <div class="flex-1 flex items-center justify-start min-w-0">
        <Button
          v-if="canToggleHostMenu"
          v-tooltip.bottom="$t('views.menu.home_assistant')"
          class="cui-button relative p-2 text-color non-draggable-region"
          severity="secondary"
          text
          @click="toggleHostMenu()"
        >
          <template #icon>
            <i-mdi:menu class="w-7 h-7 -m-0.5" />
            <Badge v-if="hostMenuBadge" class="absolute min-w-[8px] w-[8px] h-[8px] right-[8px] top-[10px]"></Badge>
          </template>
        </Button>
        <CuiInstanceSwitcher
          v-if="!hasSlot('left') && hasPermission(undefined, 'admin') && router.currentRoute.value.name === 'Home' && isMultiInstance"
          class="cui-topbar-default non-draggable-region"
        />
        <div id="cui-topbar-left" class="cui-topbar-slot min-w-0 non-draggable-region" />
      </div>

      <div class="shrink-0 flex items-center justify-center min-w-0 cursor-pointer" @click="scrollToTop">
        <div id="cui-topbar-center" class="cui-topbar-slot truncate non-draggable-region" />
        <span v-if="!hasSlot('center')" class="cui-topbar-default font-semibold text-xl truncate">
          {{ $t(`views.${String($route.name).toLowerCase()}.title`) }}
        </span>
      </div>

      <div class="flex-1 flex items-center justify-end min-w-0">
        <div id="cui-topbar-right" class="cui-topbar-slot non-draggable-region" />
        <div class="cui-topbar-default flex items-center">
          <Button
            v-if="assistantReady && $route.name !== 'Assistant'"
            v-tooltip.bottom="$t('views.assistant.open_assistant')"
            class="cui-button p-2 text-color non-draggable-region"
            severity="secondary"
            text
            @click="assistantDrawer.toggle()"
          >
            <template #icon>
              <i-tabler:sparkles class="w-6 h-6" />
            </template>
          </Button>
          <CuiNotificationMenu class="non-draggable-region" />
        </div>
      </div>
    </div>

    <div
      v-else-if="!minifiedTopbar"
      class="flex flex-row items-center flex-1 p-2"
      :style="{
        'margin-left': `calc(${offsetLeft}px + max(8px, var(--safe-area-inset-left)))`,
        transition: animate ? 'margin-left 200ms' : undefined,
      }"
    >
      <CuiNavbarToggle class="non-draggable-region" />
      <CuiInstanceSwitcher v-if="hasPermission(undefined, 'admin') && isMultiInstance" class="non-draggable-region" />
      <CuiThemeSwitch v-if="!isHaPanel()" class="ml-auto non-draggable-region" />
      <Button
        v-if="assistantReady && $route.name !== 'Assistant'"
        v-tooltip.bottom="$t('views.assistant.open_assistant')"
        class="cui-button p-2 text-color non-draggable-region"
        :class="{ 'ml-auto': isHaPanel() }"
        severity="secondary"
        text
        @click="assistantDrawer.toggle()"
      >
        <template #icon>
          <i-tabler:sparkles class="w-6 h-6" />
        </template>
      </Button>
      <CuiNotificationMenu class="non-draggable-region" :class="{ 'ml-auto': isHaPanel() && !assistantReady }" />
    </div>
  </header>
</template>

<script setup lang="ts">
import { AssistantQuery } from '@/api/routes/assistant.js';
import { isHaPanel } from '@/common/base.js';

import { TOPBAR_SIZE } from './types.js';

import type { CuiTopbarProps } from './types.js';

const assistantQuery = new AssistantQuery();

const props = defineProps<CuiTopbarProps>();

const router = useRouter();
const { hasSlot, scrollToTop } = useCuiTopbarSlots();
const { minifiedTopbar } = useRouteMeta();
const { topbarHeight, phoneChrome } = useSharedCuiStates();
const { mdBreakpoint } = useSharedCuiBreakpoint();
const assistantDrawer = useCuiAssistantDrawer();
const { isElectronApp } = useElectron();
const { statusCorner, statusBottom, barEdge } = useFoldable();
const { canToggle: canToggleHostMenu, badge: hostMenuBadge, toggle: toggleHostMenu } = useHostMenu();

const instanceStore = useInstanceStore();
const { isMultiInstance } = storeToRefs(instanceStore);

const { data: assistantStatus } = assistantQuery.getAssistantStatusQuery();

const { offsetLeft, animate } = toRefs(props);

const paddingLeft = computed(() => {
  if (statusCorner.value || (barEdge.value === 'trailing' && !mdBreakpoint.value)) return '1rem';
  if (barEdge.value === 'leading' && !statusBottom.value) return 'calc(var(--cui-rail-axis) - 1.75rem)';
  return 'var(--safe-area-inset-left)';
});

const paddingRight = computed(() => {
  if (statusCorner.value) return `${statusCorner.value.end + 4}px`;
  if (barEdge.value === 'leading') return '1rem';
  if (barEdge.value === 'trailing' && !statusBottom.value) return 'calc(var(--cui-rail-axis) - 1.75rem)';
  return undefined;
});

const assistantReady = computed(() => assistantStatus.value?.state === 'ready');

watchEffect((onCleanup) => {
  if (!statusCorner.value) return;
  const root = document.documentElement;
  root.style.setProperty('--safe-area-inset-top', `${statusCorner.value.top}px`);
  root.classList.add('cui-duo-corner');
  onCleanup(() => {
    root.style.removeProperty('--safe-area-inset-top');
    root.classList.remove('cui-duo-corner');
  });
});
</script>

<style scoped>
.cui-topbar {
  background: var(--topbar-background);
  border-bottom: 1px solid var(--border-color);
  transform: translateZ(0);
}
</style>
