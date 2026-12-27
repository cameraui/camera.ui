<template>
  <div class="flex w-full flex-col gap-6">
    <div class="flex flex-col field-gap">
      <label for="assistantModelProvider" class="cui-label">{{ $t('assistant_settings.model.provider') }}</label>
      <Select
        v-model="provider"
        input-id="assistantModelProvider"
        :options="providerOptions"
        option-label="label"
        option-value="value"
        fluid
        @change="onProviderChange"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('assistant_settings.model.provider_hint') }}</Message>
    </div>

    <div v-if="showBaseUrl" class="flex flex-col field-gap">
      <label for="assistantModelBaseUrl" class="cui-label">{{ $t('common.field.server_url') }}</label>
      <InputText id="assistantModelBaseUrl" v-model.trim="baseURL" :placeholder="ASSISTANT_DEFAULT_BASE_URLS[provider]" fluid autocomplete="off" />
    </div>

    <div v-if="needsKey || provider === 'openai-compatible'" class="flex flex-col field-gap">
      <label for="assistantModelKey" class="cui-label">{{ $t('assistant_settings.model.api_key') }}</label>
      <Select v-if="keySources.length" v-model="keySource" :options="keySourceOptions" option-label="label" option-value="value" fluid />
      <template v-if="keySource === NEW_KEY_SOURCE">
        <Password
          v-model="apiKey"
          input-id="assistantModelKey"
          :feedback="false"
          toggle-mask
          fluid
          autocomplete="new-password"
          :invalid="invalid && keyMissing"
          :placeholder="keptKey ? '••••••••' : ''"
        />
        <Message v-if="keptKey" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
          $t('assistant_settings.model.api_key_stored_hint')
        }}</Message>
        <Message v-else-if="!needsKey" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
          $t('assistant_settings.model.api_key_optional_hint')
        }}</Message>
      </template>
    </div>

    <div v-if="pluginProvider" class="flex flex-col field-gap">
      <label for="assistantModelPluginModel" class="cui-label">{{ $t('assistant_settings.model.label') }}</label>
      <Select
        v-if="pluginModels.length"
        v-model="model"
        input-id="assistantModelPluginModel"
        :options="pluginModels"
        option-label="name"
        option-value="id"
        fluid
        :invalid="invalid && !model.trim()"
      />
      <ProgressBar v-else-if="pluginProgress !== undefined" :value="pluginProgress" :show-value="false" class="!h-1" />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint whitespace-pre-line">{{ pluginModelHint }}</Message>
    </div>

    <div v-else class="flex flex-col field-gap">
      <label for="assistantModelModel" class="cui-label">{{ $t('assistant_settings.model.label') }}</label>
      <AutoComplete
        v-model="model"
        input-id="assistantModelModel"
        :suggestions="suggestions"
        :loading="modelsMutation.isPending.value"
        :invalid="invalid && !model.trim()"
        dropdown
        fluid
        :placeholder="$t('assistant_settings.model.label_placeholder')"
        @complete="onModelSearch"
        @dropdown-click="loadModels"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('assistant_settings.model.label_hint') }}</Message>
    </div>

    <div v-if="!pluginProvider" class="flex flex-col field-gap">
      <label for="assistantModelContext" class="cui-label">{{ $t('assistant_settings.model.context_window') }}</label>
      <InputNumber
        v-model="contextTokens"
        input-id="assistantModelContext"
        :min="1000"
        :max="400000"
        :step="1000"
        :use-grouping="false"
        :placeholder="$t('assistant_settings.model.context_window_placeholder')"
        fluid
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('assistant_settings.model.context_window_hint') }}</Message>
    </div>

    <div class="flex flex-col field-gap">
      <span class="cui-label">{{ $t('assistant_settings.model.price') }}</span>
      <div class="grid grid-cols-3 gap-2">
        <div class="flex min-w-0 flex-col gap-1">
          <label for="assistantModelPriceInput" class="text-xs text-muted">{{ $t('assistant_settings.model.price_input') }}</label>
          <CuiNumberStepper
            v-model="price.input"
            input-id="assistantModelPriceInput"
            :min="0"
            :max="10000"
            :max-fraction-digits="4"
            :show-buttons="false"
            :invalid="invalid && missingPrices.includes('input')"
            fluid
          />
        </div>
        <div class="flex min-w-0 flex-col gap-1">
          <label for="assistantModelPriceCached" class="text-xs text-muted">{{ $t('assistant_settings.model.price_cached') }}</label>
          <CuiNumberStepper v-model="price.cachedInput" input-id="assistantModelPriceCached" :min="0" :max="10000" :max-fraction-digits="4" :show-buttons="false" fluid />
        </div>
        <div class="flex min-w-0 flex-col gap-1">
          <label for="assistantModelPriceOutput" class="text-xs text-muted">{{ $t('assistant_settings.model.price_output') }}</label>
          <CuiNumberStepper
            v-model="price.output"
            input-id="assistantModelPriceOutput"
            :min="0"
            :max="10000"
            :max-fraction-digits="4"
            :show-buttons="false"
            :invalid="invalid && missingPrices.includes('output')"
            fluid
          />
        </div>
      </div>
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('assistant_settings.model.price_hint') }}</Message>
    </div>

    <div class="flex flex-col field-gap">
      <label for="assistantModelName" class="cui-label">{{ $t('common.field.name') }}</label>
      <InputText id="assistantModelName" v-model.trim="name" :placeholder="model.trim() || $t('assistant_settings.model.name_placeholder')" maxlength="40" fluid />
    </div>

    <div class="flex flex-col gap-2">
      <CuiToggleRow
        :label="$t('assistant_settings.model.available_to_users')"
        :hint="$t('assistant_settings.model.available_to_users_hint')"
        label-for="assistantModelUsers"
      >
        <ToggleSwitch v-model="userAccess" input-id="assistantModelUsers" />
      </CuiToggleRow>

      <CuiToggleRow :label="$t('assistant_settings.model.tool_selection')" :hint="$t('assistant_settings.model.tool_selection_hint')" label-for="assistantModelRouting">
        <ToggleSwitch v-model="toolRouting" input-id="assistantModelRouting" />
      </CuiToggleRow>

      <CuiToggleRow
        v-if="entry"
        :label="$t('assistant_settings.model.send_images')"
        :hint="entry.capabilities?.vision === false ? $t('assistant_settings.model.send_images_unsupported_hint') : $t('assistant_settings.model.send_images_hint')"
        label-for="assistantModelImages"
      >
        <ToggleSwitch v-model="sendImages" input-id="assistantModelImages" />
      </CuiToggleRow>
    </div>
  </div>
