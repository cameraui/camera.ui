import { routes } from '@/router/index.js';

import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { NavGroup, NavLayoutSettings } from '@shared/types';
import type { Component } from 'vue';
import type { RouteRecordRaw } from 'vue-router';

export type NavLayoutGroup = NavGroup | 'settings';

export const NAV_GROUPS: NavGroup[] = ['main', 'manage', 'system'];
export const ALL_NAV_GROUPS: NavLayoutGroup[] = ['main', 'manage', 'system', 'settings'];
export const NAV_GROUP_TITLES: Record<NavLayoutGroup | 'personal', InterfaceKey> = {
  main: 'navigation.group.main',
  manage: 'navigation.group.manage',
  system: 'common.noun.system',
  settings: 'common.section.settings',
  personal: 'navigation.group.personal',
};

const DEFAULT_COLLAPSIBLE: Record<NavLayoutGroup, boolean> = { main: false, manage: false, system: true, settings: true };
const BOTTOM_BAR_SLOTS = 4;
const DEFAULT_BOTTOM_BAR = routes.filter((route) => route.meta?.bottombar && route.meta.navbar).map((route) => route.name as string);

export interface NavLayoutEntry {
  route: RouteRecordRaw;
  name: string;
  labelKey: InterfaceKey;
  to: string;
  icon: Component;
  activeIcon: Component;
  defaultGroup: NavLayoutGroup;
  kind: 'page' | 'settings';
}

function defaultGroup(route: RouteRecordRaw): NavGroup {
  if (route.meta?.navbar?.position === 'top') return 'main';
  return route.meta?.navbar?.group ?? 'main';
}

