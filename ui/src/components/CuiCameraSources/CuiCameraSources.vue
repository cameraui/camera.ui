<template>
  <div class="flex flex-col gap-6">
    <template v-for="(source, i) in sources" :key="source._id">
      <Divider v-if="i > 0" class="my-0" />

      <div class="flex flex-col gap-6">
        <div v-if="sources.length > 1" class="flex items-center justify-between gap-4 -my-2">
          <span class="text-sm font-semibold">{{ $t('components.dialog.components.new_camera.source_number', { number: i + 1 }) }}</span>
          <Button v-tooltip.top="$t('components.form.button.remove_source')" type="button" severity="danger" text rounded :disabled="busy" @click="removeSource(i)">
            <template #icon><i-mdi:delete-outline /></template>
          </Button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-6">
          <Field v-slot="{ errors }" :model-value="source.role" :name="`sources[${i}].role`" as="div" class="flex flex-col field-gap">
            <label :for="`sources[${i}].role`" class="cui-label">{{ $t('components.form.label.source_role') }}</label>
            <InputGroup>
              <Select
                :model-value="source.role"
                :options="roleOptions.filter((option) => !sources.some((s) => s.role === option.value && s._id !== source._id))"
                option-label="label"
                option-value="value"
                :invalid="errors.length > 0"
                :loading="busy"
                @value-change="(e) => setRole(source, e)"
              />
            </InputGroup>
            <Transition name="fade">
              <ErrorMessage :name="`sources[${i}].role`" class="cui-input-error" />
            </Transition>
            <Message v-if="!errors.length" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
              $t('components.dialog.components.new_camera.source_role_hint')
            }}</Message>
          </Field>

          <Field v-slot="{ field, errors }" v-model.trim="source.name" :name="`sources[${i}].name`" as="div" class="flex flex-col field-gap">
            <label :for="`sources[${i}].name`" class="cui-label">{{ $t('components.form.label.source_name') }}</label>
            <InputGroup>
              <InputText v-bind="field" :invalid="errors.length > 0" :loading="busy" type="text" />
            </InputGroup>
            <Transition name="fade">
              <ErrorMessage :name="`sources[${i}].name`" class="cui-input-error" />
            </Transition>
            <Message v-if="!errors.length" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
              $t('components.dialog.components.new_camera.source_name_hint')
            }}</Message>
          </Field>
        </div>

        <div class="flex flex-col field-gap">
          <label :for="`sources[${i}].urls[]`" class="cui-label">{{ $t('components.form.label.url') }}</label>
          <div class="flex flex-col gap-3">
            <template v-for="(url, i2) in source.urls" :key="i2">
              <InputGroup v-if="isGeneratedUrl(url)">
                <InputText :model-value="url" readonly :loading="busy" type="text" />
              </InputGroup>

              <Field v-else v-slot="{ errors }" :model-value="url" :name="`sources[${i}].urls[${i2}]`" as="div" class="flex flex-col field-gap w-full">
                <InputGroup>
                  <InputText
                    :model-value="url"
                    :invalid="errors.length > 0"
                    :loading="busy"
                    type="text"
                    :placeholder="URL_PLACEHOLDER"
                    class="min-w-0"
                    @update:model-value="(value) => setUrl(i, i2, value ?? '')"
                  />
                  <InputGroupAddon>
                    <Button
                      v-tooltip.top="$t('components.dialog.components.new_camera.protocol_info')"
                      type="button"
                      severity="secondary"
                      text
                      :disabled="busy || !hasProtocolHelp(url)"
                      @click="openProtocolHelp(url)"
                    >
                      <template #icon><i-mdi:information-outline /></template>
                    </Button>
                  </InputGroupAddon>
                  <InputGroupAddon>
                    <Button
                      v-tooltip.top="$t('components.dialog.components.new_camera.test_source')"
                      type="button"
                      severity="secondary"
                      text
                      :disabled="busy || !detectProtocol(url)"
                      @click="testSource(url)"
                    >
                      <template #icon><i-material-symbols:camera-outline-rounded /></template>
                    </Button>
                  </InputGroupAddon>
                  <InputGroupAddon v-if="source.urls.length > 1">
                    <Button
                      v-tooltip.top="$t('components.dialog.components.new_camera.remove_url')"
                      type="button"
                      severity="danger"
                      text
                      :disabled="busy"
                      @click="deleteUrl(i, i2)"
                    >
                      <template #icon><i-mdi:close /></template>
                    </Button>
                  </InputGroupAddon>
                  <InputGroupAddon v-if="i2 === source.urls.length - 1">
                    <Button v-tooltip.top="$t('components.form.hint.source_urls')" type="button" severity="secondary" text :disabled="busy" @click="addUrl(i)">
                      <template #icon><i-mdi:plus /></template>
                    </Button>
                  </InputGroupAddon>
                </InputGroup>

                <Transition name="fade">
                  <ErrorMessage :name="`sources[${i}].urls[${i2}]`" class="cui-input-error" />
                </Transition>

                <Message v-if="!errors.length" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                  detectProtocol(url) ? $t('components.form.hint.source_detected_protocol', { protocol: detectProtocol(url) }) : $t('components.form.hint.source_url')
                }}</Message>
              </Field>
            </template>
          </div>
          <Message v-if="isManagedSource(source)" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
            $t('views.devices.managed_source_hint')
          }}</Message>
        </div>

        <div v-if="source.role !== 'snapshot'" class="flex flex-col gap-2">
          <Field v-slot="{ errors }" :model-value="source.muted" :value="true" :unchecked-value="false" type="checkbox" :name="`sources[${i}].muted`">
            <CuiToggleRow
              :label="$t('components.form.label.source_audio')"
              :hint="$t('components.form.hint.source_audio')"
              :label-for="`sources[${i}].muted`"
              :error-name="`sources[${i}].muted`"
            >
              <ToggleSwitch
                :model-value="!source.muted"
                :input-id="`sources[${i}].muted`"
                :invalid="errors.length > 0"
                :loading="busy"
                @value-change="(e) => (source.muted = !e)"
              />
            </CuiToggleRow>
          </Field>

          <Field
            v-if="sources.length > 1"
            v-slot="{ field, errors }"
            :model-value="source.useForSnapshot"
            :value="true"
            :unchecked-value="false"
            type="checkbox"
            :name="`sources[${i}].useForSnapshot`"
          >
            <CuiToggleRow
              :label="$t('components.form.label.use_for_snapshot')"
              :hint="$t('components.form.hint.use_for_snapshot')"
              :label-for="`sources[${i}].useForSnapshot`"
              :error-name="`sources[${i}].useForSnapshot`"
            >
              <ToggleSwitch
                :model-value="source.useForSnapshot"
                v-bind="field"
                :invalid="errors.length > 0"
                :loading="busy"
                :disabled="sources.some((s) => (s.useForSnapshot || s.role === 'snapshot') && s._id !== source._id)"
                @value-change="(e) => (source.useForSnapshot = e)"
              />
            </CuiToggleRow>
          </Field>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ErrorMessage, Field } from 'vee-validate';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { labeledOptions, SOURCE_ROLE_KEYS } from '@/common/cameraOptions.js';
