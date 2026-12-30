<template>
  <div class="w-full h-full">
    <div v-if="!serverInfoForm || !remoteInfoForm" class="w-full h-full flex items-center justify-center">
      <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
    </div>

    <div v-else class="flex flex-col w-full gap-6">
      <div v-if="connectionInfo">
        <span class="card-title">{{ $t('remote_access.connection.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex items-center gap-4">
              <component :is="connectionIcon" class="shrink-0 w-6 h-6" :class="connectionIconColor" />
              <div class="flex flex-col field-switch-gap min-w-0">
                <span class="text-sm font-bold text-color">{{ connectionTypeLabel }}</span>
                <Message severity="secondary" variant="simple" size="small" class="cui-input-switch-hint truncate">{{
                  connectionInfo.currentConnection.address
                }}</Message>
              </div>
              <Button
                v-tooltip.left="{ value: $t('servers.attempt.title') }"
                rounded
                text
                severity="secondary"
                class="ml-auto shrink-0"
                :aria-label="$t('servers.attempt.title')"
                data-cui-usable
                @click="openConnectionDetails"
              >
                <template #icon>
                  <i-mdi:information-outline class="w-5 h-5" />
                </template>
              </Button>
            </div>
          </template>
        </Card>
      </div>

      <Form ref="remoteFormRef" class="flex flex-col w-full gap-6" :validation-schema="remotePatchSchema" @submit="onPatchRemote($event as PatchRemoteInput)">
        <div>
          <span class="card-title">{{ $t('remote_access.cloud.title') }}</span>
          <Card class="cui-card">
            <template #content>
              <div class="flex flex-col gap-6">
                <span class="text-sm">{{ $t('remote_access.cloud.description') }}</span>

                <Field v-slot="{ field, errors }" :model-value="remoteInfoForm.enabled" :value="true" :unchecked-value="false" type="checkbox" name="enabled">
                  <CuiToggleRow :label="$t('common.field.enabled')" :hint="$t('remote_access.cloud.enabled_hint')" label-for="enabled" error-name="enabled">
                    <ToggleSwitch
                      :model-value="remoteInfoForm.enabled"
                      v-bind="field"
                      :invalid="errors.length > 0"
                      :loading="isLoading"
                      @value-change="(e) => (remoteInfoForm!.enabled = e)"
                      @update:model-value="(enabled) => onToggleCloud(enabled)"
                    />
                  </CuiToggleRow>
                </Field>

                <div class="flex flex-col field-gap">
                  <label for="serverName" class="cui-label">{{ $t('common.field.name') }}</label>
                  <InputGroup>
                    <InputText id="serverName" v-model.trim="serverNameInput" :disabled="!isNameEditable" :loading="isLoading" type="text" :maxlength="100" />
                    <InputGroupAddon>
                      <Button
                        v-tooltip="{ value: $t('common.action.save') }"
                        text
                        severity="secondary"
                        :loading="updateNameLoading"
                        :disabled="!canSaveName"
                        type="button"
                        @click="onUpdateServerName"
                      >
                        <template #icon>
                          <i-material-symbols:check />
                        </template>
                      </Button>
                    </InputGroupAddon>
                  </InputGroup>
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-switch-hint">{{ $t('remote_access.cloud.server_name_hint') }}</Message>
                </div>

                <div class="flex items-center gap-4">
                  <div class="flex flex-col field-switch-gap">
                    <span class="text-sm">{{ $t('common.field.status') }}</span>
                    <Message severity="secondary" variant="simple" size="small" class="cui-input-switch-hint">{{ $t('remote_access.cloud.registration_hint') }}</Message>
                  </div>
                  <div class="ml-auto shrink-0">
                    <ProgressSpinner v-if="isLoading" class="w-[15px] h-[15px] m-0" stroke-width="5" />
                    <span v-else-if="needsReauth" class="text-sm font-bold text-amber-500">{{ $t('remote_access.cloud.reconnect_needed') }}</span>
                    <span v-else class="text-sm font-bold">{{ isRegistered ? $t('remote_access.cloud.registered') : $t('remote_access.cloud.not_registered') }}</span>
                  </div>
                </div>

                <template v-if="isRegistered">
                  <div class="flex items-center gap-4">
                    <div class="flex flex-col field-switch-gap">
                      <span class="text-sm">{{ $t('remote_access.cloud.tunnel') }}</span>
                      <Message severity="secondary" variant="simple" size="small" class="cui-input-switch-hint">{{ $t('remote_access.cloud.tunnel_hint') }}</Message>
                    </div>
                    <div class="ml-auto shrink-0">
                      <ProgressSpinner v-if="tunnelStatusLoading" class="w-[15px] h-[15px] m-0" stroke-width="5" />
                      <Tag
                        v-else
                        :severity="tunnelStatus?.connected ? 'success' : 'secondary'"
                        :value="tunnelStatus?.connected ? $t('remote_access.cloud.tunnel_connected') : $t('remote_access.cloud.tunnel_disconnected')"
                      />
                    </div>
                  </div>
                </template>

                <Transition name="fade" mode="out-in">
                  <CuiServerPairing v-if="isPairing" key="pairing" class="cui-toggle-switch">
                    <template #actions>
                      <Button type="button" severity="secondary" class="cui-button-small ml-auto" :label="$t('common.action.cancel')" @click="cancelPairing" />
                    </template>
                  </CuiServerPairing>
                </Transition>

                <div class="flex items-center gap-4">
                  <div class="flex">
                    <Button
                      v-tooltip="{ value: isRegistered ? $t('remote_access.cloud.registered') : $t('remote_access.cloud.not_registered') }"
                      severity="secondary"
                      rounded
                      class="cui-icon-lg text-color"
                      :disabled="!isRegistered"
                      data-cui-usable
                      @click="$router.absUrl(cloudPageUrl)"
                    >
                      <template #icon>
                        <i-material-symbols:cloud v-if="isRegistered" width="100%" height="100%" />
                        <i-material-symbols-light:cloud-off v-else width="100%" height="100%" />
                      </template>
                    </Button>
                  </div>
                  <div class="ml-auto"></div>
                  <Button
                    v-if="!isRegistered && !isPairing"
                    :loading="pairStarting"
                    class="cui-button-medium"
                    :label="$t('remote_access.cloud.register_server')"
                    @click="onStartPairing"
                  />
                  <Button
                    v-if="needsReauth && !isPairing"
                    :loading="pairStarting"
                    class="cui-button-medium"
                    :label="$t('common.action.reconnect')"
                    @click="onStartPairing"
                  />
                  <Button
                    v-if="isRegistered"
                    :loading="isLoading"
                    :severity="needsReauth ? 'secondary' : undefined"
                    :text="needsReauth"
                    class="cui-button-medium"
                    :label="$t('remote_access.cloud.unregister_server')"
                    @click="openUnregisterServerDialog"
                  />
                </div>
              </div>
            </template>
          </Card>
        </div>

        <div>
          <span class="card-title">{{ $t('remote_access.direct.title') }}</span>
          <Card class="cui-card">
            <template #content>
              <div class="flex flex-col gap-6">
                <span class="text-sm">{{ $t('remote_access.direct.description') }}</span>

                <Field v-slot="{ field, errors }" :model-value="remoteInfoForm.directEnabled" :value="true" :unchecked-value="false" type="checkbox" name="directEnabled">
                  <CuiToggleRow :label="$t('common.field.enabled')" :hint="$t('remote_access.direct.enabled_hint')" label-for="directEnabled" error-name="directEnabled">
                    <ToggleSwitch
                      :model-value="directEffective"
                      v-bind="field"
                      :invalid="errors.length > 0"
                      :loading="isLoading"
                      :disabled="remoteInfoForm.enabled"
                      @value-change="(e) => (remoteInfoForm!.directEnabled = e)"
                      @update:model-value="(enabled) => onToggleDirect(enabled)"
                    />
                    <template #below>
                      <Transition name="fade">
                        <Message v-if="directOverride.active" variant="simple" size="small" class="cui-input-switch-hint text-primary">
                          {{ directOverride.fallback ? $t('remote_access.direct.own_address_unreachable') : $t('remote_access.direct.kept_on') }}
                        </Message>
                      </Transition>
                    </template>
                  </CuiToggleRow>
                </Field>

                <template v-if="directEffective">
                  <div class="flex flex-col field-gap">
                    <label class="cui-label">{{ $t('remote_access.direct.external_url') }}</label>
                    <InputText readonly type="text" :value="connectionInfo?.externalUrl ?? $t('remote_access.direct.no_address')" />
                    <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('remote_access.direct.external_url_hint') }}</Message>
                  </div>

                  <Field v-slot="{ errors }" :model-value="remoteInfoForm.directMode" name="directMode" as="div" class="flex flex-col field-gap">
                    <label for="directMode" class="cui-label">{{ $t('remote_access.direct.method') }}</label>
                    <Select
                      :model-value="remoteInfoForm.directMode"
                      :options="directModes"
                      option-label="label"
                      option-value="value"
                      :invalid="errors.length > 0"
                      :loading="isLoading"
                      @update:model-value="(value) => onSelectMode(value as DBRemoteDirectMode)"
                    />
                    <Transition name="fade">
                      <ErrorMessage name="directMode" class="cui-input-error" />
                    </Transition>

                    <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ currentModeDescription }}</Message>
                  </Field>

                  <div v-if="remoteInfoForm.directMode === 'cloudflare'" class="cui-toggle-switch flex flex-col gap-4">
                    <div class="flex flex-col field-gap">
                      <label for="cloudflareVariant" class="cui-label">{{ $t('remote_access.cloudflare.variant') }}</label>
                      <Select
                        :model-value="cloudflareVariantInput"
                        :options="cloudflareVariants"
                        option-label="label"
                        option-value="value"
                        :loading="isLoading"
                        @update:model-value="(value) => onSelectCloudflareVariant(value as DBCloudflareMode)"
                      />
                      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ currentCloudflareVariantDescription }}</Message>
                    </div>

                    <div v-if="proxyForm" class="flex flex-col field-gap">
                      <label for="tunnelProtocol" class="cui-label">{{ $t('common.field.protocol') }}</label>
                      <Select
                        v-model="tunnelProtocol"
                        input-id="tunnelProtocol"
                        :options="protocolOptions"
                        option-label="label"
                        option-value="value"
                        :disabled="!!lockedBy('cloudflaredProtocol')"
                      />
                      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                        proxyHint('cloudflaredProtocol', 'remote_access.cloudflare.protocol_hint')
                      }}</Message>
                    </div>

                    <Message v-if="remoteInfo?.cloudflareError" severity="error" variant="simple" size="small">
                      {{ remoteInfo.cloudflareError }}
                    </Message>

                    <template v-if="cloudflareVariantInput === 'quick'">
                      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('remote_access.cloudflare.quick_viewers_hint') }}</Message>
                      <div class="flex items-center gap-3">
                        <Button
                          type="button"
                          severity="secondary"
                          :loading="testRunning"
                          class="cui-button-small"
                          :label="$t('common.action.test_connection')"
                          @click="onTestMode('cloudflare')"
                        />
                      </div>
                    </template>

                    <template v-else-if="cloudflareVariantInput === 'token'">
                      <CuiEditGate right="config:write">
                        <div class="flex flex-col gap-4">
                          <div class="flex flex-col field-gap">
                            <label for="cloudflareHostname" class="cui-label">{{ $t('common.field.hostname') }}</label>
                            <InputText
                              id="cloudflareHostname"
                              v-model.trim="cloudflareHostnameInput"
                              :loading="isLoading"
                              type="text"
                              placeholder="nvr.example.com"
                              :maxlength="253"
                            />
                            <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                              $t('remote_access.cloudflare.hostname_hint')
                            }}</Message>
                          </div>

                          <div class="flex flex-col field-gap">
                            <label for="cloudflareToken" class="cui-label">{{ $t('remote_access.cloudflare.tunnel_token') }}</label>
                            <Password
                              id="cloudflareToken"
                              v-model.trim="cloudflareTokenInput"
                              :loading="isLoading"
                              :feedback="false"
                              toggle-mask
                              fluid
                              :placeholder="cloudflareTokenSet ? '••••••••••••' : 'eyJ...'"
                            />
                            <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                              cloudflareTokenSet ? $t('remote_access.cloudflare.tunnel_token_stored_hint') : $t('remote_access.cloudflare.tunnel_token_hint')
                            }}</Message>
                          </div>
                        </div>
                      </CuiEditGate>
                      <div class="flex items-center gap-3">
                        <Button
                          type="button"
                          severity="secondary"
                          :loading="testRunning"
                          :disabled="!canTestCloudflare"
                          class="cui-button-small"
                          :label="$t('common.action.test_connection')"
                          @click="onTestMode('cloudflare')"
                        />
                      </div>
                    </template>

                    <template v-else-if="cloudflareVariantInput === 'managed'">
                      <Transition name="fade" mode="out-in">
                        <div :key="managedState" class="flex flex-col gap-4">
                          <template v-if="managedState === 'idle'">
                            <CuiEditGate right="config:write">
                              <div class="flex flex-col gap-4">
                                <div class="flex flex-col field-gap">
                                  <label for="cloudflareHostnameManaged" class="cui-label">{{ $t('common.field.hostname') }}</label>
                                  <InputText
                                    id="cloudflareHostnameManaged"
                                    v-model.trim="cloudflareHostnameInput"
                                    :loading="isLoading"
                                    type="text"
                                    placeholder="nvr.example.com"
                                    :maxlength="253"
                                  />
                                  <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                                    $t('remote_access.cloudflare.hostname_hint')
                                  }}</Message>
                                </div>

                                <Message v-if="managedStatus?.lastError" severity="error" variant="simple" size="small">
                                  {{ managedStatus.lastError }}
                                </Message>

                                <div class="flex items-center gap-3">
                                  <Button
                                    type="button"
                                    :loading="managedConnectLoading"
                                    :disabled="!canConnectManaged"
                                    class="cui-button-medium"
                                    :label="$t('remote_access.cloudflare.connect')"
                                    @click="onManagedConnect"
                                  />
                                </div>
                              </div>
                            </CuiEditGate>
                          </template>

                          <template v-else-if="managedState === 'awaiting_login'">
                            <div v-if="managedStatus?.loginUrl" class="cf-login-setup">
                              <div class="cf-login-qr">
                                <CuiQRCode :value="managedStatus.loginUrl" :size="160" :logo-size="32" />
                              </div>

                              <div class="flex flex-col gap-4 flex-1 min-w-0">
                                <Message variant="simple" size="small" class="text-primary">
                                  {{
                                    $t('remote_access.cloudflare.authorize_hint', {
                                      hostname: cloudflareHostnameInput,
                                    })
                                  }}
                                </Message>

                                <div class="flex flex-col field-gap">
                                  <label class="cui-label">{{ $t('remote_access.cloudflare.url') }}</label>
                                  <InputGroup>
                                    <InputText :model-value="managedStatus.loginUrl" readonly class="font-mono text-sm" />
                                    <CuiCopyAddon :value="managedStatus.loginUrl" />
                                    <InputGroupAddon>
                                      <Button
                                        v-tooltip="{ value: $t('common.action.open_in_browser') }"
                                        type="button"
                                        severity="secondary"
                                        text
                                        @click="$router.absUrl(managedStatus.loginUrl)"
                                      >
                                        <template #icon>
                                          <OpenIcon />
                                        </template>
                                      </Button>
                                    </InputGroupAddon>
                                  </InputGroup>
                                </div>

                                <div class="flex items-center gap-3">
                                  <ProgressSpinner class="w-[20px] h-[20px] m-0" stroke-width="5" />
                                  <span class="text-sm">{{ $t('remote_access.cloudflare.waiting_for_authorization') }}</span>
                                  <Button
                                    type="button"
                                    severity="secondary"
                                    :loading="managedCancelLoading"
                                    class="cui-button-small ml-auto"
                                    :label="$t('common.action.cancel')"
                                    @click="onManagedCancel"
                                  />
                                </div>
                              </div>
                            </div>

                            <div v-else class="flex items-center gap-3">
                              <ProgressSpinner class="w-[20px] h-[20px] m-0" stroke-width="5" />
                              <span class="text-sm">{{ $t('remote_access.cloudflare.waiting_for_authorization') }}</span>
                              <Button
                                type="button"
                                severity="secondary"
                                :loading="managedCancelLoading"
                                class="cui-button-small ml-auto"
                                :label="$t('common.action.cancel')"
                                @click="onManagedCancel"
                              />
                            </div>
                          </template>

                          <template v-else-if="managedState === 'creating_tunnel' || managedState === 'setting_dns'">
                            <div class="flex items-center gap-3">
                              <ProgressSpinner class="w-[20px] h-[20px] m-0" stroke-width="5" />
                              <span class="text-sm">{{
                                managedState === 'creating_tunnel'
                                  ? $t('remote_access.cloudflare.creating_tunnel')
                                  : $t('remote_access.cloudflare.setting_dns', {
                                      hostname: cloudflareHostnameInput,
                                    })
                              }}</span>
                              <Button
                                type="button"
                                severity="secondary"
                                :loading="managedCancelLoading"
                                class="cui-button-small ml-auto"
                                :label="$t('common.action.cancel')"
                                @click="onManagedCancel"
                              />
                            </div>
                          </template>

                          <template v-else-if="managedState === 'running'">
                            <div class="flex flex-col field-gap">
                              <label class="cui-label">{{ $t('common.field.hostname') }}</label>
                              <InputText readonly :value="`https://${managedStatus?.hostname ?? ''}`" type="text" />
                              <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                                $t('remote_access.cloudflare.hostname_hint')
                              }}</Message>
                            </div>
                            <div v-if="managedStatus?.tunnelId" class="flex flex-col field-gap">
                              <label class="cui-label">{{ $t('remote_access.cloudflare.tunnel_id') }}</label>
                              <InputText readonly :value="managedStatus.tunnelId" type="text" />
                              <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                                $t('remote_access.cloudflare.tunnel_id_hint')
                              }}</Message>
                            </div>

                            <div class="flex items-center gap-3">
                              <Button
                                type="button"
                                severity="secondary"
                                :loading="testRunning"
                                class="cui-button-small"
                                :label="$t('common.action.test_connection')"
                                @click="onTestMode('cloudflare')"
                              />
                              <Button
                                severity="danger"
                                outlined
                                type="button"
                                :loading="managedDisconnectLoading"
                                class="cui-button-small ml-auto"
                                :label="$t('common.action.disconnect')"
                                @click="onManagedDisconnect"
                              />
                              <Button
                                severity="danger"
                                outlined
                                type="button"
                                :loading="managedLogoutLoading"
                                class="cui-button-small"
                                :label="$t('common.action.logout')"
                                @click="onManagedLogout"
                              />
                            </div>
                          </template>
                        </div>
                      </Transition>
                    </template>
                  </div>

                  <div v-else-if="remoteInfoForm.directMode === 'customDomain'" class="cui-toggle-switch flex flex-col gap-4">
                    <CuiEditGate right="config:write">
                      <Field
                        v-slot="{ field, errors }"
                        v-model.trim="customDomainUrlInput"
                        :loading="isLoading"
                        name="customDomain.url"
                        as="div"
                        class="flex flex-col field-gap"
                      >
                        <label for="customDomain.url" class="cui-label">{{ $t('common.field.url') }}</label>
                        <InputText v-bind="field" :invalid="errors.length > 0" :loading="isLoading" type="text" placeholder="https://my.example.com" />

                        <Transition name="fade">
                          <ErrorMessage name="customDomain.url" class="cui-input-error" />
                        </Transition>
                      </Field>
                    </CuiEditGate>

                    <div class="flex items-center gap-3">
                      <Button
                        type="button"
                        severity="secondary"
                        :loading="testRunning"
                        :disabled="!customDomainUrlInput"
                        class="cui-button-small"
                        :label="$t('common.action.test_connection')"
                        @click="onTestMode('customDomain')"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    :loading="isLoading || proxySaving === 'tunnel'"
                    :disabled="!canSaveDirect && !protocolChanged"
                    class="cui-button-medium ml-auto"
                    :label="$t('common.action.save')"
                  />
                </template>
              </div>
            </template>
          </Card>
        </div>
      </Form>

      <Form ref="serverFormRef" class="flex flex-col w-full gap-6" :validation-schema="serverPatchSchema" @submit="patchServerInfo($event as PatchServerInput)">
        <div>
          <span class="card-title">{{ $t('remote_access.network.title') }}</span>
          <Card class="cui-card">
            <template #content>
              <div class="flex flex-col gap-6">
                <span class="text-sm">{{ $t('remote_access.network.description') }}</span>

                <Field v-slot="{ field, errors }" :model-value="serverInfoForm.serverAddresses" name="serverAddresses" as="div" class="flex flex-col field-gap">
                  <label for="serverAddresses" class="cui-label">{{ $t('remote_access.network.server_addresses') }}</label>
                  <InputGroup>
                    <MultiSelect
                      v-bind="field"
                      :model-value="serverInfoForm.serverAddresses"
                      :options="addressOptions"
                      :invalid="errors.length > 0"
                      :loading="isLoading"
                      :max-selected-labels="2"
                      :show-toggle-all="false"
                      show-clear
                      option-label="address"
                      option-value="address"
                      type="text"
                      display="chip"
                      @value-change="(e) => (serverInfoForm!.serverAddresses = e)"
                    />
                  </InputGroup>

                  <Transition name="fade">
                    <ErrorMessage name="serverAddresses" class="cui-input-error" />
                  </Transition>

                  <Message v-if="!errors.length" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                    $t('remote_access.network.server_addresses_hint')
                  }}</Message>
                </Field>

                <CuiEditGate right="config:write">
                  <Field v-slot="{ field, errors }" :model-value="serverInfoForm.localUrl" name="localUrl" as="div" class="flex flex-col field-gap">
                    <label for="localUrl" class="cui-label">{{ $t('remote_access.network.local_address') }}</label>
                    <InputGroup>
                      <InputText
                        v-bind="field"
                        :model-value="serverInfoForm.localUrl"
                        :invalid="errors.length > 0"
                        :loading="isLoading"
                        placeholder="https://camera.home.lan"
                        @value-change="(e) => (serverInfoForm!.localUrl = e)"
                      />
                    </InputGroup>

                    <Transition name="fade">
                      <ErrorMessage name="localUrl" class="cui-input-error" />
                    </Transition>

                    <Message v-if="!errors.length" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                      $t('remote_access.network.local_address_hint')
                    }}</Message>
                  </Field>
                </CuiEditGate>

                <Button type="submit" :loading="isLoading" :disabled="!networkDirty" class="cui-button-medium ml-auto" :label="$t('common.action.save')" />
              </div>
            </template>
          </Card>
        </div>
      </Form>

      <div v-if="proxyForm">
        <span class="card-title">{{ $t('system.proxy.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <CuiEditGate right="config:write">
              <div class="flex flex-col gap-6">
                <span class="text-sm">{{ $t('system.proxy.description') }}</span>

                <div class="flex flex-col field-gap">
                  <label for="trustedProxies" class="cui-label">{{ $t('system.proxy.trusted_proxies') }}</label>
                  <AutoComplete
                    v-model="proxyForm.trustedProxies"
                    input-id="trustedProxies"
                    multiple
                    fluid
                    :typeahead="false"
                    :disabled="!!lockedBy('trustedProxies')"
                    :invalid="!!proxyErrors.trustedProxies"
                    placeholder="10.0.0.5"
                  />
                  <span v-if="proxyErrors.trustedProxies" class="cui-input-error">{{ proxyErrors.trustedProxies }}</span>
                  <Message v-else severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                    proxyHint('trustedProxies', 'system.proxy.trusted_proxies_hint')
                  }}</Message>
                </div>

                <div class="flex flex-col field-gap">
                  <label for="corsOrigins" class="cui-label">{{ $t('system.proxy.allowed_websites') }}</label>
                  <AutoComplete
                    v-model="proxyForm.corsOrigins"
                    input-id="corsOrigins"
                    multiple
                    fluid
                    :typeahead="false"
                    :invalid="!!proxyErrors.corsOrigins"
                    placeholder="https://dashboard.example.com"
                  />
                  <span v-if="proxyErrors.corsOrigins" class="cui-input-error">{{ proxyErrors.corsOrigins }}</span>
                  <Message v-else severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('system.proxy.allowed_websites_hint') }}</Message>
                </div>

                <div class="flex">
                  <Button
                    type="button"
                    class="cui-button-medium ml-auto"
                    :label="$t('common.action.save')"
                    :loading="proxySaving === 'reverseProxy'"
                    :disabled="!proxyDirty.reverseProxy || !!proxySaving"
                    @click="saveReverseProxy"
                  />
                </div>
              </div>
            </CuiEditGate>
          </template>
        </Card>
      </div>

      <div v-if="proxyForm">
        <span class="card-title">{{ $t('system.proxy_sign_in.title') }}</span>
        <Card class="cui-card">
          <template #content>
            <CuiEditGate right="config:write">
              <div class="flex flex-col gap-6">
                <span class="text-sm">{{ $t('system.proxy_sign_in.description') }}</span>

                <CuiToggleRow :label="$t('common.field.enabled')" :hint="proxyHint('proxyAuth', 'system.proxy_sign_in.enabled_hint')" label-for="signInEnabled">
                  <ToggleSwitch v-model="signInEnabled" input-id="signInEnabled" :disabled="!!lockedBy('proxyAuth')" />
                </CuiToggleRow>

                <template v-if="proxyForm.proxyAuth">
                  <div class="flex flex-col sm:flex-row gap-6">
                    <div class="flex flex-col field-gap w-full sm:w-40 shrink-0">
                      <label for="signInPort" class="cui-label">{{ $t('common.field.port') }}</label>
                      <InputNumber
                        v-model="proxyForm.proxyAuth.port"
                        input-id="signInPort"
                        :min="1"
                        :max="65535"
                        :use-grouping="false"
                        :disabled="!!lockedBy('proxyAuth.port')"
                        :invalid="!!proxyErrors['proxyAuth.port']"
                        fluid
                      />
                      <span v-if="proxyErrors['proxyAuth.port']" class="cui-input-error">{{ proxyErrors['proxyAuth.port'] }}</span>
                      <Message v-else severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                        proxyHint('proxyAuth.port', 'system.proxy_sign_in.port_hint')
                      }}</Message>
                    </div>

                    <div class="flex flex-col field-gap flex-1 min-w-0">
                      <label for="signInHeader" class="cui-label">{{ $t('system.proxy_sign_in.header') }}</label>
                      <InputText
                        id="signInHeader"
                        v-model.trim="proxyForm.proxyAuth.header"
                        :disabled="!!lockedBy('proxyAuth.header')"
                        :invalid="!!proxyErrors['proxyAuth.header']"
                        autocomplete="off"
                        class="w-full"
                      />
                      <span v-if="proxyErrors['proxyAuth.header']" class="cui-input-error">{{ proxyErrors['proxyAuth.header'] }}</span>
                      <Message v-else severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                        proxyHint('proxyAuth.header', 'system.proxy_sign_in.header_hint')
                      }}</Message>
                    </div>
                  </div>

                  <div class="flex flex-col field-gap">
                    <label for="signInTrust" class="cui-label">{{ $t('system.proxy_sign_in.addresses') }}</label>
                    <AutoComplete
                      v-model="proxyForm.proxyAuth.trust"
                      input-id="signInTrust"
                      multiple
                      fluid
                      :typeahead="false"
                      :disabled="!!lockedBy('proxyAuth.trust')"
                      :invalid="!!proxyErrors['proxyAuth.trust']"
                      placeholder="10.0.0.5"
                    />
                    <span v-if="proxyErrors['proxyAuth.trust']" class="cui-input-error">{{ proxyErrors['proxyAuth.trust'] }}</span>
                    <Message v-else severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                      proxyHint('proxyAuth.trust', 'system.proxy_sign_in.addresses_hint')
                    }}</Message>
                  </div>

                  <div class="flex flex-col sm:flex-row gap-6">
                    <div class="flex flex-col field-gap flex-1 min-w-0">
                      <label for="signInSecret" class="cui-label">{{ $t('system.proxy_sign_in.secret') }}</label>
                      <InputGroup>
                        <Password
                          v-model="signInSecret"
                          input-id="signInSecret"
                          :feedback="false"
                          :disabled="!!lockedBy('proxyAuth.secret')"
                          :invalid="!!proxyErrors['proxyAuth.secret']"
                          :placeholder="secretStored ? '••••••••' : ''"
                          toggle-mask
                          fluid
                          autocomplete="new-password"
                        />
                        <InputGroupAddon v-if="secretStored && !lockedBy('proxyAuth.secret')">
                          <Button
                            v-tooltip="{ value: $t('common.action.remove') }"
                            type="button"
                            severity="secondary"
                            text
                            :aria-label="$t('common.action.remove')"
                            @click="removeSecret = true"
                          >
                            <template #icon>
                              <i-mdi:delete-outline />
                            </template>
                          </Button>
                        </InputGroupAddon>
                      </InputGroup>
                      <span v-if="proxyErrors['proxyAuth.secret']" class="cui-input-error">{{ proxyErrors['proxyAuth.secret'] }}</span>
                      <Message v-else severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                        proxyHint('proxyAuth.secret', secretStored ? 'system.proxy_sign_in.secret_stored_hint' : 'system.proxy_sign_in.secret_hint')
                      }}</Message>
                    </div>

                    <div class="flex flex-col field-gap flex-1 min-w-0">
                      <label for="signInLogoutUrl" class="cui-label">{{ $t('system.proxy_sign_in.sign_out_page') }}</label>
                      <InputText
                        id="signInLogoutUrl"
                        v-model.trim="proxyForm.proxyAuth.logoutUrl"
                        :disabled="!!lockedBy('proxyAuth.logoutUrl')"
                        :invalid="!!proxyErrors['proxyAuth.logoutUrl']"
                        placeholder="https://auth.example.com/logout"
                        class="w-full"
                      />
                      <span v-if="proxyErrors['proxyAuth.logoutUrl']" class="cui-input-error">{{ proxyErrors['proxyAuth.logoutUrl'] }}</span>
                      <Message v-else severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                        proxyHint('proxyAuth.logoutUrl', 'system.proxy_sign_in.sign_out_page_hint')
                      }}</Message>
                    </div>
                  </div>
                </template>

                <Message v-if="proxyErrors.proxyAuth" severity="error" variant="simple" size="small">{{ proxyErrors.proxyAuth }}</Message>

                <div class="flex">
                  <Button
                    type="button"
                    class="cui-button-medium ml-auto"
                    :label="$t('common.action.save')"
                    :loading="proxySaving === 'signIn'"
                    :disabled="!signInDirty || !!proxySaving"
                    @click="saveSignIn"
                  />
                </div>
              </div>
            </CuiEditGate>
          </template>
        </Card>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { isEqual } from '@camera.ui/common/utils';
