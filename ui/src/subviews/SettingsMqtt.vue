<template>
  <div class="w-full h-full">
    <div v-if="!mqttForm" class="w-full h-full flex items-center justify-center">
      <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
    </div>

    <div v-else class="flex flex-col w-full gap-6">
      <div>
        <span class="card-title">{{ $t('common.field.status') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex items-center gap-4">
              <div class="flex flex-col field-switch-gap min-w-0">
                <span class="text-sm font-bold text-color">{{ $t('mqtt.broker.title') }}</span>
                <Message severity="secondary" variant="simple" size="small" class="cui-input-switch-hint">
                  {{ statusHint }}
                </Message>
              </div>
              <Tag class="ml-auto shrink-0" :severity="statusSeverity" :value="statusLabel" />
            </div>
          </template>
        </Card>
      </div>

      <Form class="flex flex-col w-full gap-6" :validation-schema="mqttPatchSchema" @submit="onSave">
        <div>
          <span class="card-title">{{ $t('mqtt.broker.title') }}</span>
          <Card class="cui-card">
            <template #content>
              <div class="flex flex-col gap-6">
                <span class="text-sm">{{ $t('mqtt.broker.description') }}</span>

                <CuiToggleRow :label="$t('common.field.enabled')" :hint="$t('mqtt.broker.enabled_hint')" label-for="enabled">
                  <ToggleSwitch v-model="mqttForm.enabled" />
                </CuiToggleRow>

                <div class="flex flex-col field-gap">
                  <label for="mode" class="cui-label">{{ $t('common.field.mode') }}</label>
                  <Select v-model="mqttForm.mode" :options="modeOptions" option-label="label" option-value="value" />
                  <Message v-if="mqttForm.mode === 'embedded'" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                    $t('mqtt.embedded.description')
                  }}</Message>
                </div>

                <template v-if="mqttForm.mode === 'external'">
                  <div class="flex flex-col sm:flex-row gap-6">
                    <Field v-slot="{ field, errors }" v-model.trim="mqttForm.host" name="host" as="div" class="flex flex-col field-gap flex-1 min-w-0">
                      <label for="host" class="cui-label">{{ $t('mqtt.connection.host') }}</label>
                      <InputText v-bind="field" :invalid="errors.length > 0" type="text" placeholder="192.168.1.10" class="w-full" />
                      <Transition name="fade">
                        <ErrorMessage name="host" class="cui-input-error" />
                      </Transition>
                    </Field>

                    <div class="flex flex-col field-gap w-full sm:w-40 shrink-0">
                      <label for="port" class="cui-label">{{ $t('common.field.port') }}</label>
                      <InputNumber v-model="mqttForm.port" :min="1" :max="65535" :use-grouping="false" fluid />
                    </div>
                  </div>

                  <div class="flex flex-col field-gap">
                    <label for="protocol" class="cui-label">{{ $t('common.field.protocol') }}</label>
                    <Select v-model="mqttForm.protocol" :options="protocolOptions" option-label="label" option-value="value" />
                  </div>

                  <div class="flex flex-col sm:flex-row gap-6">
                    <div class="flex flex-col field-gap flex-1 min-w-0">
                      <label for="username" class="cui-label">{{ $t('common.field.username') }}</label>
                      <InputText v-model.trim="mqttForm.username" type="text" autocomplete="off" class="w-full" />
                    </div>

                    <div class="flex flex-col field-gap flex-1 min-w-0">
                      <label for="password" class="cui-label">{{ $t('common.field.password') }}</label>
                      <Password v-model="passwordInput" :feedback="false" toggle-mask fluid autocomplete="new-password" :placeholder="passwordSet ? '••••••••' : ''" />
                      <Message v-if="passwordSet" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                        $t('common.field.keep_password_hint')
                      }}</Message>
                    </div>
                  </div>
                </template>

                <template v-else>
                  <div v-if="plaintextFromNetwork" class="flex flex-col field-gap">
                    <label for="brokerAddress" class="cui-label">{{ $t('mqtt.embedded.address') }}</label>
                    <InputGroup>
                      <InputText :model-value="brokerAddress" readonly class="font-mono text-xs" />
                      <CuiCopyAddon :value="brokerAddress" />
                    </InputGroup>
                    <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('mqtt.embedded.address_hint') }}</Message>
                  </div>

                  <div v-if="mqttForm.broker.tls.enabled" class="flex flex-col field-gap">
                    <label for="brokerTlsAddress" class="cui-label">{{ $t('mqtt.embedded.tls_address') }}</label>
                    <InputGroup>
                      <InputText :model-value="brokerTlsAddress" readonly class="font-mono text-xs" />
                      <CuiCopyAddon :value="brokerTlsAddress" />
                    </InputGroup>
                    <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('mqtt.embedded.tls_address_hint') }}</Message>
                  </div>

                  <div class="flex flex-col sm:flex-row gap-6">
                    <div class="flex flex-col field-gap w-full sm:w-40 shrink-0">
                      <label for="brokerPort" class="cui-label">{{ $t('common.field.port') }}</label>
                      <InputNumber v-model="mqttForm.broker.port" :min="1" :max="65535" :use-grouping="false" fluid />
                    </div>

                    <div class="flex flex-col field-gap flex-1 min-w-0">
                      <label for="brokerUsername" class="cui-label">{{ $t('common.field.username') }}</label>
                      <InputText v-model.trim="mqttForm.broker.username" type="text" autocomplete="off" class="w-full" />
                    </div>

                    <div class="flex flex-col field-gap flex-1 min-w-0">
                      <label for="brokerPassword" class="cui-label">{{ $t('common.field.password') }}</label>
                      <InputGroup>
                        <Password v-model="mqttForm.broker.password" :feedback="false" toggle-mask fluid autocomplete="off" />
                        <CuiCopyAddon :value="mqttForm?.broker.password" />
                      </InputGroup>
                    </div>
                  </div>

                  <CuiToggleRow :label="$t('mqtt.embedded.tls')" :hint="$t('mqtt.embedded.tls_hint')" label-for="brokerTls">
                    <ToggleSwitch v-model="mqttForm.broker.tls.enabled" />
                  </CuiToggleRow>

                  <template v-if="mqttForm.broker.tls.enabled">
                    <div class="flex flex-col field-gap w-full sm:w-40">
                      <label for="brokerTlsPort" class="cui-label">{{ $t('mqtt.embedded.tls_port') }}</label>
                      <InputNumber v-model="mqttForm.broker.tls.port" :min="1" :max="65535" :use-grouping="false" fluid />
                    </div>

                    <CuiToggleRow :label="$t('mqtt.embedded.unencrypted')" :hint="$t('mqtt.embedded.unencrypted_hint')" label-for="brokerPlaintext">
                      <ToggleSwitch v-model="plaintextFromNetwork" />
                    </CuiToggleRow>
                  </template>
                </template>

                <div class="flex flex-col sm:flex-row gap-6">
                  <Field v-slot="{ field, errors }" v-model.trim="mqttForm.clientId" name="clientId" as="div" class="flex flex-col field-gap flex-1">
                    <label for="clientId" class="cui-label">{{ $t('mqtt.connection.client_id') }}</label>
                    <InputText v-bind="field" :invalid="errors.length > 0" type="text" />
                    <Transition name="fade">
                      <ErrorMessage name="clientId" class="cui-input-error" />
                    </Transition>
                  </Field>

                  <Field v-slot="{ field, errors }" v-model.trim="mqttForm.topicPrefix" name="topicPrefix" as="div" class="flex flex-col field-gap flex-1">
                    <label for="topicPrefix" class="cui-label">{{ $t('mqtt.connection.topic_prefix') }}</label>
                    <InputText v-bind="field" :invalid="errors.length > 0" type="text" />
                    <Transition name="fade">
                      <ErrorMessage name="topicPrefix" class="cui-input-error" />
                    </Transition>
                    <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('mqtt.connection.topic_prefix_hint') }}</Message>
                  </Field>
                </div>

                <template v-if="mqttForm.mode === 'external' && mqttForm.protocol === 'mqtts'">
                  <CuiToggleRow :label="$t('mqtt.connection.verify_certificate')" :hint="$t('mqtt.connection.verify_certificate_hint')" label-for="rejectUnauthorized">
                    <ToggleSwitch v-model="mqttForm.tls.rejectUnauthorized" />
                  </CuiToggleRow>

                  <div class="flex flex-col field-gap">
                    <label for="tlsCa" class="cui-label">{{ $t('mqtt.connection.ca_certificate') }}</label>
                    <Textarea v-model="mqttForm.tls.ca" rows="3" auto-resize class="font-mono text-xs" />
                  </div>

                  <div class="flex flex-col field-gap">
                    <label for="tlsCert" class="cui-label">{{ $t('mqtt.connection.client_certificate') }}</label>
                    <Textarea v-model="mqttForm.tls.cert" rows="3" auto-resize class="font-mono text-xs" />
                  </div>

                  <div class="flex flex-col field-gap">
                    <label for="tlsKey" class="cui-label">{{ $t('mqtt.connection.client_key') }}</label>
                    <Textarea v-model="tlsKeyInput" rows="3" auto-resize class="font-mono text-xs" :placeholder="tlsKeySet ? '••••••••' : ''" />
                    <Message v-if="tlsKeySet" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                      $t('mqtt.connection.keep_key_hint')
                    }}</Message>
                  </div>
                </template>

                <CuiToggleRow :label="$t('mqtt.home_assistant.discovery')" :hint="$t('mqtt.home_assistant.discovery_hint')" label-for="haDiscovery">
                  <ToggleSwitch v-model="mqttForm.haDiscovery.enabled" />
                </CuiToggleRow>

                <Field
                  v-if="mqttForm.haDiscovery.enabled"
                  v-slot="{ field, errors }"
                  v-model.trim="mqttForm.haDiscovery.prefix"
                  name="haDiscovery.prefix"
                  as="div"
                  class="flex flex-col field-gap"
                >
                  <label for="haDiscovery.prefix" class="cui-label">{{ $t('mqtt.home_assistant.prefix') }}</label>
                  <InputText v-bind="field" :invalid="errors.length > 0" type="text" placeholder="homeassistant" />
                  <Transition name="fade">
                    <ErrorMessage name="haDiscovery.prefix" class="cui-input-error" />
                  </Transition>
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('mqtt.home_assistant.prefix_hint') }}</Message>
                </Field>

                <div class="flex items-center gap-3">
                  <Button
                    type="button"
                    severity="secondary"
                    :loading="testMutation.isPending.value"
                    :disabled="mqttForm.mode === 'external' && !mqttForm.host"
                    class="cui-button-medium"
                    :label="$t('common.action.test_connection')"
                    @click="onTest"
                  />
                  <Button type="submit" :loading="patchMutation.isPending.value" :disabled="!dirty" class="cui-button-medium ml-auto" :label="$t('common.action.save')" />
                </div>
              </div>
            </template>
          </Card>
        </div>
      </Form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { isEqual } from '@camera.ui/common/utils';
