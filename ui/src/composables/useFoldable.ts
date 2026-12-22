import { TOPBAR_SIZE } from '@/components/CuiTopbar/types.js';
import { settleSafeArea } from '@/plugins/capacitor/safeArea.js';
import { registerScreenCorners } from '@/plugins/capacitor/screenCorners.js';

import type { BarPlacement, ReservedRegion } from '@erkamyaman/capacitor-foldable';

export interface HalfFold {
  posture: 'tabletop' | 'book';
  crease: number;
  margin: number;
}

export const RAIL_GAP = 8;
const RAIL_WIDTH = 84;

const duo = ref(false);
const barEdge = ref<BarPlacement['verticalBarEdge']>(null);
const statusCorner = ref<{ top: number; end: number } | null>(null);
const statusBottom = ref(0);
const halfFold = ref<HalfFold | null>(null);
const railWidth = ref(0);
const toolbarBottom = ref(0);
const tabsUnfolded = ref(false);
const layoutChanges = ref(0);
let registered = false;

export function useFoldable() {
  return {
    duo: readonly(duo),
    barEdge: readonly(barEdge),
    statusCorner: readonly(statusCorner),
    statusBottom: readonly(statusBottom),
    halfFold: readonly(halfFold),
    railWidth: readonly(railWidth),
    toolbarBottom,
    tabsUnfolded,
  };
}

const SETTLE_MS = 800;

export function useRailBottom(el: MaybeRefOrGetter<HTMLElement | null | undefined>) {
  const { topbarOffset } = useSharedCuiStates();
  const { width, height } = useSharedWindowSize();
  const { bottom, update } = useElementBounding(el);

  let settled = 0;
  const { pause, resume } = useRafFn(
    () => {
      update();
      if (performance.now() > settled) pause();
    },
    { immediate: false },
  );

  watch([layoutChanges, width, height, topbarOffset], () => {
    if (!duo.value) return;
    settled = performance.now() + SETTLE_MS;
    resume();
  });

  return bottom;
}

export async function registerFoldable(): Promise<void> {
  if (!__CAPACITOR__ || registered) return;
  registered = true;

  const [{ Capacitor }, { Foldable, installFoldablePolyfill }] = await Promise.all([import('@capacitor/core'), import('@erkamyaman/capacitor-foldable')]);
  if (Capacitor.getPlatform() !== 'ios') return;

  try {
    const fold = await Foldable.getFoldState();
    if (!fold.activeDisplay) return;

    duo.value = true;
    document.documentElement.classList.add('cui-duo');
    await installFoldablePolyfill();
    await Foldable.addListener('layoutChange', ({ placement, regions }) => {
      applyLayout(placement, regions);
      registerScreenCorners();
    });
    const [placement, { regions }] = await Promise.all([Foldable.getBarPlacement(), Foldable.getReservedRegions()]);
    applyLayout(placement, regions);
    if (await settleSafeArea()) layoutChanges.value++;
  } catch {
    // native builds without the plugin
  }
}

function applyLayout(reported: BarPlacement, regions: ReservedRegion[]): void {
  const ownColumn = reported.verticalBarEdge !== null && reported.inset === 0;
  const placement = ownColumn ? { ...reported, inset: RAIL_WIDTH } : reported;
  barEdge.value = placement.verticalBarEdge;
  statusCorner.value = placement.verticalBarEdge ? null : topStatusCorner(regions);
  halfFold.value = activeCrease(regions);
  const status = placement.verticalBarEdge ? statusStripBottom(placement, regions) : 0;
  statusBottom.value = status;
  railWidth.value = placement.inset;
  const root = document.documentElement;
  root.style.setProperty('--cui-rail-width', `${placement.inset}px`);
  root.style.setProperty('--cui-rail-axis', `${railAxis(placement, regions)}px`);
  root.style.setProperty('--cui-rail-top', `${status + RAIL_GAP}px`);
  root.style.setProperty('--cui-status-bottom', `${status}px`);
  root.style.setProperty('--cui-status-corner', `${statusCorner.value?.end ?? 0}px`);
  root.classList.toggle('cui-duo-status', status > 0);
  root.style.removeProperty('--safe-area-inset-left');
  root.style.removeProperty('--safe-area-inset-right');
  if (ownColumn) root.style.setProperty(`--safe-area-inset-${placement.verticalBarEdge === 'leading' ? 'left' : 'right'}`, `${RAIL_WIDTH}px`);
  layoutChanges.value++;
}

function railAxis(placement: BarPlacement, regions: ReservedRegion[]): number {
  const islands = barRegions(placement, regions).filter((region) => region.width < placement.inset);
  if (!islands.length) return placement.inset / 2;
  const island = islands.reduce((a, b) => (b.width < a.width ? b : a));
  const center = island.x + island.width / 2;
  return placement.verticalBarEdge === 'leading' ? center : window.innerWidth - center;
}

function topStatusCorner(regions: ReservedRegion[]): { top: number; end: number } | null {
  const width = window.innerWidth;
  const corner = regions.find(
    (region) => region.kind === 'occlusion' && region.isActive && region.y <= 1 && region.width < width / 2 && region.x + region.width >= width - 1,
  );
  if (!corner) return null;
  return { top: Math.max(4, corner.y + corner.height - TOPBAR_SIZE.HEIGHT), end: width - corner.x };
}

function activeCrease(regions: ReservedRegion[]): HalfFold | null {
  const fold = regions.find((region) => region.kind === 'division' && region.isActive);
  if (!fold) return null;
  const tabletop = fold.width > fold.height;
  const [start, size, room] = tabletop ? [fold.y, fold.height, window.innerHeight] : [fold.x, fold.width, window.innerWidth];
  const crease = start + size / 2;
  if (crease < room / 4 || crease > (room * 3) / 4) return null;
  return { posture: tabletop ? 'tabletop' : 'book', crease, margin: size / 2 };
}

function barRegions(placement: BarPlacement, regions: ReservedRegion[]): ReservedRegion[] {
  const middle = window.innerWidth / 2;
  return regions.filter(
    (region) => region.kind === 'occlusion' && region.isActive && (placement.verticalBarEdge === 'leading' ? region.x < middle : region.x + region.width > middle),
  );
}

function statusStripBottom(placement: BarPlacement, regions: ReservedRegion[]): number {
  const strips = barRegions(placement, regions).filter((region) => region.y < window.innerHeight / 2);
  return Math.max(0, ...strips.map((region) => region.y + region.height));
}
