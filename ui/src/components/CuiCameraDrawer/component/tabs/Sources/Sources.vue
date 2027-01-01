<template>
  <Accordion v-model:value="opened" multiple class="p-4">
    <AccordionPanel v-for="(source, i) in cameraForm.sources" :key="i" :value="i">
      <AccordionHeader :class="i === 0 ? 'px-0 pt-0' : 'px-0'">
        <div class="flex items-center gap-3 w-full min-w-0 mr-3">
          <div class="flex flex-col min-w-0 text-left" :class="{ 'opacity-60': !isActiveSource(source) }">
            <span class="text-color font-normal truncate">{{ roleLabel(source) }}</span>
            <span v-if="source.name" class="text-xs text-muted-color font-normal truncate">{{ getSourceName(source) }}</span>
          </div>
          <span class="flex items-center gap-1.5 ml-auto shrink-0 text-xs text-muted-color font-normal">
            <span class="w-2 h-2 rounded-full shrink-0" :class="stateOf(source).dot" />
            {{ $t(stateOf(source).label) }}
          </span>
        </div>
      </AccordionHeader>
      <AccordionContent :pt="{ content: { class: 'px-0' } }">
        <div class="flex flex-col gap-6">
          <Message v-if="source.unavailable" severity="secondary" size="small">{{ $t('cameras.source.not_offered_hint') }}</Message>

          <CameraSource v-if="isRunning(source)" :camera-id="camera._id" :camera-name="camera.name" :source="source" :loading />

          <Field
            v-if="isSavedSource(source)"
            v-slot="{ errors }"
            :model-value="source.disabled"
            :value="true"
            :unchecked-value="false"
            type="checkbox"
            :name="`sources[${i}].disabled`"
          >
            <CuiToggleRow
              :label="$t('cameras.source.use')"
              :hint="$t(isLastInUse(source) ? 'common.validation.source_main_on' : 'cameras.source.use_hint')"
              :label-for="`sources[${i}].disabled`"
              :error-name="`sources[${i}].disabled`"
            >
              <ToggleSwitch
                :model-value="!source.disabled"
                :input-id="`sources[${i}].disabled`"
                :invalid="errors.length > 0"
                :loading
                :disabled="isLastInUse(source)"
                @value-change="(e) => (source.disabled = !e)"
              />
            </CuiToggleRow>
          </Field>

          <Field v-slot="{ errors }" :model-value="source.role" :name="`sources[${i}].role`" as="div" class="flex flex-col field-gap">
            <label :for="`sources[${i}].role`" class="cui-label">{{ $t('cameras.source.role') }}</label>
            <InputGroup>
              <Select
                :model-value="source.role"
                :options="roleOptions.filter((option) => !cameraForm.sources.some((s) => s.role === option.value && s !== source))"
                option-label="label"
                option-value="value"
                :invalid="errors.length > 0"
                :loading
                @value-change="(e) => setSourceRole(source, e, !isSavedSource(source))"
              />
            </InputGroup>

            <Transition name="fade">
              <ErrorMessage :name="`sources[${i}].role`" class="cui-input-error" />
            </Transition>

            <Message v-if="!errors.length" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('cameras.add.source_role_hint') }}</Message>
          </Field>

          <Field v-if="isSavedSource(source)" :model-value="source.name" :name="`sources[${i}].name`" type="hidden" />
          <Field v-else v-slot="{ field, errors }" v-model.trim="source.name" :name="`sources[${i}].name`" as="div" class="flex flex-col field-gap">
            <label :for="`sources[${i}].name`" class="cui-label">{{ $t('cameras.source.name') }}</label>
            <InputGroup>
              <InputText v-bind="field" :invalid="errors.length > 0" :loading type="text" />
            </InputGroup>

            <Transition name="fade">
              <ErrorMessage :name="`sources[${i}].name`" class="cui-input-error" />
            </Transition>

            <Message v-if="!errors.length" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('cameras.source.name_hint') }}</Message>
          </Field>

          <div class="flex flex-col field-gap">
            <span class="cui-label">{{ $t('cameras.source.urls') }}</span>
            <div class="flex flex-col gap-2">
              <Field
                v-for="(_url, i2) in source.urls"
                :key="i2"
                v-slot="{ field, errors }"
                v-model.trim="source.urls[i2]"
                :name="`sources[${i}].urls[${i2}]`"
                as="div"
                class="flex flex-col field-gap"
              >
                <InputGroup>
                  <InputText v-bind="field" :invalid="errors.length > 0" :loading type="text" class="min-w-0" />
                  <InputGroupAddon v-if="source.urls.length > 1">
                    <Button v-tooltip.top="$t('cameras.source.remove_url')" type="button" text severity="secondary" :loading @click="source.urls.splice(i2, 1)">
                      <template #icon><i-mdi:close /></template>
                    </Button>
                  </InputGroupAddon>
                  <InputGroupAddon v-if="i2 === source.urls.length - 1">
                    <Button v-tooltip.top="$t('cameras.source.add_url')" type="button" text severity="secondary" :loading @click="source.urls.push('')">
                      <template #icon><i-mdi:plus /></template>
                    </Button>
                  </InputGroupAddon>
                </InputGroup>

                <Transition name="fade">
                  <ErrorMessage :name="`sources[${i}].urls[${i2}]`" class="cui-input-error" />
                </Transition>
              </Field>
            </div>
            <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('cameras.source.urls_hint') }}</Message>
          </div>

          <template v-if="source.role !== 'snapshot'">
            <div class="flex flex-col gap-2">
              <Field
                v-if="cameraForm.sources.length > 1"
                v-slot="{ field, errors }"
                :model-value="source.useForSnapshot"
                :value="true"
                :unchecked-value="false"
                type="checkbox"
                :name="`sources[${i}].useForSnapshot`"
              >
                <CuiToggleRow
                  :label="$t('cameras.source.use_for_snapshot')"
                  :hint="$t('cameras.source.use_for_snapshot_hint')"
                  :label-for="`sources[${i}].useForSnapshot`"
                  :error-name="`sources[${i}].useForSnapshot`"
                >
                  <ToggleSwitch
                    :model-value="source.useForSnapshot"
                    v-bind="field"
                    :invalid="errors.length > 0"
                    :loading
                    :disabled="cameraForm.sources.some((s) => (s.useForSnapshot || s.role === 'snapshot') && s !== source)"
                    @value-change="(e) => (source.useForSnapshot = e)"
                  />
                </CuiToggleRow>
              </Field>

              <Field v-slot="{ errors }" :model-value="source.muted" :value="true" :unchecked-value="false" type="checkbox" :name="`sources[${i}].muted`">
                <CuiToggleRow
                  :label="$t('cameras.source.audio_track')"
                  :hint="$t('cameras.source.audio_track_hint')"
                  :label-for="`sources[${i}].muted`"
                  :error-name="`sources[${i}].muted`"
                >
                  <ToggleSwitch
                    :model-value="!source.muted"
                    :input-id="`sources[${i}].muted`"
                    :invalid="errors.length > 0"
                    :loading
                    @value-change="(e) => (source.muted = !e)"
                  />
                </CuiToggleRow>
              </Field>

              <Field
                v-slot="{ errors }"
                :model-value="source.backchannelDisabled"
                :value="true"
                :unchecked-value="false"
                type="checkbox"
                :name="`sources[${i}].backchannelDisabled`"
              >
                <CuiToggleRow
                  :label="$t('cameras.source.two_way_audio')"
                  :hint="$t('cameras.source.two_way_audio_hint')"
                  :label-for="`sources[${i}].backchannelDisabled`"
                  :error-name="`sources[${i}].backchannelDisabled`"
                >
                  <ToggleSwitch
                    :model-value="!source.backchannelDisabled"
                    :input-id="`sources[${i}].backchannelDisabled`"
                    :invalid="errors.length > 0"
                    :loading
                    @value-change="(e) => (source.backchannelDisabled = !e)"
                  />
                </CuiToggleRow>
              </Field>
            </div>

            <Field v-slot="{ errors }" :model-value="getChildSourceValue(i)" :name="`sources[${i}].childSourceId`" as="div" class="flex flex-col field-gap">
              <label :for="`sources[${i}].childSourceId`" class="cui-label">{{ $t('cameras.source.pip_source') }}</label>
              <InputGroup>
                <Select
                  :model-value="getChildSourceValue(i)"
                  :options="getChildSourceOptions(i)"
                  option-label="label"
                  option-value="value"
                  option-group-label="label"
                  option-group-children="items"
                  :invalid="errors.length > 0"
                  :loading
                  :placeholder="$t('cameras.source.pip_none')"
                  :show-clear="!suggestedPip"
                  @value-change="(e) => setChildSource(i, e)"
                />
              </InputGroup>

              <Transition name="fade">
                <ErrorMessage :name="`sources[${i}].childSourceId`" class="cui-input-error" />
              </Transition>

              <Message v-if="!errors.length" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                $t('cameras.source.pip_source_hint')
              }}</Message>
            </Field>

            <Accordion>
              <AccordionPanel value="connection" class="border-none">
                <AccordionHeader class="p-0">
                  <span class="cui-label">{{ $t('common.section.connection') }}</span>
                </AccordionHeader>
                <AccordionContent :pt="{ content: { class: 'px-0 pb-0 pt-3' } }">
                  <div class="flex flex-col gap-6">
                    <div class="flex flex-col gap-2">
                      <Field
                        v-slot="{ field, errors }"
                        :model-value="source.hotMode"
                        :value="true"
                        :unchecked-value="false"
                        type="checkbox"
                        :name="`sources[${i}].hotMode`"
                      >
                        <CuiToggleRow
                          :label="$t('cameras.source.hot_mode')"
                          :hint="$t('cameras.source.hot_mode_hint')"
                          :label-for="`sources[${i}].hotMode`"
                          :error-name="`sources[${i}].hotMode`"
                        >
                          <ToggleSwitch :model-value="source.hotMode" v-bind="field" :invalid="errors.length > 0" :loading @value-change="(e) => (source.hotMode = e)" />
                        </CuiToggleRow>
                      </Field>

                      <Field
                        v-slot="{ field, errors }"
                        :model-value="source.preload"
                        :value="true"
                        :unchecked-value="false"
                        type="checkbox"
                        :name="`sources[${i}].preload`"
                      >
                        <CuiToggleRow
                          :label="$t('cameras.source.preload')"
                          :hint="$t('cameras.source.preload_hint')"
                          :label-for="`sources[${i}].preload`"
                          :error-name="`sources[${i}].preload`"
                        >
                          <ToggleSwitch :model-value="source.preload" v-bind="field" :invalid="errors.length > 0" :loading @value-change="(e) => (source.preload = e)" />
                        </CuiToggleRow>
                      </Field>
                    </div>

                    <Field v-slot="{ errors }" :model-value="source.timeout" :name="`sources[${i}].timeout`" as="div" class="flex flex-col field-gap">
                      <label :for="`sources[${i}].timeout`" class="cui-label">{{ $t('cameras.source.stream_timeout') }}</label>
                      <InputGroup>
                        <CuiNumberStepper
                          :model-value="source.timeout"
                          :invalid="errors.length > 0"
                          :loading
                          :min="5"
                          :max="120"
                          :use-grouping="false"
                          suffix=" s"
                          :placeholder="String(source.urls.some(isGeneratedUrl) ? 60 : 5)"
                          @value-change="(e) => (source.timeout = e ?? undefined)"
                          @input="(e) => (source.timeout = (e.value as any) ?? undefined)"
                        />
                      </InputGroup>

                      <Transition name="fade">
                        <ErrorMessage :name="`sources[${i}].timeout`" class="cui-input-error" />
                      </Transition>

                      <Message v-if="!errors.length" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                        $t('cameras.source.stream_timeout_hint')
                      }}</Message>
                    </Field>

                    <Field v-slot="{ errors }" :model-value="source.handshakeTimeout" :name="`sources[${i}].handshakeTimeout`" as="div" class="flex flex-col field-gap">
                      <label :for="`sources[${i}].handshakeTimeout`" class="cui-label">{{ $t('cameras.source.connection_timeout') }}</label>
                      <InputGroup>
                        <CuiNumberStepper
                          :model-value="source.handshakeTimeout"
                          :invalid="errors.length > 0"
                          :loading
                          :min="1"
                          :max="60"
                          :use-grouping="false"
                          suffix=" s"
                          placeholder="5"
                          @value-change="(e) => (source.handshakeTimeout = e ?? undefined)"
                          @input="(e) => (source.handshakeTimeout = (e.value as any) ?? undefined)"
                        />
                      </InputGroup>

                      <Transition name="fade">
                        <ErrorMessage :name="`sources[${i}].handshakeTimeout`" class="cui-input-error" />
                      </Transition>

                      <Message v-if="!errors.length" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
                        $t('cameras.source.connection_timeout_hint')
                      }}</Message>
                    </Field>
                  </div>
                </AccordionContent>
              </AccordionPanel>
            </Accordion>
          </template>

          <Button
            type="button"
            severity="danger"
            outlined
            :loading
            :disabled="isLastInUse(source)"
            :label="$t('cameras.source.remove')"
            class="cui-button-medium self-start"
            @click="confirmRemoveSource(i)"
          />
        </div>
      </AccordionContent>
    </AccordionPanel>
  </Accordion>

  <div v-if="cameraForm.sources.length < roleOptions.length" class="px-4 pb-4">
    <Button type="button" severity="secondary" outlined fluid :loading :label="$t('cameras.add.another_source')" class="cui-button-medium" @click="newSource" />
  </div>