import { ErrorMessage, Field, Form } from 'vee-validate';

import { MqttQuery } from '@/api/routes/mqtt.js';
import { deepToRaw } from '@/common/utils.js';
import { mqttPatchSchema } from '@/schemas/mqtt.schema.js';

import type { DBMqttMode, DBMqttProtocol, MqttMaskedSettings, MqttStatus, PatchMqttInput } from '@shared/types';

interface MqttFormState extends Omit<MqttMaskedSettings, 'password'> {}

const mqttQuery = new MqttQuery();

const toast = useCuiToast();
const { t } = useI18n();

const { data: mqttInfo } = mqttQuery.getMqttInfoQuery();
const patchMutation = mqttQuery.patchMqttInfoMutation();
const testMutation = mqttQuery.testMqttConnectionMutation();

const serverChannel = useSocket('/server');

const protocolOptions: { label: string; value: DBMqttProtocol }[] = [
  { label: 'mqtt:// (TCP)', value: 'mqtt' },
  { label: 'mqtts:// (TLS)', value: 'mqtts' },
];

const modeOptions: { label: string; value: DBMqttMode }[] = [
  { label: t('mqtt.broker.external'), value: 'external' },
  { label: t('mqtt.broker.embedded'), value: 'embedded' },
];

const mqttForm = ref<MqttFormState | null>(null);
const passwordInput = ref('');
const tlsKeyInput = ref('');
const liveStatus = ref<MqttStatus | null>(null);