</template>

<script setup lang="ts">
import { AssistantQuery } from '@/api/routes/assistant.js';
import { ASSISTANT_DEFAULT_BASE_URLS, ASSISTANT_KEY_PROVIDERS, ASSISTANT_PROVIDERS, ASSISTANT_ROUTING_PROVIDERS, providerName } from '@/common/assistantModels.js';

import { NEW_KEY_SOURCE } from './types.js';

import type { CustomDialogComponent } from '@/composables/useCuiDialog.js';
import type { AssistantModelInput, AssistantModelView, DBAssistantProvider } from '@shared/types';
import type { AutoCompleteCompleteEvent } from 'openvue/autocomplete';
import type { AssistantModelFormProps, AssistantModelPriceForm } from './types.js';

const assistantQuery = new AssistantQuery();

const props = defineProps<AssistantModelFormProps>();

const { t } = useI18n();
const toast = useCuiToast();

const modelsMutation = assistantQuery.listAssistantModelsMutation();

const provider = ref<DBAssistantProvider>(props.entry?.provider ?? 'ollama');
const baseURL = ref(props.entry?.baseURL ?? '');
const apiKey = ref('');
const model = ref(props.entry?.model ?? '');
const name = ref(props.entry && props.entry.name !== props.entry.model ? props.entry.name : '');
const sendImages = ref(props.entry?.sendImages ?? false);
const contextTokens = ref<number | null>(props.entry?.contextTokens ?? null);
const price = ref<AssistantModelPriceForm>(priceForm(props.entry?.price));
const toolRouting = ref(props.entry?.toolRouting ?? ASSISTANT_ROUTING_PROVIDERS.includes(provider.value));
const userAccess = ref(props.entry?.userAccess !== false);
const keySource = ref<string>(NEW_KEY_SOURCE);
const available = ref<string[]>([]);
const suggestions = ref<string[]>([]);
const invalid = ref(false);

const providerOptions = computed(() => [
  ...ASSISTANT_PROVIDERS.map((value) => ({ label: providerName(value), value: value as string })),
  ...props.modelProviders.map((entry) => ({ label: t('assistant_settings.model.provider_plugin', { name: entry.pluginName }), value: entry.provider })),
]);

const pluginProvider = computed(() => props.modelProviders.find((entry) => entry.provider === provider.value));
const pluginModels = computed(() => pluginProvider.value?.models ?? []);

const pluginStatus = computed(() => pluginProvider.value?.status);
const pluginProgress = computed(() => {
  const progress = pluginStatus.value?.ready === false ? pluginStatus.value.progress : undefined;
  return progress === undefined ? undefined : Math.round(progress * 100);
});

