import { BOTTOMBAR_SIZE } from '@/components/CuiBottombar/types.js';
import { TOPBAR_SIZE } from '@/components/CuiTopbar/types.js';

import type { NavbarState } from '@/components/CuiNavbar/types.js';
import type { SubNavbarState } from '@/components/CuiSubNavbar/types.js';

export function useCuiStates() {
  const uiStore = useUiStore();
  const route = useRoute();
  const routeMeta = useRouteMeta();
  const { state } = useCuiBus();
  const { mdBreakpoint, smBreakpoint, xlBreakpoint, shortBreakpoint } = useSharedCuiBreakpoint();
  const kiosk = useKioskMode();
  const { duo, barEdge, halfFold } = useFoldable();

  const { uiSettings } = storeToRefs(uiStore);

  const phoneChrome = computed(() => smBreakpoint.value || duo.value);

  const verticalBars = computed(() => duo.value && barEdge.value !== null);

  const railShort = computed(() => verticalBars.value && shortBreakpoint.value);

  const navbarState = computed<NavbarState | 'minified' | undefined>(() => {
    if (!showNavbar.value) return undefined;

    if (uiSettings.value.interface.navbarStayCollapsed && state.navbarState !== 'opened') {
      return mdBreakpoint.value ? 'closed' : 'minified';
    }

    if (xlBreakpoint.value) return 'opened';

    if (state.navbarState === 'opened') return 'opened';

    return mdBreakpoint.value ? 'closed' : 'minified';
  });

  const subbarState = computed<SubNavbarState | undefined>(() => {
    return route.path.includes('/settings') ? (xlBreakpoint.value ? 'opened' : state.subbarState ? state.subbarState : 'closed') : undefined;
  });

  const showBottombar = computed(() => {
    return routeMeta.showBottombar.value && uiSettings.value.interface.showBottomBarOnMobile && phoneChrome.value && !kiosk.active.value;
  });

  const showNavbar = computed(() => routeMeta.showNavbar.value && !kiosk.active.value && !cameraFold.value && !(duo.value && showBottombar.value));

  const showTopbar = computed(() => routeMeta.showTopbar.value && !kiosk.active.value);

  const edgeToEdge = computed(() => duo.value && (kiosk.active.value || (!showTopbar.value && !showBottombar.value)));

  const cameraFold = computed(() => (route.name === 'Camera' ? halfFold.value : null));

  const topbarHeight = computed(() => (showTopbar.value ? (routeMeta.minifiedTopbar.value ? 0 : TOPBAR_SIZE.HEIGHT) : 0));

  const topbarOffset = computed(() => (showTopbar.value ? topbarHeight.value + TOPBAR_SIZE.ELECTRON_OFFSET : 0));

  const bottombarHeight = computed(() => (showBottombar.value && !verticalBars.value ? BOTTOMBAR_SIZE.HEIGHT : 0));

  return {
    navbarState,
    subbarState,
    phoneChrome,
    verticalBars,
    railShort,
    edgeToEdge,
    cameraFold,
    showBottombar,
    showNavbar,
    showTopbar,
    topbarHeight,
    topbarOffset,
    bottombarHeight,
  };
}
