<template>
  <div>
    <div class="flex flex-col w-full gap-6">
      <div v-if="!isHaPanel()">
        <span class="card-title">{{ $t('appearance.theme.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('appearance.theme.description') }}</span>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('appearance.theme.title') }}</label>
                <Select v-model="theme" :options="themeOptions" option-label="label" option-value="value" :disabled="autoMode" />
              </div>

              <div class="w-full flex flex-col gap-2">
                <CuiToggleRow :label="$t('appearance.theme.system')" :hint="$t('appearance.theme.system_hint')">
                  <ToggleSwitch v-model="autoMode" />
                </CuiToggleRow>
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="!isHaPanel()">
        <span class="card-title">{{ $t('appearance.language.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('appearance.language.description') }}</span>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('appearance.language.title') }}</label>
                <Select v-model="language" :options="languageOptions" option-label="label" option-value="value" />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="!compact">
        <span class="card-title">{{ $t('appearance.interface.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('appearance.interface.description') }}</span>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('appearance.interface.start_page') }}</label>
                <Select v-model="uiSettings.interface.landingPage" :options="landingOptions" option-label="label" option-value="value" />

                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('appearance.interface.start_page_hint') }}</Message>
              </div>

              <div v-if="hasPermission(undefined, 'admin')" class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('appearance.interface.settings_page') }}</label>
                <Select v-model="uiSettings.interface.selectedSettingsView" :options="settingsViewOptions" option-label="label" option-value="value" />

                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('appearance.interface.settings_page_hint') }}</Message>
              </div>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('appearance.interface.table_rows') }}</label>
                <Select v-model="uiSettings.interface.tableRows" :options="tableRowsOptions" />

                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('appearance.interface.table_rows_hint') }}</Message>
              </div>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('appearance.interface.home_page') }}</label>
                <Select v-model="startPageChoice" :options="homePageOptions" option-label="label" option-value="value" />

                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('appearance.interface.home_page_hint') }}</Message>
              </div>

              <div v-if="!smBreakpoint" class="w-full flex flex-col gap-2">
                <CuiToggleRow :label="$t('appearance.interface.sidebar_collapsed')" :hint="$t('appearance.interface.sidebar_collapsed_hint')">
                  <ToggleSwitch v-model="uiSettings.interface.navbarStayCollapsed" />
                </CuiToggleRow>
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="!compact && nativePip">
        <span class="card-title">{{ $t('appearance.picture_in_picture.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('appearance.picture_in_picture.description') }}</span>

              <div class="w-full flex flex-col gap-2">
                <CuiToggleRow :label="$t('appearance.picture_in_picture.live')" :hint="$t('appearance.picture_in_picture.live_hint')">
                  <ToggleSwitch v-model="uiSettings.pip.live" />
                </CuiToggleRow>

                <CuiToggleRow :label="$t('common.noun.recordings')" :hint="$t('appearance.picture_in_picture.recordings_hint')">
                  <ToggleSwitch v-model="uiSettings.pip.recordings" />
                </CuiToggleRow>

                <CuiToggleRow
                  v-if="pipOwnPlayer"
                  :label="$t('appearance.picture_in_picture.privacy_zones')"
                  :hint="$t('appearance.picture_in_picture.privacy_zones_hint')"
                >
                  <ToggleSwitch v-model="uiSettings.pip.privacyZones" />
                </CuiToggleRow>

                <CuiToggleRow v-if="appLock" :label="$t('appearance.picture_in_picture.app_lock')" :hint="$t('appearance.picture_in_picture.app_lock_hint')">
                  <ToggleSwitch v-model="uiSettings.pip.appLock" />
                </CuiToggleRow>
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="!compact && !smBreakpoint">
        <span class="card-title">{{ $t('appearance.navigation.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('appearance.navigation.description') }}</span>

              <div class="w-full flex flex-col gap-2">
                <CuiToggleRow :label="$t('appearance.navigation.settings_pages')" :hint="$t('appearance.navigation.settings_pages_hint')">
                  <ToggleSwitch :model-value="settingsInNav" @update:model-value="(value: boolean) => setSettingsInNav(value)" />
                </CuiToggleRow>

                <CuiToggleRow
                  v-for="group in collapsibleGroups"
                  :key="group"
                  :label="$t(`appearance.collapsible_group.${group}`)"
                  :hint="$t('appearance.navigation.collapsible_group_hint')"
                >
                  <ToggleSwitch :model-value="isCollapsible(group)" @update:model-value="(value: boolean) => setCollapsible(group, value)" />
                </CuiToggleRow>
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="!compact && smBreakpoint">
        <span class="card-title">{{ $t('appearance.navigation.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('appearance.navigation.bottom_bar_description') }}</span>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('appearance.navigation.bottom_bar_pages') }}</label>
                <div class="flex flex-col gap-2">
                  <Select
                    v-for="(route, slot) in bottomBar"
                    :key="slot"
                    :model-value="route.name"
                    :options="bottomBarChoices"
                    option-label="label"
                    option-value="value"
                    @update:model-value="(name: string) => setBottomBarSlot(slot, name)"
                  >
                    <template #value>
                      <div class="flex items-center gap-2">
                        <component :is="route.meta!.navbar!.icon.default" class="w-4 h-4 shrink-0 text-muted" />
                        <span>{{ $t(route.meta!.titleKey!) }}</span>
                      </div>
                    </template>
                    <template #option="{ option }">
                      <div class="flex items-center gap-2">
                        <component :is="option.icon" class="w-4 h-4 shrink-0 text-muted" />
                        <span>{{ option.label }}</span>
                      </div>
                    </template>
                  </Select>
                </div>

                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('appearance.navigation.bottom_bar_pages_hint') }}</Message>
              </div>
            </div>
          </template>
        </Card>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RoomsQuery } from '@/api/routes/rooms.js';
import { isHaPanel } from '@/common/base.js';
import { nativePip, pipOwnPlayer } from '@/common/pipService.js';
import { CAMERAS_PAGE, HOME_PAGE } from '@/components/CuiHomeDashboard/pages.js';
import { useHomeStartPage } from '@/components/CuiHomeDashboard/useHomeStartPage.js';
import { landingPageRoutes, routes } from '@/router/index.js';

withDefaults(defineProps<{ compact?: boolean }>(), { compact: false });

const { t } = useI18n();
const { settingsInNav, bottomBar, bottomBarOptions, isCollapsible, setCollapsible, setSettingsInNav, setBottomBarSlot } = useNavLayout();
const { smBreakpoint } = useSharedCuiBreakpoint();
const homeStartPage = useHomeStartPage();

const authStore = useAuthStore();

const localeStore = useLocaleStore();
const { language, languageOptions } = storeToRefs(localeStore);

const themeStore = useThemeStore();
const { colors, theme, autoMode } = storeToRefs(themeStore);

const uiStore = useUiStore();
const { uiSettings } = storeToRefs(uiStore);

const { data: roomCatalog } = new RoomsQuery().getRoomsQuery(() => !authStore.mustSetPassword);

const themeOptions = computed(() => colors.value.map((value) => ({ value, label: t(`appearance.theme.${value}`) })));
const settingsPages = routes.find((route) => route.name === 'Settings')!.children!;
const tableRowsOptions = [5, 10, 15, 25, 50, 100];
const appLock = isAppLockEnabled();

const collapsibleGroups = computed<NavLayoutGroup[]>(() => [...NAV_GROUPS, ...(settingsInNav.value ? (['settings'] as const) : [])]);

const bottomBarChoices = computed(() =>
  bottomBarOptions.value
    .map((route) => ({ value: route.name as string, label: t(route.meta!.titleKey!), icon: route.meta!.navbar!.icon.default }))
    .sort((a, b) => a.label.localeCompare(b.label)),
);

const landingOptions = computed(() =>
  landingPageRoutes().map((route) => ({
    label: t(route.meta!.titleKey!),
    value: route.path,
  })),
);

const homePageOptions = computed(() => [
  { label: t('common.noun.cameras'), value: CAMERAS_PAGE },
  { label: t('home.page.house'), value: HOME_PAGE },
  ...(roomCatalog.value?.rooms ?? [])
    .filter((room) => room.name !== 'Default')
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((room) => ({ label: room.name, value: room.id })),
]);

const startPageChoice = computed({
  get: () => (!roomCatalog.value || homePageOptions.value.some((option) => option.value === homeStartPage.value) ? homeStartPage.value : CAMERAS_PAGE),
  set: (id: string) => (homeStartPage.value = id),
});

const settingsViewOptions = computed(() =>
  settingsViews.map((view) => ({
    label: t(settingsPages.find((route) => route.meta!.name === view)!.meta!.titleKey!),
    value: view,
  })),
);
</script>

<style scoped></style>
