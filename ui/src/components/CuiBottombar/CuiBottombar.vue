<template>
  <nav
    ref="bottombarRef"
    class="cui-bottombar bottombar-background fixed bottom-0 left-0 right-0 border-t-[1px] border-color bottombar-background"
    :style="{
      height: `calc(${bottombarHeight}px + var(--safe-area-inset-bottom))`,
      viewTransitionName: 'cui-bottombar',
    }"
  >
    <div
      class="px-2 h-full flex items-center justify-around"
      :style="{
        paddingBottom: 'calc(max(8px, var(--safe-area-inset-bottom)))',
      }"
    >
      <CuiNavItem
        v-for="route in barRoutes"
        :key="route.name"
        :icon="barIcon(route).default"
        :active-icon="barIcon(route).active"
        active-icon-color="var(--p-primary-color)"
        :to="route.path"
        label=""
        :expanded="false"
        icon-class="text-color"
        class="w-[50px] h-[50px] transition-all duration-300"
        bottom-bar
      />
    </div>
  </nav>
</template>

<script setup lang="ts">
import { routes } from '@/router/index.js';

const { bottombarHeight } = useSharedCuiStates();
const { bottomBar } = useNavLayout();

const menuRoutes = routes.filter((route) => route.name === 'Menu');

const bottombarRef = useTemplateRef('bottombarRef');

const barRoutes = computed<RouteRecordRaw[]>(() => [...bottomBar.value, ...menuRoutes]);

function barIcon(route: RouteRecordRaw) {
  return (route.meta?.navbar ?? route.meta!.bottombar!).icon;
}

defineExpose({
  bottombarRef,
});
</script>

<style scoped>
.cui-bottombar::before {
  content: '';
  position: absolute;
  top: -1px;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(to bottom, rgba(0, 0, 0, 0.05), transparent);
}
</style>

<style></style>