import { ErrorMessage, Field, Form } from 'vee-validate';
import LocalIcon from '~icons/boxicons/computer-filled';
import OpenIcon from '~icons/fluent/open16-filled';
import EarthIcon from '~icons/mdi/earth';
import LanIcon from '~icons/mdi/lan';

import { RemoteQuery } from '@/api/routes/remote.js';
import { ServerQuery } from '@/api/routes/server.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { CLOUD_SERVICE_URL, PROXY_SERVICE_HOST } from '@/common/constants.js';
import { deepToRaw } from '@/common/utils.js';
import { isInCloudSession } from '@/connection/index.js';
import { remotePatchSchema } from '@/schemas/remote.schema.js';
import { serverPatchSchema } from '@/schemas/server.schema.js';

import type { ConnectionDetailsProps } from '@/components/CuiDialog/templates/ConnectionDetails/types.js';
import type { PatchRemoteInput } from '@/schemas/remote.schema.js';
import type { PatchServerInput } from '@/schemas/server.schema.js';
import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { DBCloudflareMode, DBRemote, DBRemoteDirectMode, DBServer, SettingsPatchInput, SettingsSections } from '@shared/types';

const ConnectionDetailsDialog = asyncComponent(() => import('@/components/CuiDialog/templates/ConnectionDetails/ConnectionDetails.vue'));