const passwordSet = computed(() => mqttInfo.value?.passwordSet ?? false);
const tlsKeySet = computed(() => mqttInfo.value?.tlsKeySet ?? false);

const status = computed(() => liveStatus.value ?? mqttInfo.value?.status ?? null);

const dirty = computed(
  () =>
    !!mqttForm.value &&
    !!mqttInfo.value &&
    (!!passwordInput.value || !!tlsKeyInput.value.trim() || !isEqual(buildPatch(mqttForm.value), buildPatch(mqttInfo.value.settings))),
);

const statusSeverity = computed(() => {
  switch (status.value?.state) {
    case 'connected':
      return 'success';
    case 'connecting':
    case 'reconnecting':
      return 'warn';
    case 'error':
      return 'danger';
    default:
      return 'secondary';
  }
});

const statusLabel = computed(() => {
  const state = status.value?.state ?? 'disabled';
  return t(`mqtt.state.${state}`);
});

const statusHint = computed(() => {
  const broker = status.value?.broker;
  if (status.value?.lastError) return status.value.lastError;
  if (broker?.tlsError) return t('mqtt.embedded.tls_failed', { message: broker.tlsError });
  if (broker?.tlsPort) return t('mqtt.embedded.running_with_tls', { port: broker.port, tlsPort: broker.tlsPort });
  if (broker?.running) return t('mqtt.embedded.running', { port: broker.port });
  return t('mqtt.broker.status_hint');
});

