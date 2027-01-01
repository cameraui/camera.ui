import { PLUGIN_STATUS } from '@shared/types';
import ConsoleIcon from '~icons/icon-park-outline/terminal';
import StopIcon from '~icons/carbon/stop-filled';
import RestartIcon from '~icons/iconamoon/restart-bold';
import SelectIcon from '~icons/mdi/check-circle-outline';
import TrashIcon from '~icons/mdi/delete-outline';
import UpdateIcon from '~icons/material-symbols/deployed-code-update';
import SettingsIcon from '~icons/mdi/cog';
import ReinstallIcon from '~icons/mdi/package-down';
import PlayIcon from '~icons/solar/play-bold';
import VersionsIcon from '~icons/stash/version-solid';

import { PluginsQuery } from '@/api/routes/plugins.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { usePluginUpdates } from '@/composables/usePluginUpdates.js';

import type { PluginConsoleProps } from '@/components/CuiDialog/templates/PluginConsole/types.js';
import type { PluginUpdateProgressProps } from '@/components/CuiDialog/templates/PluginUpdateProgress/types.js';
import type { VersionsHandlerProps } from '@/components/CuiDialog/templates/VersionsHandler/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { CameraUiPlugin } from '@shared/types';
import type { Ref } from 'vue';

const PluginConsoleDialog = asyncComponent(() => import('@/components/CuiDialog/templates/PluginConsole/PluginConsole.vue'));
const PluginUpdateProgressDialog = asyncComponent(() => import('@/components/CuiDialog/templates/PluginUpdateProgress/PluginUpdateProgress.vue'));
const VersionsHandlerDialog = asyncComponent(() => import('@/components/CuiDialog/templates/VersionsHandler/VersionsHandler.vue'));