type SignIn = NonNullable<SettingsSections['proxy']['proxyAuth']>;
type SignInPatch = NonNullable<SettingsPatchInput['proxy']>['proxyAuth'];

const serverQuery = new ServerQuery();
const remoteQuery = new RemoteQuery();
const cloudPageUrl = __CAPACITOR__ ? CLOUD_SERVICE_URL : `${CLOUD_SERVICE_URL}/?from=app`;

const dialog = useCuiDialog();
const toast = useCuiToast();
const { t } = useI18n();
const { endpoint, isOnline } = useConnection();
const { isPairing, starting: pairStarting, start: startPairing, cancel: cancelPairing } = useServerPairing();
const {
  settings,
  form: proxyForm,
  errors: proxyErrors,
  saving: proxySaving,
  dirty: proxyDirty,
  changesOf: proxyChanges,
  lockedBy,
  hint: proxyHint,
  save: saveProxy,
} = useSettingsForm('proxy', {
  reverseProxy: ['trustedProxies', 'corsOrigins'],
  signIn: ['proxyAuth'],
  tunnel: ['cloudflaredProtocol'],
});

const { data: serverInfo, isBusy: serverInfoLoading } = serverQuery.getServerInfoQuery();
const { data: remoteInfo, isBusy: remoteInfoLoading } = remoteQuery.getRemoteInfoQuery();
const { data: registrationStatus, isBusy: registrationStatusLoading } = remoteQuery.getRegistrationStatusQuery();
const { data: tunnelStatus, isLoading: tunnelStatusLoading } = remoteQuery.getTunnelStatusQuery(() => registrationStatus.value?.isRegistered ?? false);
const { data: connectionInfo } = remoteQuery.getConnectionInfoQuery();
const { mutateAsync: patchServer, isPending: patchServerLoading } = serverQuery.patchSystemInfoQuery();
const { mutateAsync: patchRemote, isPending: patchRemoteLoading } = remoteQuery.patchRemoteInfoQuery();
const { mutateAsync: unregisterServer, isPending: unregisterLoading } = remoteQuery.unregisterServerQuery();
const { mutateAsync: updateName, isPending: updateNameLoading } = remoteQuery.updateServerNameQuery();
const { mutateAsync: testRemoteMode, isPending: testRunning } = remoteQuery.testRemoteModeMutation();
const { data: managedStatus } = remoteQuery.getCloudflareManagedStatusQuery();
const { mutateAsync: managedConnect, isPending: managedConnectLoading } = remoteQuery.cloudflareManagedConnectMutation();
const { mutateAsync: managedCancel, isPending: managedCancelLoading } = remoteQuery.cloudflareManagedCancelMutation();
const { mutateAsync: managedDisconnect, isPending: managedDisconnectLoading } = remoteQuery.cloudflareManagedDisconnectMutation();
const { mutateAsync: managedLogout, isPending: managedLogoutLoading } = remoteQuery.cloudflareManagedLogoutMutation();

