<template>
  <div class="card-border rounded-xl px-3 py-1">
    <div v-for="fact in facts" :key="fact.label" class="source-fact">
      <span class="text-muted-color shrink-0">{{ fact.label }}</span>
      <ProgressSpinner v-if="isLoading && !fact.values.length" class="w-[14px] h-[14px] m-0" stroke-width="6" />
      <span v-else class="flex flex-col items-end min-w-0 text-right text-color">
        <span v-for="value in fact.values" :key="value" class="wrap-anywhere">{{ value }}</span>
        <span v-if="!fact.values.length">-</span>
      </span>
    </div>

    <div class="source-fact">
      <span class="text-muted-color">{{ $t('common.field.connections') }}</span>
      <div class="flex items-center gap-1 -mr-2">
        <span class="text-color mr-1">{{ connections }}</span>
        <Button
          v-tooltip.top="$t('cameras.source.copy_details')"
          type="button"
          severity="secondary"
          text
          rounded
          class="cui-icon-sm"
          :loading="isCopyingStream"
          @click="copyStreamJson"
        >
          <template #icon>
            <CopyButton class="w-4 h-4" />
          </template>
        </Button>
        <Button
          v-tooltip.top="$t('common.action.reload')"
          type="button"
          severity="secondary"
          text
          rounded
          class="cui-icon-sm"
          :loading="isReprobing"
          :disabled="isLoading"
          @click="reprobe"
        >
          <template #icon>
            <ReloadIcon class="w-4 h-4" />
          </template>
        </Button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import ReloadIcon from '~icons/fluent/arrow-sync-16-filled';
import CopyButton from '~icons/fluent/copy-16-filled';

import { CamerasQuery, probeCameraSourceFn, streamSourceInfoFn } from '@/api/routes/cameras.js';
import { bitrateLabel, codecLabel } from '@/common/codecs.js';
import { copyToClipboard as copy } from '@/common/utils.js';

import type { Go2RTCOfferCodec } from '@shared/types';
import type { CameraSourceProps } from '../../types.js';

const camerasQuery = new CamerasQuery();

const props = defineProps<CameraSourceProps>();

const { t } = useI18n();
const { getSourceConnections, getSourceCodecs, getSourceBitrate, connect: connectStreamStatus } = useStreamStatus();
const queryClient = useQueryClient();
const toast = useCuiToast();

const { cameraId, cameraName, source, loading } = toRefs(props);
const isReprobing = ref(false);
const isCopyingStream = ref(false);

const { data: probeData, isBusy: probeLoading } = camerasQuery.probeCameraSourceQuery(cameraName.value, source.value.name, {
  video: true,
  audio: true,
  microphone: true,
});

connectStreamStatus();

const isLoading = computed(() => Boolean(loading.value || probeLoading.value));

const connections = computed(() => getSourceConnections(cameraId.value, source.value.name));

const liveCodecs = computed(() => getSourceCodecs(cameraId.value, source.value.name));

const bitrate = computed(() => getSourceBitrate(cameraId.value, source.value.name));

const videoCodecs = computed(() => {
  const labels = (liveCodecs.value?.video ?? probedCodecs('video')).map(codecLabel);
  return labels.length === 1 && bitrate.value > 0 ? [`${labels[0]} @ ${bitrateLabel(bitrate.value)}`] : labels;
});

const audioCodecs = computed(() => (liveCodecs.value?.audio ?? probedCodecs('audio')).map(codecLabel));

const facts = computed(() => [
  { label: t('cameras.source.video_codec'), values: videoCodecs.value },
  { label: t('cameras.source.audio_codec'), values: audioCodecs.value },
]);

function probedCodecs(kind: 'video' | 'audio'): Go2RTCOfferCodec[] {
  return (probeData.value?.probe.offers[kind] ?? []).filter((codec) => codec.native);
}

async function copyStreamJson(): Promise<void> {
  if (isCopyingStream.value) return;
  isCopyingStream.value = true;
  try {
    const info = await streamSourceInfoFn({ cameraname: cameraName.value, sourcename: source.value.name });
    const copied = await copy(JSON.stringify(info, null, 2));
    toast.add({ severity: copied ? 'success' : 'error', detail: t(copied ? 'common.message.copied' : 'common.message.copy_failed'), life: 3000 });
  } catch {
    toast.add({ severity: 'error', detail: t('common.message.copy_failed'), life: 3000 });
  } finally {
    isCopyingStream.value = false;
  }
}

async function reprobe(): Promise<void> {
  if (isReprobing.value) return;
  isReprobing.value = true;
  try {
    const data = await probeCameraSourceFn({
      cameraname: cameraName.value,
      sourcename: source.value.name,
      probeConfig: { video: true, audio: true, microphone: true },
      force: true,
    });
    queryClient.setQueryData(['cameras', cameraName.value, 'probe', source.value.name], data);
  } catch {
    toast.add({ severity: 'error', detail: t('cameras.source.probe_failed'), life: 3000 });
  } finally {
    isReprobing.value = false;
  }
}
</script>

<style scoped>
.source-fact {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-height: 2.5rem;
  padding: 0.25rem 0;
  font-size: 0.875rem;
  border-bottom: 1px solid var(--border-color);
}

.source-fact:last-child {
  border-bottom: none;
}
</style>
