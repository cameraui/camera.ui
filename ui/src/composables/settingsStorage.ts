import { useCameraStorage, usePluginStorage, useSensorStorage } from '@camera.ui/browser';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { PluginsQuery } from '@/api/routes/plugins.js';
import { NVR_PLUGIN_NAME } from '@/common/constants.js';

import type { ReactiveCameraDevice, UseStorageReturn } from '@camera.ui/browser';
import type { SchemaConfig } from '@camera.ui/sdk';

type ReadSettings = ReturnType<PluginsQuery['getPluginConfigQuery']>;

export function changesPluginSettings(pluginName: string): boolean {
  return can(`${settingsArea(pluginName)}:write`);
}

export function usePluginSettings(pluginName: MaybeRefOrGetter<string>) {
  const name = computed(() => toValue(pluginName));
  const editable = computed(() => changesPluginSettings(name.value));
  const live = usePluginStorage(() => (editable.value ? name.value : ''));
  const shown = new PluginsQuery().getPluginConfigQuery(computed(() => (editable.value || !can(`${settingsArea(name.value)}:read`) ? '' : name.value)));
  return settingsFor(editable, live, shown);
}

export function useCameraSettings(camera: Ref<ReactiveCameraDevice>, pluginName: Ref<string>) {
  const editable = computed(() => can('settings:write', camera.value.id));
  const live = useCameraStorage(camera, () => (editable.value ? pluginName.value : ''));
  const shown = new CamerasQuery().getCameraExtensionConfigQuery(
    computed(() => toValue(camera.value.name)),
    computed(() => (editable.value ? '' : pluginName.value)),
    ref(false),
  );
  return settingsFor(editable, live, shown);
}

export function useSensorSettings(camera: Ref<ReactiveCameraDevice>, sensorId: Ref<string | undefined>, plugin: Ref<{ id: string; name: string | undefined }>) {
  const editable = computed(() => can('settings:write', camera.value.id));
  const live = useSensorStorage(sensorId, () => (editable.value ? plugin.value.id : ''));
  const shown = new CamerasQuery().getSensorConfigQuery(
    computed(() => toValue(camera.value.name)),
    computed(() => (editable.value ? '' : (plugin.value.name ?? ''))),
    computed(() => sensorId.value ?? ''),
    ref(false),
  );
  return settingsFor(editable, live, shown);
}

function settingsArea(pluginName: string) {
  return pluginName === NVR_PLUGIN_NAME ? 'recording_settings' : 'plugins';
}

// whoever only looks gets them from the server, which leaves the secrets out
function settingsFor(editable: ComputedRef<boolean>, live: UseStorageReturn, shown: ReadSettings) {
  return {
    ...live,
    config: computed<SchemaConfig | undefined>(() => (editable.value ? live.config.value : shown.data.value)),
    isLoading: computed(() => (editable.value ? live.isLoading.value : shown.isLoading.value)),
    getConfig: async (): Promise<SchemaConfig | undefined> => (editable.value ? live.getConfig() : shown.data.value),
  };
}
