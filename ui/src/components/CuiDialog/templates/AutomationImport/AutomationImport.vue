<template>
  <div class="flex flex-col gap-4">
    <p class="text-sm text-muted">{{ $t('automations.blueprint.intro') }}</p>

    <Message v-if="missingInterfaces.length" severity="error" class="text-sm">
      <div class="flex flex-col gap-2">
        <span>{{ $t('automations.blueprint.missing_plugins', { plugins: formatList(missingInterfaces.map(interfaceName)) }) }}</span>
        <Button
          v-if="can('plugins_install:write')"
          severity="secondary"
          size="small"
          class="self-start"
          :label="$t('automations.blueprint.open_plugin_store')"
          @click="openPluginStore"
        />
      </div>
    </Message>

    <div v-if="!inputs.length && !missingInterfaces.length" class="text-sm text-muted">
      {{ $t('automations.blueprint.no_inputs') }}
    </div>

    <div v-for="input in inputs" :key="input.key" class="flex flex-col">
      <AutomationInputPicker :input="input" :model-value="bindings[input.key]" @update:model-value="setBinding(input.key, $event)" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { AutomationsQuery } from '@/api/routes/automations.js';
import { PluginsQuery } from '@/api/routes/plugins.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { collectRequiredInterfaces, resolveBlueprint, resolveInputs } from '@/common/automationBlueprint.js';
import { refusalOf } from '@/common/automationLock.js';
import { formatList } from '@/common/format.js';
import { interfaceName } from '@/common/interfaceName.js';
import { extractErrorMessage } from '@/common/utils.js';
import AutomationInputPicker from './AutomationInputPicker.vue';

import type { BindingValue, SensorBinding, WizardInput } from '@/common/automationBlueprint.js';
import type { DialogRefProps } from '@/composables/useCuiDialog.js';
import type { AutomationImportProps } from './types.js';

const PluginSearchDialog = asyncComponent(() => import('@/components/CuiDialog/templates/PluginSearch/PluginSearch.vue'));

const automationsQuery = new AutomationsQuery();
const pluginsQuery = new PluginsQuery();

const props = defineProps<AutomationImportProps>();

const router = useRouter();
const dialog = useCuiDialog();
const toast = useCuiToast();
const { t } = useI18n();
const dialogRefProps = inject<DialogRefProps>('dialogRefProps')!;

const { data: pluginsData } = pluginsQuery.getPluginsQuery({ page: 1, pageSize: -1 });
const { mutateAsync: importBlueprint, isPending: isImporting } = automationsQuery.importBlueprintQuery();

const bindings = reactive<Record<string, BindingValue>>({});

const inputs = computed<WizardInput[]>(() => resolveInputs(props.blueprint, t));

const requiredInterfaces = computed(() => collectRequiredInterfaces(props.blueprint, inputs.value));

const installedInterfaces = computed(() => {
  const set = new Set<string>();
  for (const plugin of pluginsData.value?.result ?? []) {
    for (const iface of plugin.contract?.interfaces ?? []) set.add(iface);
  }
  return set;
});

const missingInterfaces = computed(() => requiredInterfaces.value.filter((iface) => !installedInterfaces.value.has(iface)));

const allBound = computed(() => inputs.value.every((input) => isInputBound(input, bindings[input.key])));

const canImport = computed(() => missingInterfaces.value.length === 0 && allBound.value);

function isInputBound(input: WizardInput, value: BindingValue): boolean {
  switch (input.type) {
    case 'notification-targets':
      return Array.isArray(value) && value.length > 0;
    case 'sensor': {
      const binding = value as SensorBinding | undefined;
      return Boolean(binding?.sensorId);
    }
    default:
      return typeof value === 'string' && value.length > 0;
  }
}

function setBinding(key: string, value: BindingValue) {
  bindings[key] = value;
}

function openPluginStore() {
  dialog.openComponentDialog(PluginSearchDialog, {
    data: {
      title: t('plugins.install.search_title'),
      contentProps: {},
      hideConfirmButton: true,
      fullscreen: true,
    },
  });
}

async function onConfirm() {
  if (!canImport.value) return null;

  const resolved = resolveBlueprint(props.blueprint, inputs.value, { ...bindings });
  try {
    const flow = await importBlueprint({ blueprint: resolved as unknown as Record<string, unknown> });
    router.push(`/automations/${flow._id}`);
  } catch (error) {
    toast.add({ severity: 'error', detail: refusalOf(error) ?? extractErrorMessage(error), life: 5000 });
    return null;
  }
}

watch(
  inputs,
  (list) => {
    for (const input of list) {
      if (bindings[input.key] === undefined && input.default !== undefined) {
        bindings[input.key] = input.default;
      }
    }
  },
  { immediate: true },
);

watch(
  canImport,
  (ready) => {
    dialogRefProps.disabled.value = !ready;
  },
  { immediate: true },
);

defineExpose({
  isLoading: isImporting,
  onConfirm,
});
</script>
