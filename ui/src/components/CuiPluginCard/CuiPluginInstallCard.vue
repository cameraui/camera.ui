<template>
  <div :style="{ height: `${PLUGIN_CARD_SIZE.HEIGHT}px` }">
    <Card class="cui-card" :pt="{ body: { class: 'justify-between h-full' } }">
      <template #content>
        <div class="flex flex-col h-full opacity-60">
          <div class="flex items-center w-full gap-4">
            <div class="w-16 h-16 relative rounded-full flex-shrink-0 border-2 border-color">
              <Badge v-if="install.info?.version" class="absolute right-0 bottom-0 min-w-6 w-6 h-6 rounded-full card-background overflow-hidden p-0 border-4 z-1">
                <template #default>
                  <CuiPythonIcon v-if="install.info?.isPython" class="w-[24px]" />
                  <CuiGoIcon v-else-if="install.info?.isGo" class="w-[24px] bg-white" />
                  <CuiJavascriptIcon v-else class="w-[24px]" />
                </template>
              </Badge>
              <CuiImage
                :src="install.info?.logo ?? pluginLogo"
                :alt="$t('plugins.card.icon')"
                class="block rounded-full overflow-hidden w-full h-full"
                image-container-class="w-full h-full"
              />
            </div>

            <div class="flex flex-col items-start justify-center min-w-0 flex-grow">
              <h3 class="text-xl font-semibold truncate max-w-full">{{ install.info?.displayName ?? install.pluginName }}</h3>
              <span class="text-xs text-muted truncate max-w-full">{{ install.pluginName }}</span>
            </div>

            <ToggleSwitch :model-value="false" class="ml-auto flex-shrink-0" pt:handle:class="bg-white" disabled />
          </div>

          <p v-tooltip.bottom="{ value: details }" class="text-sm text-muted my-4 line-clamp-2">{{ details }}</p>
        </div>
      </template>

      <template #footer>
        <div class="flex items-center gap-2 h-8">
          <Tag v-if="install.info?.version" severity="secondary" :value="`v${install.info.version}`" class="text-xs" rounded />
          <span class="ml-auto text-sm" :class="failed ? 'text-red-500' : 'text-muted'">{{ $t(`plugins.install_status.${install.status}`) }}</span>
          <CuiPluginInstallStatus :install />
          <CuiPluginInstallActions :install />
        </div>
      </template>
    </Card>
  </div>
</template>

<script setup lang="ts">
import { PluginsQuery } from '@/api/routes/plugins.js';
import { PLUGIN_CARD_SIZE } from './types.js';

import type { CuiPluginInstallProps } from './types.js';

const props = defineProps<CuiPluginInstallProps>();

const pluginsQuery = new PluginsQuery().toggleQueryActivator('getPluginLogoQuery', !props.install.info?.logo);

const { data: pluginLogo } = pluginsQuery.getPluginLogoQuery(props.install.pluginName);

const failed = computed(() => props.install.status === 'failed');
const details = computed(() => (failed.value && props.install.error) || props.install.info?.description);
</script>