</template>

<script setup lang="ts">
import { isActiveSource } from '@shared/types';
import { ErrorMessage, Field } from 'vee-validate';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { labeledOptions, SOURCE_ROLE_KEYS } from '@/common/cameraOptions.js';
import { isGeneratedUrl, setSourceRole } from '@/common/cameraSources.js';

import type { StreamingRole } from '@camera.ui/sdk';
import type { CameraInputSettings } from '@camera.ui/sdk/internal';
import type { DBCamera } from '@shared/types';
import type { StreamStatus } from '@/composables/sockets/useStreamStatus.js';
import type { CameraOptionsTabEmits, CameraOptionsTabProps, ChildSourceGroup, ChildSourceSelection, SourceState } from '../../types.js';

const camerasQuery = new CamerasQuery();

const props = defineProps<CameraOptionsTabProps>();

defineEmits<CameraOptionsTabEmits>();

const cameraForm = defineModel<DBCamera>({
  required: true,
});

const { t } = useI18n();
const dialog = useCuiDialog();
const { getSourceStatus, connect: connectStreamStatus } = useStreamStatus();
const { camera, loading } = toRefs(props);

const { data: cameras } = camerasQuery.getCamerasQuery({ page: 1, pageSize: -1 });

const OWN_SOURCE_PREFIX = 'source:';
const CAMERA_SOURCE_PREFIX = 'camera:';
const PIP_AUTOMATIC = 'automatic';
const PIP_NONE = 'none';

