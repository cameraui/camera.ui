<template>
  <nav
    ref="bottombarRef"
    class="cui-bottombar bottombar-background fixed bottom-0 left-0 right-0 border-t-[1px] border-color"
    :class="{ 'cui-bottombar--rail': verticalBars }"
    :aria-expanded="crowded ? !folded : undefined"
    :style="{
      height: verticalBars ? undefined : `calc(${BOTTOMBAR_SIZE.HEIGHT}px + var(--safe-area-inset-bottom))`,
      viewTransitionName: 'cui-bottombar',
    }"
  >
    <div
      class="cui-bottombar-items px-2 h-full flex items-center justify-around"
      :style="{
        paddingBottom: verticalBars ? undefined : 'calc(max(8px, var(--safe-area-inset-bottom)))',
      }"
      @click.capture="unfold"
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
        :class="{ 'cui-bottombar-item--folded': folded && route !== currentRoute }"
        :inert="folded && route !== currentRoute"
        bottom-bar
      />
    </div>
  </nav>
</template>

<script setup lang="ts">
import { routes } from '@/router/index.js';

import { RAIL_GAP } from '@/composables/useFoldable.js';

import { BOTTOMBAR_SIZE } from './types.js';

const NAV_ITEM = 50;
const UNFOLDED_MS = 4000;

const { verticalBars, topbarOffset } = useSharedCuiStates();
const { statusBottom, toolbarBottom, tabsUnfolded } = useFoldable();
const { bottomBar } = useNavLayout();
const router = useRouter();

const menuRoutes = routes.filter((route) => route.name === 'Menu');

const bottombarRef = useTemplateRef('bottombarRef');

const barRoutes = computed<RouteRecordRaw[]>(() => [...bottomBar.value, ...menuRoutes]);

const barBottom = useRailBottom(bottombarRef);

const railFull = computed(() => {
  const count = barRoutes.value.length;
  const height = count * NAV_ITEM + (count - 1) * 2 + 6;
  const top = Math.max(toolbarBottom.value, statusBottom.value, topbarOffset.value) + RAIL_GAP;
  return barBottom.value - top >= height;
});

const expanded = ref(false);
const crowded = computed(() => verticalBars.value && !railFull.value);
const folded = computed(() => crowded.value && !expanded.value);
const currentRoute = computed(() => barRoutes.value.find((route) => router.currentRoute.value.matched.some((record) => record.name === route.name)) ?? menuRoutes[0]);

const { start: foldLater } = useTimeoutFn(() => (expanded.value = false), UNFOLDED_MS, { immediate: false });

function unfold(event: MouseEvent) {
  if (!folded.value) return;
  event.preventDefault();
  event.stopPropagation();
  expanded.value = true;
  foldLater();
}

onClickOutside(bottombarRef, () => (expanded.value = false));

watch(
  () => router.currentRoute.value.path,
  () => (expanded.value = false),
);

watchEffect((onCleanup) => {
  tabsUnfolded.value = crowded.value && expanded.value;
  onCleanup(() => (tabsUnfolded.value = false));
});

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

.cui-bottombar--rail {
  top: auto;
  left: auto;
  right: calc(var(--cui-rail-axis) - 1.75rem);
  bottom: var(--cui-rail-bottom);
  width: 3.5rem;
  border-width: 1px;
  border-radius: 9999px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.08);
}

html.vertical-bars-leading .cui-bottombar--rail {
  right: auto;
  left: calc(var(--cui-rail-axis) - 1.75rem);
}

.cui-bottombar--rail::before {
  display: none;
}

.cui-bottombar--rail .cui-bottombar-items {
  flex-direction: column;
  gap: 0.125rem;
  padding: 0.125rem;
}

.cui-bottombar--rail .cui-bottombar-item--folded {
  height: 0;
  margin-top: -0.125rem;
  overflow: hidden;
  opacity: 0;
}

.cui-bottombar--rail :deep(.navitem-button) {
  border-radius: 9999px;
}

.cui-bottombar--rail :deep(.navitem-active) {
  border-top-color: transparent;
}
</style>

<style></style>
