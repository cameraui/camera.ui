<template>
  <div
    ref="rootRef"
    class="relative"
    :style="{
      height: `${PLUGIN_CARD_SIZE.HEIGHT}px`,
    }"
    @click.capture="onSelectClick"
  >
    <div v-if="selectionMode" class="absolute inset-0 z-4 cursor-pointer" @click="$emit('select')"></div>

    <Card class="cui-card" :pt="{ body: { class: 'justify-between h-full' } }">
      <template #content>
        <div class="flex flex-col h-full">
          <div class="flex items-center w-full gap-4">
            <CuiSelectMark v-if="selectionMode" :selected />
            <div class="w-16 h-16 relative rounded-full flex-shrink-0 border-2 border-color">
              <Badge class="absolute right-0 bottom-0 min-w-6 w-6 h-6 rounded-full card-background overflow-hidden p-0 border-4 z-1">
                <template #default>
                  <CuiPythonIcon v-if="plugin?.isPython" class="w-[24px]" />
                  <CuiGoIcon v-else-if="plugin?.isGo" class="w-[24px] bg-white" />
                  <CuiJavascriptIcon v-else class="w-[24px]" />
                </template>
              </Badge>
              <CuiImage :src="pluginLogo" :alt="$t('plugins.card.icon')" class="block rounded-full overflow-hidden w-full h-full" image-container-class="w-full h-full" />
            </div>

            <RouterLink :to="`/plugins/${plugin.pluginName}`" class="flex flex-col items-start justify-center min-w-0 flex-grow">
              <div class="flex gap-1 items-center min-w-0 w-full">
                <h3 class="text-xl font-semibold truncate">{{ plugin.displayName || plugin.pluginName }}</h3>
                <i-icon-park-solid:up-c v-if="pluginUpdate?.updateAvailable" v-tooltip="{ value: $t('updates.app.available') }" class="text-green-500 flex-shrink-0" />
                <i-ic:round-warning v-if="compatWarnings.length" v-tooltip="{ value: compatWarnings.join(' · ') }" class="text-yellow-500 flex-shrink-0" />
              </div>
              <span class="text-xs text-muted truncate max-w-full">{{ plugin.pluginName }}</span>
            </RouterLink>

            <ToggleSwitch
              v-if="can('plugins:write')"
              :model-value="state"
              class="ml-auto flex-shrink-0"
              pt:handle:class="bg-white"
              :disabled="isLoading"
              @change="togglePlugin"
            />
          </div>

          <p v-tooltip.bottom="{ value: plugin.description }" class="text-sm text-muted my-4 line-clamp-2">
            {{ plugin.description }}
          </p>
        </div>
      </template>

      <template #footer>
        <div class="flex items-center space-x-1">
          <Button severity="secondary" rounded class="cui-button text-xs p-1 font-bold gap-0" @click="$router.absUrl(plugin.links?.homepage)">
            <span>v{{ plugin.installedVersion || plugin.latestVersion }}</span>
            <i-gg:external class="mb-[1px] ml-1" />
          </Button>

          <Tag v-if="plugin.local" v-tooltip.top="{ value: $t('plugins.card.local_hint') }" severity="secondary" :value="$t('plugins.card.local')" class="text-xs" />

          <Button
            v-if="plugin.restartRequired && can('plugins:write')"
            v-tooltip.top="{ value: $t('plugins.card.restart_required') }"
            severity="warn"
            text
            rounded
            class="cui-icon-md"
            :disabled="isLoading"
            @click="openDialog('restart')"
          >
            <template #icon>
              <RestartIcon width="100%" height="100%" />
            </template>
          </Button>

          <Button
            v-if="can('plugins:write') && (pluginUpdate?.updateAvailable || updating)"
            v-tooltip.top="{
              value: updating
                ? $t(queued ? 'plugins.card.update_queued' : 'plugins.card.update_running')
                : $t('plugins.card.update_to', { version: pluginUpdate?.latestVersion }),
            }"
            text
            rounded
            class="cui-icon-md"
            @click="handleInlineUpdate"
          >
            <template #icon>
              <ProgressSpinner v-if="updating" class="w-4! h-4! m-0" stroke-width="6" />
              <UpdateIcon v-else width="100%" height="100%" />
            </template>
          </Button>

          <div class="ml-auto"></div>

          <Badge
            v-tooltip.top="{ value: statusTooltip }"
            class="min-w-3 w-3 h-3 mr-3"
            :style="{
              background: pluginsSocket.statusColor.value,
            }"
          ></Badge>

          <Button
            v-if="can('logs:read')"
            v-tooltip.top="{ value: $t('navigation.page.console') }"
            severity="secondary"
            text
            rounded
            class="cui-icon-md"
            @click="openDialog('console')"
          >
            <template #icon>
              <i-icon-park-outline:terminal width="100%" height="100%" />
            </template>
          </Button>

          <CuiPluginOAuthButton v-if="isOAuthCapable && can('plugins:write')" :plugin-name="plugin.pluginName" :route-to="isNvr ? '/settings/recordings' : undefined" />

          <Button
            v-if="isNvr && can('recording_settings:read')"
            v-tooltip.top="{ value: $t('plugins.card.nvr_settings') }"
            severity="secondary"
            text
            rounded
            class="cui-icon-md"
            @click="$router.push('/settings/recordings')"
          >
            <template #icon>
              <i-mdi:cog width="100%" height="100%" />
            </template>
          </Button>

          <CuiEntryMore :disabled="isLoading" @click="entryMenu.openFrom" />
        </div>
      </template>
    </Card>
  </div>