const STREAM_STATES: Record<StreamStatus, SourceState> = {
  connected: { label: 'common.state.online', dot: 'bg-green-500' },
  connecting: { label: 'cameras.state.connecting', dot: 'bg-amber-500' },
  partial: { label: 'cameras.state.partial', dot: 'bg-amber-500' },
  error: { label: 'common.state.error', dot: 'bg-red-500' },
  idle: { label: 'cameras.state.idle', dot: 'bg-surface-400' },
};
const NO_STREAM = 'bg-surface-400 opacity-50';

const opened = ref<number[]>([]);

const roleOptions = computed(() => labeledOptions(SOURCE_ROLE_KEYS, t));
const suggestedPip = computed(() => {
  const { _id, pipNativeId, pluginInfo } = camera.value;
  if (!pipNativeId) return undefined;
  return cameras.value?.result.find((other) => other._id !== _id && other.nativeId === pipNativeId && other.pluginInfo?.id === pluginInfo?.id);
});

function isSavedSource(source: CameraInputSettings): boolean {
  return Boolean(source._id) && camera.value.sources.some((s) => s._id === source._id);
}

function isRunning(source: CameraInputSettings): boolean {
  const saved = camera.value.sources.find((s) => s._id === source._id);
  return Boolean(saved && isActiveSource(saved) && !camera.value.disabled);
}