const serverInfoForm = ref<DBServer>();
const remoteInfoForm = ref<DBRemote>();
const serverNameInput = ref('');
const customDomainUrlInput = ref('');
const cloudflareVariantInput = ref<DBCloudflareMode>('quick');
const cloudflareHostnameInput = ref('');
const cloudflareTokenInput = ref('');
const cloudflareTokenSet = ref(false);
const signInSecret = ref('');
const removeSecret = ref(false);

const isLoading = computed(() => {
  return (
    patchServerLoading.value ||
    patchRemoteLoading.value ||
    serverInfoLoading.value ||
    remoteInfoLoading.value ||
    registrationStatusLoading.value ||
    unregisterLoading.value
  );
});

const addressOptions = computed(() => {
  const available = serverInfo.value?.availableAddresses ?? [];
  const missing = (serverInfo.value?.serverAddresses ?? []).filter((address) => !available.some((option) => option.address === address));
  return [...available, ...missing.map((address) => ({ address }))];
});

const directEffective = computed(() => Boolean(remoteInfoForm.value?.enabled || remoteInfoForm.value?.directEnabled));
const directOverride = computed(() => remoteInfo.value?.directOverride ?? { active: false, fallback: false });

const isRegistered = computed(() => registrationStatus.value?.isRegistered ?? false);
const needsReauth = computed(() => registrationStatus.value?.needsReauth ?? false);
const isNameEditable = computed(() => !isLoading.value);

