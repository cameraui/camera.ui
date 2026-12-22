<template>
  <div class="flex flex-col w-full gap-6">
    <div>
      <span class="card-title">{{ $t('views.firststeps.plugins_cameras') }}</span>
      <Card class="cui-card">
        <template #content>
          <div class="flex flex-col gap-6">
            <span class="text-sm">{{ $t('views.firststeps.plugins_cameras_hint') }}</span>

            <CuiChipGroup v-model="selectedBrands" multiple>
              <CuiChip v-for="brand in brands" :key="brand.pluginName" :value="brand.pluginName" size="large" filter class="px-3">
                {{ brand.displayName }}
              </CuiChip>
            </CuiChipGroup>

            <p class="text-sm text-muted">
              {{ $t('views.firststeps.plugins_missing') }}
              <button type="button" class="text-primary hover:underline cursor-pointer" @click="$router.absUrl(guideUrl, true)">
                {{ $t('views.firststeps.plugins_missing_link') }}
              </button>
            </p>
          </div>
        </template>
      </Card>
    </div>

    <div>
      <span class="card-title">{{ $t('views.firststeps.plugins_detect') }}</span>
      <Card class="cui-card">
        <template #content>
          <div class="w-full flex flex-col gap-2">
            <CuiToggleRow :label="$t('views.firststeps.plugins_motion')" :hint="$t('views.firststeps.plugins_motion_hint')">
              <ToggleSwitch :model-value="hasPlugin(chosen, MOTION_PLUGIN.pluginName)" @update:model-value="toggle(MOTION_PLUGIN)" />
            </CuiToggleRow>
            <CuiToggleRow :label="$t('views.firststeps.plugins_objects')" :hint="$t('views.firststeps.plugins_objects_hint', { plugin: setup.objectPlugin.displayName })">
              <ToggleSwitch :model-value="hasPlugin(chosen, setup.objectPlugin.pluginName)" @update:model-value="toggle(setup.objectPlugin)" />
            </CuiToggleRow>
            <CuiToggleRow :label="$t('views.firststeps.plugins_audio')" :hint="$t('views.firststeps.plugins_audio_hint')">
              <ToggleSwitch :model-value="hasPlugin(chosen, AUDIO_PLUGIN.pluginName)" @update:model-value="toggle(AUDIO_PLUGIN)" />
            </CuiToggleRow>
          </div>
        </template>
      </Card>
    </div>

    <div>
      <span class="card-title">{{ $t('views.firststeps.plugins_connect') }}</span>
      <Card class="cui-card">
        <template #content>
          <div class="w-full flex flex-col gap-2">
            <CuiToggleRow label="Apple HomeKit" :hint="$t('views.firststeps.plugins_homekit_hint')">
              <ToggleSwitch :model-value="hasPlugin(chosen, HOMEKIT_PLUGIN.pluginName)" @update:model-value="toggle(HOMEKIT_PLUGIN)" />
            </CuiToggleRow>
            <CuiToggleRow label="Home Assistant" :hint="$t('views.firststeps.plugins_homeassistant_hint')">
              <ToggleSwitch :model-value="hasPlugin(chosen, HOME_ASSISTANT_PLUGIN.pluginName)" @update:model-value="toggle(HOME_ASSISTANT_PLUGIN)" />
            </CuiToggleRow>
          </div>
        </template>
      </Card>
    </div>

    <div>
      <span class="card-title">{{ $t('views.firststeps.plugins_more') }}</span>
      <Card class="cui-card">
        <template #content>
          <div class="flex flex-col items-start gap-6">
            <span class="text-sm">{{ $t('views.firststeps.plugins_more_hint') }}</span>

            <div v-if="extras.length" class="flex flex-wrap gap-2">
              <CuiChip v-for="plugin in extras" :key="plugin.pluginName" :value="plugin.pluginName" size="large" removable class="px-3" @remove="toggle(plugin)">
                {{ plugin.displayName }}
              </CuiChip>
            </div>

            <Button severity="secondary" class="cui-button-medium" :label="$t('views.firststeps.plugins_more_button')" @click="openStore" />
          </div>
        </template>
      </Card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { asyncComponent } from '@/common/asyncComponent.js';
import { AUDIO_PLUGIN, HOME_ASSISTANT_PLUGIN, HOMEKIT_PLUGIN, hasPlugin, MOTION_PLUGIN, ONVIF_PLUGIN, togglePlugin } from '@/common/setupPlugins.js';

import type { CameraUiPlugin, PluginsSetup, SetupPlugin } from '@shared/types';
import type { PluginSearchProps } from '@/components/CuiDialog/templates/PluginSearch/types.js';

const PluginSearchDialog = asyncComponent(() => import('@/components/CuiDialog/templates/PluginSearch/PluginSearch.vue'));

const props = defineProps<{ setup: PluginsSetup }>();

const chosen = defineModel<SetupPlugin[]>({ required: true });

const dialog = useCuiDialog();
const { t, locale } = useI18n();

const guideUrl = computed(() => `https://cameraui.com/${locale.value.startsWith('de') ? 'de/' : ''}guides/supported-cameras`);

const brands = computed<SetupPlugin[]>(() => [
  ...props.setup.cameraPlugins.filter((plugin) => plugin.pluginName !== ONVIF_PLUGIN.pluginName),
  { ...ONVIF_PLUGIN, displayName: t('views.firststeps.plugins_other') },
]);

const chosenNames = computed(() => chosen.value.map((plugin) => plugin.pluginName));

const selectedBrands = computed({
  get: () => chosenNames.value.filter((name) => hasPlugin(brands.value, name)),
  set: (names: string[]) => {
    chosen.value = [...chosen.value.filter((plugin) => !hasPlugin(brands.value, plugin.pluginName)), ...brands.value.filter((brand) => names.includes(brand.pluginName))];
  },
});

const extras = computed(() => {
  const shown = [...brands.value, MOTION_PLUGIN, props.setup.objectPlugin, AUDIO_PLUGIN, HOMEKIT_PLUGIN, HOME_ASSISTANT_PLUGIN];
  return chosen.value.filter((plugin) => !hasPlugin(shown, plugin.pluginName));
});

function toggle(plugin: SetupPlugin) {
  chosen.value = togglePlugin(chosen.value, plugin);
}

function openStore() {
  dialog.openComponentDialog<PluginSearchProps, { select: (plugin: CameraUiPlugin) => void }>(PluginSearchDialog, {
    data: {
      title: t('views.firststeps.plugins_more_button'),
      confirmText: t('components.form.button.done'),
      hideCancelButton: true,
      fullscreen: true,
      contentProps: reactive({ selected: chosenNames }),
    },
    events: { select: toggle },
  });
}
</script>
