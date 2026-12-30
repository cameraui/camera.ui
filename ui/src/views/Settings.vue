<template>
  <div>
    <CuiTopbarSlot position="center">
      <span class="font-semibold text-xl truncate">{{ $route.meta.titleKey && $t($route.meta.titleKey) }}</span>
    </CuiTopbarSlot>

    <CuiTopbarSlot position="left">
      <CuiTopbarBack :fallback="isListRoute ? '/menu' : '/settings'" />
    </CuiTopbarSlot>

    <CuiSubNavbar v-if="!phoneChrome" ref="subnavbarRef" class="z-4 min-w-0" />

    <main
      class="relative w-full h-full"
      :style="{
        paddingLeft: mdBreakpoint ? '0px' : `${subnavbarEl.width.value}px`,
      }"
    >
      <div class="w-full h-full relative">
        <div v-if="!phoneChrome" class="w-full flex flex-row h-[calc(40px+1rem)] py-2 items-center fixed z-2">
          <div class="ml-2" />

          <Button v-if="!xlBreakpoint" id="submenu-icon" severity="secondary" class="mr-2 cui-icon-lg relative z-2" text rounded @click="toggleNavbar">
            <template #icon>
              <i-solar:round-alt-arrow-left-bold v-if="subnavbarState === 'opened'" width="100%" height="100%" />
              <i-solar:round-alt-arrow-right-bold v-else width="100%" height="100%" />
            </template>
          </Button>

          <h1 class="relative z-2 page-title !m-0">
            {{ $route.meta.titleKey && $t($route.meta.titleKey) }}
          </h1>

          <div class="gradient-blur rotate-180 !h-[70px]">
            <div></div>
            <div></div>
            <div></div>
            <div></div>
            <div></div>
            <div></div>
          </div>
        </div>

        <div
          ref="containerRef"
          class="cui-tab-slide px-2 h-full w-full"
          :class="{
            'pt-4': phoneChrome,
            'pt-[calc(40px+2rem)]': !phoneChrome,
          }"
        >
          <CuiRouterLoading v-if="loadingSubview" class="w-full h-full relative overflow-x-hidden" />
          <RouterView v-else v-slot="{ Component }">
            <CuiEditGate :editable="editable" class="h-full">
              <component :is="Component" class="h-full" />
            </CuiEditGate>
          </RouterView>
        </div>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { slideTab } from '@/common/tabSlide.js';
import { resolveSettingsPage } from '@/router/index.js';

import type CuiSubNavbar from '@/components/CuiSubNavbar/CuiSubNavbar.vue';
import type { SubNavbarState } from '@/components/CuiSubNavbar/types.js';

const router = useRouter();
const routeMeta = useRouteMeta();
const { bus } = useCuiBus();
const { mdBreakpoint, xlBreakpoint } = useSharedCuiBreakpoint();
const { phoneChrome } = useSharedCuiStates();
const sections = useSettingsSections();

const loadingStore = useRouterStore();
const { routerLoading, routeTo } = storeToRefs(loadingStore);

const subnavbarRef = useTemplateRef<InstanceType<typeof CuiSubNavbar>>('subnavbarRef');
const containerRef = useTemplateRef('containerRef');

const isListRoute = computed(() => router.currentRoute.value.path === '/settings');
const editable = computed(() => {
  const right = router.currentRoute.value.meta.auth?.edit;
  return !right || can(right);
});
const loadingSubview = computed(() => routerLoading.value && routeMeta.showRouterLoadingSub.value && Boolean(routeTo.value?.startsWith('/settings/')));

useTabSwipe(containerRef, (swipeDirection) => {
  if (isListRoute.value) return;

  const paths = sections.value.flatMap((section) => section.routes).map((route) => route.path);
  const current = router.currentRoute.value.path.split('/settings/')[1];
  const index = paths.indexOf(current);
  const next = paths[swipeDirection === 'right' ? index - 1 : index + 1];

  if (next) {
    slideTab(paths, current, next, () => router.replace({ path: next }));
  }
});

const subnavbarEl = useElementSize(subnavbarRef);

const subnavbarState = computed<SubNavbarState>(() => subnavbarRef.value?.subnavbarState ?? 'closed');

function toggleNavbar() {
  const state = subnavbarState.value === 'opened' ? 'closed' : 'opened';
  bus.emit({ subbarState: state });
}

watch(phoneChrome, (isMobile) => {
  if (!isMobile && isListRoute.value) {
    router.replace(resolveSettingsPage());
  }
});
</script>

<style scoped></style>