const protocolOptions = computed(() => [
  { value: 'http2', label: 'HTTP/2' },
  { value: 'quic', label: 'QUIC' },
  { value: 'auto', label: t('remote_access.cloudflare.protocol_auto') },
]);

const tunnelProtocol = computed({
  get: () => proxyForm.value?.cloudflaredProtocol || 'http2',
  set: (protocol: string) => {
    proxyForm.value!.cloudflaredProtocol = protocol === 'http2' && !settings.value?.proxy?.cloudflaredProtocol ? '' : protocol;
  },
});

const signInEnabled = computed({
  get: () => !!proxyForm.value?.proxyAuth,
  set: (enabled: boolean) => {
    const saved = settings.value!.proxy!.proxyAuth;
    proxyForm.value!.proxyAuth = enabled ? (saved ? deepToRaw(saved) : newSignIn()) : null;
    signInSecret.value = '';
    removeSecret.value = false;
  },
});

const secretStored = computed(() => !!proxyForm.value?.proxyAuth?.secretSet && !removeSecret.value);
const signInDirty = computed(() => proxyDirty.value.signIn || !!signInSecret.value || removeSecret.value);

const canSaveName = computed(() => {
  if (!isNameEditable.value) return false;
  const name = serverNameInput.value.trim();
  if (!name || name.length > 100) return false;
  return name !== (registrationStatus.value?.serverName ?? '');
});