const pluginModelHint = computed(() => {
  if (pluginStatus.value?.ready === false) return pluginStatus.value.message || t('assistant_settings.model.plugin_loading');
  if (!pluginModels.value.length) return t('assistant_settings.model.plugin_empty');

  const spec = pluginModels.value.find((entry) => entry.id === model.value);
  if (!spec) return t('assistant_settings.model.plugin_model_hint');
  const context = t('assistant_settings.model.context_size', { count: spec.contextTokens });
  return spec.note ? `${spec.note}\n${context}` : context;
});

const needsKey = computed(() => ASSISTANT_KEY_PROVIDERS.includes(provider.value) && !pluginProvider.value);
const showBaseUrl = computed(() => provider.value === 'ollama' || provider.value === 'openai-compatible');
const keptKey = computed(() => props.entry?.apiKeySet === true && props.entry.provider === provider.value);
const keySources = computed(() => props.models.filter((entry) => entry._id !== props.entry?._id && entry.provider === provider.value && entry.apiKeySet));

const keySourceOptions = computed(() => [
  { label: keptKey.value ? t('assistant_settings.model.api_key_stored') : t('assistant_settings.model.api_key_new'), value: NEW_KEY_SOURCE },
  ...keySources.value.map((entry) => ({ label: t('assistant_settings.model.api_key_from', { name: entry.name }), value: entry._id })),
]);

const missingPrices = computed(() => {
  const { input, cachedInput, output } = price.value;
  if (input === null && cachedInput === null && output === null) return [];
  return (['input', 'output'] as const).filter((key) => price.value[key] === null);
});

const keyMissing = computed(() => needsKey.value && keySource.value === NEW_KEY_SOURCE && !apiKey.value && !keptKey.value);

function priceForm(value: AssistantModelView['price'] | undefined): AssistantModelPriceForm {
  return { input: value?.input ?? null, cachedInput: value?.cachedInput ?? null, output: value?.output ?? null };
}

function ownPrice(): AssistantModelInput['price'] {
  const { input, cachedInput, output } = price.value;
  return input === null || output === null ? null : { input, cachedInput, output };
}

function defaultKeySource(): string {
  return keptKey.value ? NEW_KEY_SOURCE : (keySources.value[0]?._id ?? NEW_KEY_SOURCE);
}

function request(): AssistantModelInput {
  const own = ownPrice();
  const key =
    keySource.value !== NEW_KEY_SOURCE
      ? { copyKeyFrom: keySource.value }
      : apiKey.value
        ? { apiKey: apiKey.value }
        : props.entry && !keptKey.value
          ? { apiKey: null }
          : {};
  return {
    ...(props.entry ? { id: props.entry._id, retest: true, sendImages: sendImages.value } : {}),
    ...key,
    name: name.value,
    provider: provider.value,
    baseURL: showBaseUrl.value && baseURL.value ? baseURL.value : null,
    model: model.value.trim(),
    userAccess: userAccess.value,
    contextTokens: pluginProvider.value ? null : (contextTokens.value ?? null),
    toolRouting: toolRouting.value,
    // servers before 2.6.10 refuse the key
    ...(own || props.entry?.price ? { price: own } : {}),
  };
}

function onProviderChange(): void {
  baseURL.value = '';
  model.value = '';
  price.value = priceForm(null);
  if (props.entry?.toolRouting == null) toolRouting.value = ASSISTANT_ROUTING_PROVIDERS.includes(provider.value);
  available.value = [];
  suggestions.value = [];
  keySource.value = defaultKeySource();
}

function onModelSearch(event: AutoCompleteCompleteEvent): void {
  const query = event.query.toLowerCase();
  suggestions.value = available.value.filter((candidate) => candidate.toLowerCase().includes(query));
}

async function loadModels(): Promise<void> {
  const result = await modelsMutation.mutateAsync(request());
  if (result.error) {
    toast.add({ severity: 'warn', detail: t('assistant_settings.model.list_failed', { message: result.error }), life: 5000 });
    return;
  }
  available.value = result.models;
  suggestions.value = result.models;
}

watch(
  () => pluginModels.value.find((spec) => spec.id === model.value),
  (spec) => {
    if (spec && props.entry?.toolRouting == null) toolRouting.value = spec.toolRouting === true;
  },
  { immediate: true },
);

onBeforeMount(() => {
  keySource.value = defaultKeySource();
});

defineExpose<CustomDialogComponent>({
  onConfirm: async () => {
    if (!model.value.trim() || keyMissing.value || missingPrices.value.length) {
      invalid.value = true;
      return null;
    }
    return request();
  },
});
</script>
