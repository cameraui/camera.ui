<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.cameras') }}</label>
      <MultiSelect
        :model-value="data.cameraIds"
        :options="cameraOptions"
        option-label="label"
        option-value="value"
        :placeholder="t('components.automation_nodes.cameras_all')"
        filter
        class="w-full"
        @update:model-value="update('cameraIds', $event)"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('components.automation_nodes.cameras_hint') }}</Message>
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.event_phase') }}</label>
      <MultiSelect
        v-if="allPhases"
        :model-value="data.eventPhase"
        :options="eventPhaseOptions"
        option-label="label"
        option-value="value"
        :placeholder="t('components.automation_nodes.event_phase_placeholder')"
        class="w-full"
        @update:model-value="update('eventPhase', $event)"
      />
      <Select
        v-else
        :model-value="simplePhase"
        :options="whenOptions"
        option-label="label"
        option-value="value"
        class="w-full"
        @update:model-value="update('eventPhase', [$event])"
      />
      <Message v-if="allPhases" severity="secondary" variant="simple" size="small" class="cui-input-hint">
        {{ t('components.automation_nodes.event_phase_multi_hint') }}
      </Message>
      <Button
        text
        size="small"
        class="self-start"
        :label="t(allPhases ? 'components.automation_nodes.event_phase_less' : 'components.automation_nodes.event_phase_more')"
        @click="togglePhases"
      />
    </div>

    <div class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.detection_labels') }}</label>
      <MultiSelect
        :model-value="kinds"
        :options="kindOptions"
        option-label="label"
        option-value="value"
        :placeholder="t('components.automation_nodes.detection_labels_placeholder')"
        class="w-full"
        @update:model-value="setKinds"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('components.automation_nodes.detection_labels_hint') }}</Message>
    </div>

    <div v-if="showsConfidence" class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.confidence') }}</label>
      <div class="flex items-center gap-3">
        <Slider
          :model-value="data.confidenceThreshold * 100"
          :min="0"
          :max="100"
          class="flex-1"
          @update:model-value="update('confidenceThreshold', (Number($event) || 0) / 100)"
        />
        <span class="text-sm text-muted w-10 text-right">{{ Math.round(data.confidenceThreshold * 100) }}%</span>
      </div>
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('components.automation_nodes.confidence_hint') }}</Message>
    </div>

    <div v-if="kinds.includes('face')" class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.face_filter') }}</label>
      <AutoComplete
        :model-value="data.faceFilter"
        multiple
        :typeahead="false"
        :placeholder="t('components.automation_nodes.face_filter_placeholder')"
        @update:model-value="update('faceFilter', $event)"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('components.automation_nodes.face_filter_hint') }}</Message>
      <div v-if="faceSuggestions.length" class="flex flex-wrap gap-1.5">
        <Button v-for="name in faceSuggestions" :key="name" severity="secondary" outlined size="small" :label="name" @click="addFace(name)" />
      </div>
    </div>

    <div v-if="kinds.includes('license_plate')" class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.license_plate_filter') }}</label>
      <AutoComplete
        :model-value="data.licensePlateFilter"
        multiple
        :typeahead="false"
        :placeholder="t('components.automation_nodes.license_plate_filter_placeholder')"
        @update:model-value="update('licensePlateFilter', $event)"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('components.automation_nodes.license_plate_filter_hint') }}</Message>
    </div>

    <div v-if="kinds.includes('audio')" class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.audio_labels') }}</label>
      <MultiSelect
        :model-value="data.audioLabels"
        :options="audioLabelOptions"
        option-label="label"
        option-value="value"
        :placeholder="t('components.automation_nodes.audio_labels_placeholder')"
        class="w-full"
        @update:model-value="update('audioLabels', $event)"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('components.automation_nodes.audio_labels_hint') }}</Message>
    </div>

    <div v-if="kinds.includes('classifier')" class="flex flex-col field-gap">
      <label class="cui-label">{{ t('components.automation_nodes.classifier_filter') }}</label>
      <AutoComplete
        :model-value="data.classifierFilter"
        multiple
        :typeahead="false"
        :placeholder="t('components.automation_nodes.classifier_filter_placeholder')"
        @update:model-value="update('classifierFilter', $event)"
      />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ t('components.automation_nodes.classifier_filter_hint') }}</Message>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useAllSensors } from '@camera.ui/browser';
import { useFaceStore } from '@camera.ui/nvr';
import { BASE_AUDIO_LABELS, SensorType } from '@camera.ui/sdk';

import { audioLabelKey } from '@/common/eventLabels.js';

import { useCameraOptions } from './useCameraOptions.js';

import type { ConfigNodeUpdateEmits, ConfigTriggerDetectionProps } from '../types.js';