const networkDirty = computed(() => {
  if (!serverInfo.value || !serverInfoForm.value) return false;
  const savedAddresses = (serverInfo.value.serverAddresses || []).filter(Boolean);
  return !isEqual(serverInfoForm.value.serverAddresses, savedAddresses) || serverInfoForm.value.localUrl !== (serverInfo.value.localUrl ?? '');
});

const protocolChanged = computed(() => remoteInfoForm.value?.directMode === 'cloudflare' && proxyDirty.value.tunnel);

const canSaveDirect = computed(() => {
  if (!remoteInfoForm.value) return false;
  if (remoteInfoForm.value.directMode === 'customDomain') {
    const trimmed = customDomainUrlInput.value.trim();
    if (!trimmed) return false;
    try {
      new URL(trimmed);
    } catch {
      return false;
    }
    return trimmed !== (remoteInfo.value?.remoteSettings.customDomain.url ?? '');
  }
  if (remoteInfoForm.value.directMode === 'cloudflare') {
    const stored = remoteInfo.value?.remoteSettings.cloudflare;
    const directModeChanged = remoteInfo.value?.remoteSettings.directMode !== 'cloudflare';
    const variant = cloudflareVariantInput.value;

    if (variant === 'quick') {
      return directModeChanged || stored?.mode !== 'quick';
    }
    const hostname = cloudflareHostnameInput.value.trim();
    if (!hostname || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(hostname)) return false;
    if (variant === 'token') {
      const token = cloudflareTokenInput.value.trim();
      if (!token && !cloudflareTokenSet.value) return false;
      const tokenChanged = token.length > 0;
      return directModeChanged || stored?.mode !== 'token' || stored?.hostname !== hostname || tokenChanged;
    }
    if (variant === 'managed') {
      return directModeChanged || stored?.mode !== 'managed' || stored?.hostname !== hostname;
    }
    return false;
  }
  return remoteInfoForm.value.directMode !== remoteInfo.value?.remoteSettings.directMode;
});