export function useNavLayout() {
  const authStore = useAuthStore();
  const { user } = storeToRefs(authStore);

  const layout = computed<NavLayoutSettings>(() => user.value?.navLayout ?? {});

  const entries = computed<NavLayoutEntry[]>(() => {
    const out: NavLayoutEntry[] = [];

    for (const route of routes) {
      if (!route.meta?.navbar || (route.meta.navbar.position !== 'top' && !route.meta.navbar.group) || !canOpen(route)) continue;
      out.push({
        route,
        name: route.name as string,
        labelKey: route.meta.titleKey!,
        to: route.path,
        icon: route.meta.navbar.icon.default as unknown as Component,
        activeIcon: route.meta.navbar.icon.active as unknown as Component,
        defaultGroup: defaultGroup(route),
        kind: 'page',
      });
    }

    const settings = routes.find((route) => route.name === 'Settings');
    for (const route of settings?.children ?? []) {
      if (!route.meta?.settingsBar || !canOpen(route)) continue;
      out.push({
        route,
        name: route.name as string,
        labelKey: route.meta.titleKey!,
        to: `/settings/${route.path}`,
        icon: route.meta.settingsBar.icon.default as unknown as Component,
        activeIcon: route.meta.settingsBar.icon.active as unknown as Component,
        defaultGroup: 'settings',
        kind: 'settings',
      });
    }

    return out;
  });

  const groups = computed<Record<NavLayoutGroup, NavLayoutEntry[]>>(() => {
    const byName = new Map(entries.value.map((entry) => [entry.name, entry]));
    const out: Record<NavLayoutGroup, NavLayoutEntry[]> = { main: [], manage: [], system: [], settings: [] };
    const placed = new Set<string>();

    for (const group of ALL_NAV_GROUPS) {
      for (const name of layout.value.order?.[group] ?? []) {
        const entry = byName.get(name);
        if (!entry || placed.has(name)) continue;
        out[group].push(entry);
        placed.add(name);
      }
    }
    for (const [index, entry] of entries.value.entries()) {
      if (placed.has(entry.name)) continue;
      // a page that came later goes next to its neighbour, not to the end of a saved order
      const before = entries.value.slice(0, index).findLast(({ defaultGroup }) => defaultGroup === entry.defaultGroup);
      const group = out[entry.defaultGroup];
      group.splice((before ? group.indexOf(before) : -1) + 1 || group.length, 0, entry);
    }
    return out;
  });

  const hidden = computed<Set<string>>(() => new Set(layout.value.hidden ?? []));

  const settingsInNav = computed(() => layout.value.settingsInNav ?? false);

  const bottomBarOptions = computed<RouteRecordRaw[]>(() => routes.filter((route) => route.meta?.navbar && canOpen(route)));

  const bottomBar = computed<RouteRecordRaw[]>(() => {
    const byName = new Map(bottomBarOptions.value.map((route) => [route.name as string, route]));
    const names = new Set<string>();
    for (const name of [...(layout.value.bottomBar ?? []), ...DEFAULT_BOTTOM_BAR]) {
      if (names.size < BOTTOM_BAR_SLOTS && byName.has(name)) names.add(name);
    }
    return [...names].flatMap((name) => byName.get(name) ?? []);
  });

  function patchLayout(patch: Partial<NavLayoutSettings>): void {
    if (!user.value) return;
    const next: NavLayoutSettings = { ...layout.value, ...patch };
    for (const key of Object.keys(next) as (keyof NavLayoutSettings)[]) {
      if (next[key] === undefined) delete next[key];
    }
    if (next.order && Object.keys(next.order).length === 0) delete next.order;
    if (next.collapsible && Object.keys(next.collapsible).length === 0) delete next.collapsible;
    if (next.hidden && next.hidden.length === 0) delete next.hidden;
    if (!next.settingsInNav) delete next.settingsInNav;

    const value = Object.keys(next).length ? next : null;
    user.value = { ...user.value, navLayout: value };
    authStore.updateUser({ preferences: { navLayout: value } });
  }

  function isCollapsible(group: NavLayoutGroup): boolean {
    return layout.value.collapsible?.[group] ?? DEFAULT_COLLAPSIBLE[group];
  }

  function setCollapsible(group: NavLayoutGroup, value: boolean): void {
    const collapsible = { ...layout.value.collapsible };
    if (value === DEFAULT_COLLAPSIBLE[group]) {
      delete collapsible[group];
    } else {
      collapsible[group] = value;
    }
    patchLayout({ collapsible });
  }

  function setSettingsInNav(value: boolean): void {
    patchLayout({ settingsInNav: value });
  }

  function isHidden(name: string): boolean {
    return hidden.value.has(name);
  }

  function toggleHidden(name: string): void {
    const next = new Set(hidden.value);
    if (next.has(name)) {
      next.delete(name);
    } else {
      next.add(name);
    }
    patchLayout({ hidden: [...next] });
  }

  function persistOrder(lists: Record<NavLayoutGroup, string[]>): void {
    const order = { main: [...lists.main], manage: [...lists.manage], system: [...lists.system], settings: [...lists.settings] };
    const current = layout.value.order;
    const unchanged =
      current &&
      ALL_NAV_GROUPS.every((group) => {
        const previous = current[group] ?? [];
        return previous.length === order[group].length && previous.every((name, index) => name === order[group][index]);
      });
    if (unchanged) return;
    patchLayout({ order });
  }

  function setBottomBarSlot(slot: number, name: string): void {
    const names = bottomBar.value.map((route) => route.name as string);
    const from = names.indexOf(name);
    if (from >= 0) names[from] = names[slot];
    names[slot] = name;
    const isDefault = names.length === DEFAULT_BOTTOM_BAR.length && names.every((entry, index) => entry === DEFAULT_BOTTOM_BAR[index]);
    patchLayout({ bottomBar: isDefault ? undefined : names });
  }

  function resetOrder(): void {
    patchLayout({ order: undefined, hidden: undefined });
  }

  return {
    entries,
    groups,
    settingsInNav,
    bottomBarOptions,
    bottomBar,
    isCollapsible,
    isHidden,
    toggleHidden,
    setCollapsible,
    setSettingsInNav,
    persistOrder,
    setBottomBarSlot,
    resetOrder,
  };
}