</template>

<script setup lang="ts">
import { hasInterface, PluginInterface } from '@camera.ui/sdk';
import UpdateIcon from '~icons/material-symbols/deployed-code-update';
import RestartIcon from '~icons/iconamoon/restart-bold';

import { PluginsQuery } from '@/api/routes/plugins.js';
import { isSelectClick } from '@/common/entryMenu.js';
import CuiPluginOAuthButton from './CuiPluginOAuthButton.vue';
import { PLUGIN_CARD_SIZE } from './types.js';
import { usePluginActions } from './usePluginActions.js';

import type { CuiPluginCardEmits, CuiPluginCardProps } from './types.js';

const pluginsQuery = new PluginsQuery();

const props = defineProps<CuiPluginCardProps>();

const emit = defineEmits<CuiPluginCardEmits>();

const { t } = useI18n();
const { statusWithPlacement } = usePlacementLabel();

const { plugin } = toRefs(props);

const { pluginsSocket, pluginUpdate, state, queued, updating, isLoading, items, togglePlugin, openDialog, handleInlineUpdate } = usePluginActions(plugin, () =>
  emit('startSelection'),
);

const { data: pluginLogo } = pluginsQuery.getPluginLogoQuery(plugin.value.pluginName);

const rootRef = useTemplateRef<HTMLElement>('rootRef');

const entryMenu = useEntryMenu(rootRef, {
  enabled: () => !props.selectionMode,
  items: () => items.value,
});

const isNvr = plugin.value.contract && hasInterface(plugin.value.contract, PluginInterface.NVR);
const isOAuthCapable = plugin.value.contract && hasInterface(plugin.value.contract, PluginInterface.OAuthCapable);

const compatWarnings = computed<string[]>(() => {
  const warnings: string[] = [];

  if (!plugin.value.compatible) {
    const parts: string[] = [];
    if (plugin.value.os?.length) parts.push(`os ${plugin.value.os.join('/')}`);
    if (plugin.value.cpu?.length) parts.push(`cpu ${plugin.value.cpu.join('/')}`);
    if (plugin.value.libc?.length) parts.push(`libc ${plugin.value.libc.join('/')}`);
    warnings.push(t('plugins.compatibility.platform', { requirement: parts.join(', ') }));
  }

  for (const issue of plugin.value.engineIssues ?? []) {
    const engine = issue.engine === 'node' ? 'Node.js' : 'camera.ui';
    warnings.push(t('plugins.compatibility.engine', { engine, required: issue.required, current: issue.current }));
  }

  if (plugin.value.protocolCompat === 'pluginTooOld') {
    warnings.push(t('plugins.compatibility.plugin_too_old'));
  } else if (plugin.value.protocolCompat === 'serverTooOld') {
    warnings.push(t('plugins.compatibility.server_too_old'));
  }

  return warnings;
});

const statusTooltip = computed(() => statusWithPlacement(t(`plugins.status.${pluginsSocket.status.value}`), pluginsSocket.placement.value));

function onSelectClick(event: MouseEvent): void {
  if (props.selectionMode || !isSelectClick(event)) return;
  event.preventDefault();
  event.stopPropagation();
  emit('startSelection');
}
</script>

<style scoped>
.line-clamp-2 {
  display: -webkit-box;
  line-clamp: 2;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