const directModes = computed<{ value: DBRemoteDirectMode; label: string; description: string }[]>(() => [
  {
    value: 'cloudflare',
    label: t('remote_access.direct.through_cloudflare'),
    description: t('remote_access.direct.through_cloudflare_hint'),
  },
  {
    value: 'customDomain',
    label: t('remote_access.direct.own_domain'),
    description: t('remote_access.direct.own_domain_hint'),
  },
]);

const currentModeDescription = computed(() => {
  return directModes.value.find((m) => m.value === remoteInfoForm.value?.directMode)?.description ?? '';
});

const cloudflareVariants = computed<{ value: DBCloudflareMode; label: string; description: string }[]>(() => [
  {
    value: 'quick',
    label: t('remote_access.cloudflare.quick'),
    description: t('remote_access.cloudflare.quick_hint'),
  },
  {
    value: 'token',
    label: t('remote_access.cloudflare.token'),
    description: t('remote_access.cloudflare.token_hint'),
  },
  {
    value: 'managed',
    label: t('remote_access.cloudflare.managed'),
    description: t('remote_access.cloudflare.managed_hint'),
  },
]);

const currentCloudflareVariantDescription = computed(() => {
  return cloudflareVariants.value.find((v) => v.value === cloudflareVariantInput.value)?.description ?? '';
});

const canTestCloudflare = computed(() => {
  if (cloudflareVariantInput.value === 'quick') return true;
  const stored = remoteInfo.value?.remoteSettings.cloudflare;
  return stored?.mode === cloudflareVariantInput.value && !!stored?.hostname;
});

const managedState = computed(() => managedStatus.value?.state ?? 'idle');

const canConnectManaged = computed(() => {
  if (managedState.value !== 'idle') return false;
  const hostname = cloudflareHostnameInput.value.trim();
  return !!hostname && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(hostname);
});

const connectionTypeLabel = computed(() => {
  const type = connectionInfo.value?.currentConnection.type ?? 'lan';
  return t(`remote_access.connection_type.${type}`);
});

const connectionIcon = computed(() => {
  const type = connectionInfo.value?.currentConnection.type;
  if (type === 'external') return EarthIcon;
  if (type === 'local') return LocalIcon;
  return LanIcon;
});

const connectionIconColor = computed(() => {
  const type = connectionInfo.value?.currentConnection.type;
  if (type === 'external') return 'text-info';
  if (type === 'local') return 'text-primary';
  return 'text-success';
});

function openConnectionDetails(): void {
  dialog.openComponentDialog<ConnectionDetailsProps>(ConnectionDetailsDialog, {
    data: {
      title: t('servers.attempt.title'),
      confirmText: t('servers.attempt.copy'),
      cancelText: t('common.action.close'),
      contentProps: {
        currentType: connectionTypeLabel,
        currentAddress: computed(() => connectionInfo.value?.currentConnection.address ?? ''),
      },
    },
  });
}

async function onUpdateServerName() {
  const name = serverNameInput.value.trim();
  if (!name) return;
  try {
    await updateName(name);
  } catch {}
}

function openUnregisterServerDialog() {
  dialog.openTextDialog({
    data: {
      title: t('remote_access.cloud.unregister_server'),
      confirmText: t('remote_access.cloud.unregister'),
      contentText: t('remote_access.cloud.unregister_confirm'),
      loading: isLoading,
    },
    onConfirm: async () => {
      try {
        await unregisterServer();
      } catch {}
    },
  });
}

function finishPairing(firstPairing: boolean) {
  if (firstPairing && remoteInfo.value?.remoteSettings.enabled === false) {
    onToggleCloud(true, true);
  }
}

async function onStartPairing() {
  const firstPairing = !isRegistered.value;
  try {
    const desiredName = serverNameInput.value.trim();
    if (desiredName && desiredName !== (registrationStatus.value?.serverName ?? '')) {
      try {
        await updateName(desiredName);
      } catch {
        // the cloud still gets the name via pollPairing
      }
    }
    await startPairing(desiredName || undefined, () => finishPairing(firstPairing));
  } catch (err: any) {
    toast.add({ severity: 'error', detail: err, life: 3000 });
  }
}

function onToggleCloud(enabled: boolean, afterPairing = false) {
  const isRemoteSession = window.location.host === PROXY_SERVICE_HOST || (__CAPACITOR__ && isInCloudSession());

  let messageKey: InterfaceKey;
  if (afterPairing) {
    messageKey = 'remote_access.cloud.enable_after_pairing_confirm';
  } else if (enabled) {
    messageKey = 'remote_access.cloud.enable_confirm';
  } else if (isRemoteSession) {
    messageKey = 'remote_access.cloud.disable_remote_confirm';
  } else {
    messageKey = 'remote_access.cloud.disable_local_confirm';
  }

  dialog.openTextDialog({
    data: {
      title: t('common.message.confirm'),
      contentText: t(messageKey),
      confirmText: t(enabled ? 'common.action.enable' : 'common.action.disable'),
      loading: isLoading,
      confirmButtonProps: enabled ? undefined : { severity: 'danger' },
    },
    onConfirm: async () => {
      try {
        const patch: PatchRemoteInput = enabled ? { enabled: true } : { enabled: false };
        await patchRemote(patch);
      } catch {
        if (remoteInfoForm.value) remoteInfoForm.value.enabled = !enabled;
      }
    },
    onCancel: () => {
      if (remoteInfoForm.value) remoteInfoForm.value.enabled = !enabled;
    },
  });
}