function isLastInUse(source: CameraInputSettings): boolean {
  return (
    source.role !== 'snapshot' && isActiveSource(source) && !cameraForm.value.sources.some((s) => s !== source && s.role && s.role !== 'snapshot' && isActiveSource(s))
  );
}

function stateOf(source: CameraInputSettings): SourceState {
  if (source.disabled) return { label: 'cameras.source.state_off', dot: NO_STREAM };
  if (source.unavailable) return { label: 'cameras.source.not_offered', dot: NO_STREAM };
  if (!isSavedSource(source)) return { label: 'cameras.source.state_new', dot: NO_STREAM };
  return STREAM_STATES[getSourceStatus(camera.value._id, source.name)];
}

function roleLabel(source: CameraInputSettings): string {
  return source.role ? t(SOURCE_ROLE_KEYS[source.role].label) : t('cameras.source.new');
}

function getSourceName(source: CameraInputSettings): string {
  return source.name.replace(/ /g, '_').toLowerCase();
}

function getChildSourceOptions(currentSourceIndex: number): ChildSourceGroup[] {
  const currentSource = cameraForm.value.sources[currentSourceIndex];
  const groups: ChildSourceGroup[] = [];

  if (suggestedPip.value) {
    groups.push({
      label: t('common.section.general'),
      items: [
        { label: t('cameras.source.pip_automatic', { name: suggestedPip.value.name }), value: PIP_AUTOMATIC },
        { label: t('cameras.source.pip_none'), value: PIP_NONE },
      ],
    });
  }

  const ownItems = cameraForm.value.sources
    .filter((source) => source.role !== 'snapshot' && source._id && source.name && source._id !== currentSource._id)
    .map((source) => ({ label: source.name, value: `${OWN_SOURCE_PREFIX}${source._id}` }));
  if (ownItems.length) groups.push({ label: cameraForm.value.name, items: ownItems });

  const others = (cameras.value?.result ?? []).filter((other) => other._id !== camera.value._id).sort((a, b) => a.name.localeCompare(b.name));
  for (const other of others) {
    // roles stay put when a source is renamed, its id does not
    const items = other.sources
      .filter((source) => source.role !== 'snapshot')
      .map((source) => ({ label: source.name, value: `${CAMERA_SOURCE_PREFIX}${other._id}:${source.role}` }));
    if (items.length) groups.push({ label: other.name, items });
  }

  return groups;
}