type SubFilter = 'faceFilter' | 'licensePlateFilter' | 'audioLabels' | 'classifierFilter';

const SIMPLE_PHASES = ['start', 'end', 'update'] as const;
const OBJECT_KINDS = ['person', 'vehicle', 'animal'];
const KIND_FILTERS: Record<string, SubFilter> = { face: 'faceFilter', license_plate: 'licensePlateFilter', audio: 'audioLabels', classifier: 'classifierFilter' };
const KIND_SENSORS: Record<string, SensorType> = {
  face: SensorType.Face,
  license_plate: SensorType.LicensePlate,
  audio: SensorType.Audio,
  classifier: SensorType.Classifier,
};

const props = defineProps<ConfigTriggerDetectionProps>();

const emit = defineEmits<ConfigNodeUpdateEmits>();

const { t } = useI18n();
const { cameraOptions } = useCameraOptions();
const { sensors } = useAllSensors({ sensorIds: [] });
const faceStore = useFaceStore();

const simplePhase = computed(() => {
  const phases = props.data.eventPhase;
  return phases.length === 1 ? SIMPLE_PHASES.find((phase) => phase === phases[0]) : undefined;
});
const allPhases = ref(simplePhase.value === undefined);

const eventPhaseOptions = [
  { label: t('components.automation_nodes.event_phase_start'), value: 'start' },
  { label: t('components.automation_nodes.event_phase_update'), value: 'update' },
  { label: t('components.automation_nodes.event_phase_end'), value: 'end' },
  { label: t('components.automation_nodes.event_phase_segment_start'), value: 'segment-start' },
  { label: t('components.automation_nodes.event_phase_segment_update'), value: 'segment-update' },
  { label: t('components.automation_nodes.event_phase_segment_end'), value: 'segment-end' },
];

const whenOptions = [
  { label: t('components.automation_nodes.when_detected'), value: 'start' },
  { label: t('components.automation_nodes.when_ended'), value: 'end' },
  { label: t('components.automation_nodes.when_repeated'), value: 'update' },
];

const allKindOptions = [
  { label: t('components.automation_nodes.label_motion'), value: 'motion' },
  { label: t('components.automation_nodes.label_person'), value: 'person' },
  { label: t('components.automation_nodes.label_vehicle'), value: 'vehicle' },
  { label: t('components.automation_nodes.label_animal'), value: 'animal' },
  { label: t('components.automation_nodes.label_face'), value: 'face' },
  { label: t('components.automation_nodes.label_license_plate'), value: 'license_plate' },
  { label: t('components.automation_nodes.label_audio'), value: 'audio' },
  { label: t('components.automation_nodes.label_classifier'), value: 'classifier' },
];

const audioLabelOptions = BASE_AUDIO_LABELS.map((label) => ({ label: t(audioLabelKey(label)), value: label as string }));

const kinds = computed(() => {
  const listed = props.data.detectionLabels;
  const implied = Object.entries(KIND_FILTERS)
    .filter(([kind, field]) => !listed.includes(kind) && (props.data[field]?.length ?? 0) > 0)
    .map(([kind]) => kind);
  return [...listed, ...implied];
});

const sensorTypes = computed(() => {
  const cameraIds = props.data.cameraIds;
  const watched = sensors.value.filter((sensor) => {
    const assigned = sensor.assignedCameraIds.value;
    return cameraIds.length === 0 ? assigned.length > 0 : assigned.some((id) => cameraIds.includes(id));
  });
  return new Set(watched.map((sensor) => sensor.type));
});

const kindOptions = computed(() =>
  allKindOptions.filter(({ value }) => !KIND_SENSORS[value] || sensorTypes.value.has(KIND_SENSORS[value]) || kinds.value.includes(value)),
);

const showsConfidence = computed(() => kinds.value.some((kind) => OBJECT_KINDS.includes(kind)) || (kinds.value.length === 0 && props.data.confidenceThreshold > 0));

const faceSuggestions = computed(() => {
  const selected = new Set(props.data.faceFilter ?? []);
  return faceStore.knownFaces.value.map((face) => face.name).filter((name) => !selected.has(name));
});

function togglePhases() {
  if (allPhases.value && simplePhase.value === undefined) update('eventPhase', ['start']);
  allPhases.value = !allPhases.value;
}

function setKinds(next: string[]) {
  const dropped = Object.entries(KIND_FILTERS)
    .filter(([kind]) => !next.includes(kind))
    .map(([, field]) => [field, []]);
  emit('update:data', { detectionLabels: next, ...Object.fromEntries(dropped) });
}

function addFace(name: string) {
  update('faceFilter', [...(props.data.faceFilter ?? []), name]);
}

function update(key: string, value: unknown) {
  emit('update:data', { [key]: value });
}
</script>