function onToggleDirect(enabled: boolean) {
  patchRemote({ directEnabled: enabled }).catch(() => {
    if (remoteInfoForm.value) remoteInfoForm.value.directEnabled = !enabled;
  });
}

function onSelectMode(mode: DBRemoteDirectMode) {
  if (!remoteInfoForm.value) return;
  remoteInfoForm.value.directMode = mode;
}

function onSelectCloudflareVariant(variant: DBCloudflareMode) {
  cloudflareVariantInput.value = variant;
}

async function onManagedConnect() {
  const hostname = cloudflareHostnameInput.value.trim();
  if (!hostname) return;
  try {
    await patchRemote({ directMode: 'cloudflare', cloudflare: { mode: 'managed', hostname } });
    await managedConnect(hostname);
  } catch {}
}

async function onManagedCancel() {
  try {
    await managedCancel();
  } catch {}
}

async function onManagedDisconnect() {
  try {
    await managedDisconnect();
  } catch {}
}

async function onManagedLogout() {
  try {
    await managedLogout();
  } catch {}
}

async function onTestMode(mode: DBRemoteDirectMode) {
  try {
    const result = await testRemoteMode(mode);
    if (result.ok) {
      toast.add({ severity: 'success', detail: t('remote_access.connection.test_succeeded'), life: 3000 });
    } else {
      toast.add({ severity: 'error', detail: t('remote_access.connection.test_failed', { message: result.message ?? '' }), life: 5000 });
    }
  } catch (error: any) {
    toast.add({ severity: 'error', detail: t('remote_access.connection.test_failed', { message: error?.message ?? '' }), life: 5000 });
  }
}

async function onPatchRemote(values: PatchRemoteInput) {
  const patch: PatchRemoteInput = { directMode: values.directMode };
  if (values.directMode === 'customDomain') {
    patch.customDomain = { url: customDomainUrlInput.value.trim() };
  } else if (values.directMode === 'cloudflare') {
    const variant = cloudflareVariantInput.value;
    if (variant === 'quick') {
      patch.cloudflare = { mode: 'quick', hostname: null, token: null };
    } else if (variant === 'token') {
      const token = cloudflareTokenInput.value.trim();
      patch.cloudflare = {
        mode: 'token',
        hostname: cloudflareHostnameInput.value.trim(),
        ...(token ? { token } : {}),
      };
    } else if (variant === 'managed') {
      patch.cloudflare = {
        mode: 'managed',
        hostname: cloudflareHostnameInput.value.trim(),
        token: null,
      };
    }
  }
  // the protocol first, a tunnel the remote save starts then comes up with it
  if (protocolChanged.value) await saveTunnelProtocol();
  if (!canSaveDirect.value) return;
  try {
    await patchRemote(patch);
  } catch {}
}

function newSignIn(): SignIn {
  // the port stays empty until the user picks one, the server asks for it
  return { port: null as unknown as number, header: 'remote-user', trust: [], logoutUrl: '', secretSet: false };
}

function signInPatch(): SignInPatch {
  const { proxyAuth } = proxyChanges('signIn');
  if (proxyAuth === null) return null;
  const changes = Object.fromEntries(Object.entries(proxyAuth ?? {}).filter(([key]) => key !== 'secretSet'));
  const secret = signInSecret.value || (removeSecret.value ? '' : undefined);
  return { ...changes, ...(secret === undefined ? {} : { secret }) };
}

function saveReverseProxy(): void {
  const { trustedProxies, corsOrigins } = proxyChanges('reverseProxy');
  saveProxy('reverseProxy', { trustedProxies, corsOrigins });
}

async function saveSignIn(): Promise<void> {
  if (!(await saveProxy('signIn', { proxyAuth: signInPatch() }))) return;
  signInSecret.value = '';
  removeSecret.value = false;
}

async function saveTunnelProtocol(): Promise<void> {
  const { cloudflaredProtocol } = proxyChanges('tunnel');
  await saveProxy('tunnel', { cloudflaredProtocol: cloudflaredProtocol as NonNullable<SettingsPatchInput['proxy']>['cloudflaredProtocol'] });
}

async function patchServerInfo(values: PatchServerInput) {
  try {
    await patchServer(values);
  } catch {}
}

watch(
  () => registrationStatus.value?.serverName,
  (name) => {
    if (name) {
      serverNameInput.value = name;
    }
  },
  { immediate: true },
);

watch(isRegistered, (registered) => {
  if (registered && isPairing.value) {
    cancelPairing();
    finishPairing(true);
  }
});

watch([isOnline, endpoint], ([online]) => {
  if (online) {
    remoteQuery.queryClient.refetchQueries({ queryKey: ['remote', 'connection-info'], exact: true });
  }
});

watch(
  serverInfo,
  (info) => {
    if (info) {
      const serverInfoRaw = deepToRaw(info);
      serverInfoForm.value = {
        ...serverInfoRaw,
        serverAddresses: (serverInfoRaw.serverAddresses || []).filter(Boolean),
        localUrl: serverInfoRaw.localUrl ?? '',
      };
    }
  },
  { deep: true, immediate: true },
);

watch(
  remoteInfo,
  (info) => {
    if (info) {
      const remoteInfoRaw = deepToRaw(info);
      remoteInfoForm.value = { ...remoteInfoRaw.remoteSettings };
      customDomainUrlInput.value = remoteInfoRaw.remoteSettings.customDomain.url ?? '';
      const cf = remoteInfoRaw.remoteSettings.cloudflare;
      cloudflareVariantInput.value = cf?.mode ?? 'quick';
      cloudflareHostnameInput.value = cf?.hostname ?? '';
      cloudflareTokenInput.value = '';
      cloudflareTokenSet.value = remoteInfoRaw.cloudflareTokenSet ?? false;
    }
  },
  { deep: true, immediate: true },
);

onBeforeUnmount(() => {
  cancelPairing();
});
</script>

<style scoped>
.cf-login-setup {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

@media (min-width: 768px) {
  .cf-login-setup {
    flex-direction: row;
    align-items: flex-start;
    gap: 2rem;
  }
}

.cf-login-qr {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
}
</style>