export function usePluginActions(plugin: Ref<CameraUiPlugin>, onSelect?: () => void) {
  const pluginsQuery = new PluginsQuery();

  const route = useRoute();
  const dialog = useCuiDialog();
  const toast = useCuiToast();
  const { t } = useI18n();

  const pluginsSocket = usePluginsSocket(plugin.value.pluginName);
  const { isUpdating: isPluginUpdating, progressOf, runOf, startUpdate } = usePluginUpdates();
  const updatesSocket = useUpdatesSocket();

  const { data: pluginUpdate } = pluginsQuery.getPluginUpdateQuery(plugin.value.pluginName);
  const { mutateAsync: installPlugin } = pluginsQuery.installPluginQuery();
  const { mutate: enablePlugin, isPending: enableLoading } = pluginsQuery.enablePluginQuery();
  const { mutate: disablePlugin, isPending: disableLoading } = pluginsQuery.disablePluginQuery();
  const { mutate: startPlugin, isPending: startLoading } = pluginsQuery.startPluginQuery();
  const { mutate: stopPlugin, isPending: stopLoading } = pluginsQuery.stopPluginQuery();
  const { mutate: restartPlugin, isPending: restartLoading } = pluginsQuery.restartPluginQuery();

  const state = ref(!plugin.value.disabled);

  const updatesRunActive = computed(() => updatesSocket.status.value?.runActive === true);

  const progress = computed(() => progressOf(plugin.value.pluginName));

  const showsProgress = computed(() => !!progress.value && (can('logs:read') || isPluginUpdating(plugin.value.pluginName)));

  const isLoading = computed(
    () => updatesRunActive.value || enableLoading.value || disableLoading.value || restartLoading.value || startLoading.value || stopLoading.value || !!progress.value,
  );

  const isPluginStopped = computed(
    () =>
      pluginsSocket.status.value === PLUGIN_STATUS.STOPPED ||
      pluginsSocket.status.value === PLUGIN_STATUS.DISABLED ||
      pluginsSocket.status.value === PLUGIN_STATUS.ERROR ||
      pluginsSocket.status.value === PLUGIN_STATUS.UNKNOWN ||
      pluginsSocket.status.value === PLUGIN_STATUS.INCOMPATIBLE ||
      pluginsSocket.status.value === PLUGIN_STATUS.UPDATE_REQUIRED ||
      pluginsSocket.status.value === PLUGIN_STATUS.SERVER_UPDATE_REQUIRED,
  );

  const updatable = computed(() => canOneOf(['updates:write', 'plugins_install:write']) && !!pluginUpdate.value?.updateAvailable);

  const items = computed<MenuItem[]>(() => {
    const manages = can('plugins:write');
    const installs = can('plugins_install:write');
    const menuItems: MenuItem[] = [
      {
        label: t('common.action.update'),
        icon: UpdateIcon,
        hide: !updatable.value,
        buttonProps: {
          disabled: isLoading.value,
          severity: 'primary',
        },
        iconProps: {
          class: 'text-primary',
        },
        labelProps: {
          class: 'text-primary',
        },
        onClick: () => {
          openDialog('install');
        },
      },
      {
        label: t('common.section.settings'),
        icon: SettingsIcon,
        to: `/plugins/${plugin.value.pluginName}`,
      },
      {
        label: t('navigation.page.console'),
        icon: ConsoleIcon,
        hide: !can('logs:read'),
        onClick: () => openDialog('console'),
      },
      {
        label: t('plugins.card.select_version'),
        icon: VersionsIcon,
        hide: !installs || plugin.value.private,
        buttonProps: {
          disabled: isLoading.value,
        },
        onClick: () => {
          openDialog('versions');
        },
      },
      {
        label: t('plugins.reinstall.title'),
        icon: ReinstallIcon,
        hide: !installs || !plugin.value.reinstallable,
        buttonProps: {
          disabled: isLoading.value,
        },
        onClick: () => {
          openDialog('reinstall');
        },
      },
      {
        label: isPluginStopped.value ? t('plugins.card.start') : t('common.action.stop'),
        icon: isPluginStopped.value ? PlayIcon : StopIcon,
        hide: !manages || plugin.value.disabled,
        buttonProps: {
          disabled: isLoading.value,
        },
        onClick: () => {
          if (isPluginStopped.value) {
            startPlugin({ pluginName: plugin.value.pluginName });
          } else {
            stopPlugin({ pluginName: plugin.value.pluginName });
          }
        },
      },
      {
        label: t('common.action.restart'),
        icon: RestartIcon,
        hide: !manages || isPluginStopped.value,
        buttonProps: {
          disabled: isLoading.value,
        },
        onClick: () => {
          openDialog('restart');
        },
      },
      {
        label: t('common.action.select'),
        icon: SelectIcon,
        hide: !manages || !onSelect,
        onClick: () => onSelect?.(),
      },
      {
        label: t('common.action.uninstall'),
        icon: TrashIcon,
        hide: !installs,
        iconProps: {
          class: 'text-red-500',
        },
        labelProps: {
          class: 'text-red-500',
        },
        buttonProps: {
          disabled: isLoading.value,
          severity: 'danger',
        },
        onClick: () => {
          openDialog('uninstall');
        },
      },
    ];

    if (route.path === `/plugins/${plugin.value.pluginName}`) {
      menuItems.splice(1, 1);
    }

    return menuItems;
  });

  async function handleInlineUpdate() {
    const name = plugin.value.pluginName;

    if (isPluginUpdating(name)) {
      openUpdateProgress();
      return;
    }

    const version = pluginUpdate.value?.latestVersion;
    if (!version) return;

    const ok = await startUpdate(name, version, () => installPlugin({ pluginData: { pluginname: name, pluginversion: version } }));
    if (!ok) {
      toast.add({
        severity: 'error',
        summary: plugin.value.displayName,
        detail: runOf(name)?.error,
        life: 6000,
      });
    }
  }

  function openProgress() {
    if (isPluginUpdating(plugin.value.pluginName)) openUpdateProgress();
    else openDialog('console');
  }

  function openUpdateProgress() {
    dialog.openComponentDialog<PluginUpdateProgressProps>(PluginUpdateProgressDialog, {
      data: {
        title: t('plugins.card.updating', { name: plugin.value.displayName }),
        hideConfirmButton: true,
        contentProps: {
          pluginName: plugin.value.pluginName,
        },
        dialogContentClass: 'h-full md:h-[50vh]',
        mobileEdgeToEdge: true,
      },
    });
  }

  function togglePlugin() {
    if (!state.value) {
      enablePlugin(
        { pluginName: plugin.value.pluginName },
        {
          onError: () => {
            state.value = false;
          },
          onSuccess: () => {
            state.value = true;
          },
        },
      );
    } else {
      disablePlugin(
        { pluginName: plugin.value.pluginName },
        {
          onError: () => {
            state.value = true;
          },
          onSuccess: () => {
            state.value = false;
          },
        },
      );
    }
  }

  function openDialog(type: 'console' | 'restart' | 'uninstall' | 'versions' | 'install' | 'reinstall') {
    switch (type) {
      case 'console':
        dialog.openComponentDialog<PluginConsoleProps>(PluginConsoleDialog, {
          data: {
            title: t('common.section.log'),
            confirmText: t('common.action.download'),
            loading: isLoading,
            stayActive: true,
            contentProps: {
              plugin: unref(plugin),
            },
            dialogContentClass: 'h-full md:h-[50vh]',
            mobileEdgeToEdge: true,
          },
        });
        break;
      case 'versions':
      case 'install':
        dialog.openComponentDialog<VersionsHandlerProps>(VersionsHandlerDialog, {
          data: {
            title: t('plugins.install.version_title'),
            confirmText: type === 'install' ? t('common.action.restart') : t('common.action.install'),
            loading: isLoading,
            contentProps: {
              target: unref(plugin),
              installVersion: type === 'install' ? pluginUpdate.value?.latestVersion : undefined,
            },
          },
        });
        break;
      case 'reinstall':
        dialog.openComponentDialog<VersionsHandlerProps>(VersionsHandlerDialog, {
          data: {
            title: t('common.message.confirm'),
            confirmText: t('plugins.reinstall.title'),
            loading: isLoading,
            contentProps: {
              target: unref(plugin),
              action: 'reinstall',
            },
          },
        });
        break;
      case 'restart':
        dialog.openTextDialog({
          data: {
            title: t('common.message.confirm'),
            contentText: t('plugins.card.restart_confirm'),
            confirmText: t('common.action.restart'),
          },
          onConfirm: () => {
            restartPlugin({ pluginName: plugin.value.pluginName });
          },
        });
        break;
      case 'uninstall':
        dialog.openComponentDialog<VersionsHandlerProps>(VersionsHandlerDialog, {
          data: {
            title: t('common.message.confirm'),
            confirmText: t('common.action.uninstall'),
            confirmButtonProps: {
              severity: 'danger',
            },
            loading: isLoading,
            contentProps: {
              target: unref(plugin),
              action: 'uninstall',
            },
          },
        });
        break;
    }
  }

  watch(pluginsSocket.status, (status) => {
    if (status === PLUGIN_STATUS.STARTING || status === PLUGIN_STATUS.READY || status === PLUGIN_STATUS.STARTED) {
      state.value = true;
    }
  });

  watch(pluginsSocket.manageEntry, (entry, before) => {
    if (!entry && before && before.action !== 'uninstall') {
      pluginsQuery.queryClient.invalidateQueries({ queryKey: ['plugins', plugin.value.pluginName] });
    }
  });

  onBeforeMount(() => {
    pluginsSocket.connect();
  });

  return {
    pluginsSocket,
    pluginUpdate,
    state,
    progress,
    showsProgress,
    updatable,
    isLoading,
    isPluginStopped,
    items,
    togglePlugin,
    openDialog,
    handleInlineUpdate,
    openProgress,
  };
}