function getChildSourceValue(sourceIndex: number): string | undefined {
  const source = cameraForm.value.sources[sourceIndex];
  if (source.childCameraId && source.childCameraRole) return `${CAMERA_SOURCE_PREFIX}${source.childCameraId}:${source.childCameraRole}`;
  if (source.childSourceId) return `${OWN_SOURCE_PREFIX}${source.childSourceId}`;
  if (!suggestedPip.value) return undefined;
  return source.pipDisabled ? PIP_NONE : PIP_AUTOMATIC;
}

function setChildSource(sourceIndex: number, value: string | undefined | null): void {
  const source = cameraForm.value.sources[sourceIndex];
  // null instead of undefined, so a cleared field still reaches the PATCH request
  const selection: ChildSourceSelection = { childSourceId: null, childCameraId: null, childCameraRole: null };

  if (value?.startsWith(OWN_SOURCE_PREFIX)) {
    selection.childSourceId = value.slice(OWN_SOURCE_PREFIX.length);
  } else if (value?.startsWith(CAMERA_SOURCE_PREFIX)) {
    const [cameraId, role] = value.slice(CAMERA_SOURCE_PREFIX.length).split(':');
    selection.childCameraId = cameraId;
    selection.childCameraRole = role as StreamingRole;
  }

  Object.assign(source, selection);
  if (suggestedPip.value) source.pipDisabled = value === PIP_NONE;
}

function confirmRemoveSource(i: number): void {
  const source = cameraForm.value.sources[i];
  dialog.openTextDialog({
    data: {
      title: t('cameras.source.remove'),
      contentText: t('cameras.source.remove_confirm', { name: getSourceName(source) }),
      confirmText: t('common.action.remove'),
      confirmButtonProps: {
        severity: 'danger',
      },
    },
    onConfirm: () => {
      opened.value = opened.value.filter((index) => index !== i).map((index) => (index > i ? index - 1 : index));
      cameraForm.value.sources.splice(i, 1);
    },
  });
}

function newSource(): void {
  cameraForm.value.sources.push({
    _id: '',
    name: '',
    role: null as any,
    urls: [''],
    useForSnapshot: false,
    hotMode: true,
    preload: true,
    muted: false,
    backchannelDisabled: false,
  });
  opened.value = [...opened.value, cameraForm.value.sources.length - 1];
}

connectStreamStatus();
</script>