import { detectProtocol, isGeneratedUrl, normalizeSource } from '@/common/cameraSources.js';
import { randomLetter } from '@/common/utils.js';
import { NEW_SOURCE_ROLES } from './types.js';

import type { Go2RtcModel } from '@/common/cameraSources.js';
import type { CameraRole } from '@camera.ui/sdk';
import type { CuiCameraSourcesProps } from './types.js';

const camerasQuery = new CamerasQuery();

const props = withDefaults(defineProps<CuiCameraSourcesProps>(), {
  keepReady: true,
});

const dialog = useCuiDialog();
const { t } = useI18n();

const { mutateAsync: previewCamera, isPending: previewLoading } = camerasQuery.previewCameraQuery();

const protocolHelpFiles = import.meta.glob('../../markdowns/*.md', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

const URL_PLACEHOLDER = 'rtsp://user:pass@192.168.1.50:554/stream';

const roleOptions = computed(() => labeledOptions(SOURCE_ROLE_KEYS, t));

const busy = computed(() => props.isLoading || previewLoading.value);

function isManagedSource(source: Go2RtcModel): boolean {
  return source.urls.some(isGeneratedUrl);
}

function protocolHelp(url: string): string | undefined {
  const protocol = detectProtocol(url);
  if (!protocol) return undefined;
  const key = protocol.replace(/[:/]+$/, '');
  return protocolHelpFiles[`../../markdowns/${key}.md`];
}

function hasProtocolHelp(url: string): boolean {
  return !!protocolHelp(url);
}

/* eslint-disable vue/no-mutating-props -- sources is the parent dialog's reactive array; this component owns its row/source mutations */
function addUrl(i: number): void {
  props.sources[i].urls.push('');
}

function deleteUrl(i: number, i2: number): void {
  props.sources[i].urls.splice(i2, 1);
}

function setUrl(i: number, i2: number, value: string): void {
  props.sources[i].urls[i2] = value;
}

function setRole(source: Go2RtcModel, role: CameraRole): void {
  if (!source.name || source.name === SOURCE_ROLE_KEYS[source.role]?.sourceName) source.name = SOURCE_ROLE_KEYS[role].sourceName;
  source.role = role;
  if (role === 'snapshot') {
    source.useForSnapshot = false;
    source.hotMode = false;
    source.preload = false;
  }
}

function newSource(): void {
  const role = NEW_SOURCE_ROLES.find((item) => !props.sources.some((source) => source.role === item));
  const stream = role !== 'snapshot' && props.keepReady;
  props.sources.push({
    _id: randomLetter(8),
    name: role ? SOURCE_ROLE_KEYS[role].sourceName : '',
    role: role ?? (null as any),
    urls: [''],
    useForSnapshot: false,
    hotMode: stream,
    preload: stream,
    muted: false,
  });
}

function removeSource(i: number): void {
  props.sources.splice(i, 1);
}
/* eslint-enable vue/no-mutating-props */

function openProtocolHelp(url: string): void {
  const md = protocolHelp(url);
  if (!md) return;

  dialog.openTextDialog({
    data: {
      title: t('components.dialog.title.information'),
      hideConfirmButton: true,
      contentText: md,
      markdown: true,
    },
  });
}

async function testSource(url: string): Promise<void> {
  const normalized = normalizeSource(url);
  if (!normalized) return;

  try {
    const previewBuffer = await previewCamera({ cameraData: { url: normalized } });

    dialog.openImageDialog({
      data: {
        title: t('components.dialog.title.preview'),
        src: `data:image/jpeg;base64,${previewBuffer}`,
        hideConfirmButton: true,
      },
    });
  } catch {}
}

defineExpose({
  newSource,
});
</script>

<style scoped></style>
