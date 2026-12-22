<template>
  <div>
    <div class="flex flex-col w-full gap-6">
      <div v-if="!isHaPanel()">
        <span class="card-title">{{ $t('views.settings.theme') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.theme_info') }}</span>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('components.form.label.theme') }}</label>
                <Select v-model="theme" :options="colors" :disabled="autoMode" />
              </div>

              <div class="w-full flex flex-col gap-2">
                <CuiToggleRow :label="$t('components.form.label.system_preference')" :hint="$t('components.form.hint.system_preference')">
                  <ToggleSwitch v-model="autoMode" />
                </CuiToggleRow>
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="!isHaPanel()">
        <span class="card-title">{{ $t('views.settings.locale') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.locale_info') }}</span>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('components.form.label.language') }}</label>
                <Select v-model="language" :options="languageOptions" option-label="label" option-value="value" />
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="!compact">
        <span class="card-title">{{ $t('views.settings.interface') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.interface_info') }}</span>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('components.form.label.default_landing_page') }}</label>
                <Select v-model="uiSettings.interface.landingPage" :options="landingOptions" option-label="label" option-value="value" />

                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('components.form.hint.default_landing_page') }}</Message>
              </div>

              <div v-if="hasPermission(undefined, 'admin')" class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('components.form.label.default_settings_page') }}</label>
                <Select v-model="uiSettings.interface.selectedSettingsView" :options="settingsViewOptions" option-label="label" option-value="value" />

                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('components.form.hint.default_settings_page') }}</Message>
              </div>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('components.form.label.table_rows') }}</label>
                <Select v-model="uiSettings.interface.tableRows" :options="tableRowsOptions" />

                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('components.form.hint.table_rows') }}</Message>
              </div>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('components.form.label.home_start_page') }}</label>
                <Select v-model="startPageChoice" :options="homePageOptions" option-label="label" option-value="value" />

                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('components.form.hint.home_start_page') }}</Message>
              </div>

              <div v-if="!smBreakpoint" class="w-full flex flex-col gap-2">
                <CuiToggleRow :label="$t('components.form.label.navbar_stay_collapsed')" :hint="$t('components.form.hint.navbar_stay_collapsed')">
                  <ToggleSwitch v-model="uiSettings.interface.navbarStayCollapsed" />
                </CuiToggleRow>
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="!compact && !smBreakpoint">
        <span class="card-title">{{ $t('views.settings.navigation') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.navigation_info') }}</span>

              <div class="w-full flex flex-col gap-2">
                <CuiToggleRow :label="$t('components.form.label.nav_settings_in_nav')" :hint="$t('components.form.hint.nav_settings_in_nav')">
                  <ToggleSwitch :model-value="settingsInNav" @update:model-value="(value: boolean) => setSettingsInNav(value)" />
                </CuiToggleRow>

                <CuiToggleRow
                  v-for="group in collapsibleGroups"
                  :key="group"
                  :label="$t('components.form.label.nav_group_collapsible', { group: $t(`navigation.group_${group}`) })"
                  :hint="$t('components.form.hint.nav_group_collapsible', { group: $t(`navigation.group_${group}`) })"
                >
                  <ToggleSwitch :model-value="isCollapsible(group)" @update:model-value="(value: boolean) => setCollapsible(group, value)" />
                </CuiToggleRow>
              </div>
            </div>
          </template>
        </Card>
      </div>

      <div v-if="!compact && smBreakpoint">
        <span class="card-title">{{ $t('views.settings.navigation') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col gap-6">
              <span class="text-sm">{{ $t('views.settings.bottom_bar_info') }}</span>

              <div class="flex flex-col field-gap">
                <label class="cui-label">{{ $t('components.form.label.bottom_bar_pages') }}</label>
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
                        <span>{{ $t(`navigation.${(route.name as string).toLowerCase()}`) }}</span>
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

                <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('components.form.hint.bottom_bar_pages') }}</Message>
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
import { CAMERAS_PAGE, HOME_PAGE } from '@/components/CuiHomeDashboard/pages.js';
import { useHomeStartPage } from '@/components/CuiHomeDashboard/useHomeStartPage.js';
import { landingPageRoutes } from '@/router/index.js';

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

const tableRowsOptions = [5, 10, 15, 25, 50, 100];

const collapsibleGroups = computed<NavLayoutGroup[]>(() => [...NAV_GROUPS, ...(settingsInNav.value ? (['settings'] as const) : [])]);

const bottomBarChoices = computed(() =>
  bottomBarOptions.value
    .map((route) => ({ value: route.name as string, label: t(`navigation.${(route.name as string).toLowerCase()}`), icon: route.meta!.navbar!.icon.default }))
    .sort((a, b) => a.label.localeCompare(b.label)),
);

const landingOptions = computed(() =>
  landingPageRoutes().map((route) => ({
    label: t(`navigation.${route.meta!.name as string}`),
    value: route.path,
  })),
);

const homePageOptions = computed(() => [
  { label: t('views.home_dashboard.cameras'), value: CAMERAS_PAGE },
  { label: t('views.home_dashboard.home'), value: HOME_PAGE },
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
    label: t(`navigation.${view}`),
    value: view,
  })),
);
</script>

<style scoped></style>