const brokerAddress = computed(() => `mqtt://${window.location.hostname}:${mqttForm.value?.broker.port ?? 1883}`);

const brokerTlsAddress = computed(() => `mqtts://${window.location.hostname}:${mqttForm.value?.broker.tls.port ?? 8883}`);

const plaintextFromNetwork = computed({
  get: () => !mqttForm.value?.broker.tls.enabled || mqttForm.value.broker.plaintext === 'network',
  set: (value: boolean) => {
    if (mqttForm.value) mqttForm.value.broker.plaintext = value ? 'network' : 'local';
  },
});

function buildPatch(settings: MqttFormState): PatchMqttInput {
  const form = deepToRaw(settings);

  const patch: PatchMqttInput = {
    enabled: form.enabled,
    mode: form.mode,
    broker: {
      port: form.broker.port,
      username: form.broker.username?.trim() ? form.broker.username.trim() : null,
      password: form.broker.password?.trim() ? form.broker.password : null,
      plaintext: form.broker.plaintext,
      tls: {
        enabled: form.broker.tls.enabled,
        port: form.broker.tls.port,
      },
    },
    host: form.host?.trim() ? form.host.trim() : null,
    port: form.port,
    protocol: form.protocol,
    username: form.username?.trim() ? form.username.trim() : null,
    clientId: form.clientId,
    topicPrefix: form.topicPrefix,
    tls: {
      rejectUnauthorized: form.tls.rejectUnauthorized,
      ca: form.tls.ca?.trim() ? form.tls.ca : null,
      cert: form.tls.cert?.trim() ? form.tls.cert : null,
      ...(tlsKeyInput.value.trim() && { key: tlsKeyInput.value }),
    },
    haDiscovery: {
      enabled: form.haDiscovery.enabled,
      prefix: form.haDiscovery.prefix,
    },
  };

  if (passwordInput.value) {
    patch.password = passwordInput.value;
  }

  return patch;
}

async function onSave(): Promise<void> {
  if (!mqttForm.value) return;
  const saved = await patchMutation.mutateAsync(buildPatch(mqttForm.value));
  mqttForm.value = deepToRaw(saved.settings);
  passwordInput.value = '';
  tlsKeyInput.value = '';
}

async function onTest(): Promise<void> {
  if (!mqttForm.value) return;

  const result = await testMutation.mutateAsync(buildPatch(mqttForm.value));
  if (result.ok) {
    toast.add({ severity: 'success', detail: t('mqtt.connection.test_succeeded'), life: 3000 });
  } else {
    toast.add({ severity: 'error', detail: t('mqtt.connection.test_failed', { message: result.message ?? '' }), life: 5000 });
  }
}

watch(
  mqttInfo,
  (info) => {
    if (info && !mqttForm.value) {
      mqttForm.value = deepToRaw(info.settings);
    }
  },
  { immediate: true },
);

serverChannel.on<MqttStatus>('mqtt-status', (payload) => {
  liveStatus.value = payload;
});

serverChannel.onReady(async () => {
  try {
    const payload = await serverChannel.request<MqttStatus | undefined>('get-mqtt-status');
    if (payload) liveStatus.value = payload;
  } catch {
    // ignore
  }
});
</script>
