<template>
  <div class="flex flex-col gap-6">
    <div v-if="!shareResult" class="flex flex-col gap-4">
      <Message v-if="needsCloud" severity="warn" variant="simple" size="small">{{ $t('cameras.share.needs_cloud') }}</Message>

      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ $t('cameras.source.label') }}</label>
        <Select v-model="sourceId" :options="sourceOptions" option-label="label" option-value="value" class="w-full" />
      </div>

      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ $t('cameras.share.expires_after') }}</label>
        <Select v-model="ttl" :options="ttlOptions" option-label="label" option-value="value" class="w-full" />
      </div>

      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ $t('cameras.share.max_viewers') }}</label>
        <Select v-model="maxViewers" :options="maxViewerOptions" option-label="label" option-value="value" class="w-full" />
      </div>

      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ $t('cameras.share.label') }}</label>
        <InputText v-model="label" :placeholder="$t('cameras.share.label_placeholder')" class="w-full" />
      </div>

      <CuiToggleRow v-if="hasTurnServer" :label="$t('cameras.share.turn')" :hint="$t('cameras.share.turn_hint')" label-for="shareTurn">
        <ToggleSwitch v-model="turn" input-id="shareTurn" />
      </CuiToggleRow>
    </div>

    <div v-else class="flex flex-col gap-4">
      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ $t('cameras.share.link') }}</label>
        <InputGroup>
          <InputText :model-value="shareResult.link" readonly class="w-full font-mono text-sm" />
          <CuiCopyAddon :value="shareResult?.link" />
        </InputGroup>
      </div>

      <div class="flex flex-col field-gap">
        <label class="cui-label">{{ $t('cameras.share.code') }}</label>
        <InputGroup>
          <InputText :model-value="shareResult.code" readonly class="w-full font-mono text-lg tracking-widest text-center" />
          <CuiCopyAddon :value="shareResult?.code" />
        </InputGroup>
        <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('cameras.share.code_hint') }}</Message>
      </div>

      <Button v-if="canShare" :label="$t('cameras.share.share_link')" class="w-full cui-button-medium" @click="shareNative" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { RemoteQuery } from '@/api/routes/remote.js';
import { SharesQuery } from '@/api/routes/shares.js';
import { formatUnit } from '@/common/format.js';

import type { ShareCreateResult } from '@/api/routes/shares.js';
import type { CustomDialogComponent, DialogRefProps } from '@/composables/useCuiDialog.js';
import type { ShareFormProps } from './types.js';

const sharesQuery = new SharesQuery();
const remoteQuery = new RemoteQuery();

const props = defineProps<ShareFormProps>();

const { t } = useI18n();
const dialogRefProps = inject<DialogRefProps>('dialogRefProps')!;

const { mutateAsync: createShare, isPending: createLoading } = sharesQuery.createShareQuery();
const { data: remoteInfo } = remoteQuery.getRemoteInfoQuery();
const { data: registrationStatus } = remoteQuery.getRegistrationStatusQuery();
const { data: webrtcSettings } = remoteQuery.getWebrtcQuery();

const maxViewerOptions = [
  { label: t('cameras.share.unlimited'), value: 0 },
  { label: '1', value: 1 },
  { label: '5', value: 5 },
  { label: '10', value: 10 },
];

const sourceOptions = props.sources.map((s) => ({ label: s.name, value: s._id }));

const ttl = ref(24);
const maxViewers = ref(0);
const label = ref('');
const turn = ref(false);
const sourceId = ref(props.sources.find((s) => s.role === 'high-resolution')?._id ?? props.sources[0]?._id ?? '');
const shareResult = ref<ShareCreateResult | null>(null);

const ttlOptions = computed(() => [
  { label: formatUnit(1, 'hour', 'long'), value: 1 },
  { label: formatUnit(24, 'hour', 'long'), value: 24 },
  { label: formatUnit(7, 'day', 'long'), value: 168 },
  { label: formatUnit(30, 'day', 'long'), value: 720 },
]);
const canShare = computed(() => !!navigator.share);
const isLoading = computed(() => Boolean(dialogRefProps.loading?.value || createLoading.value));
const hasTurnServer = computed(() => !!webrtcSettings.value?.turn.length);
const needsCloud = computed(() => remoteInfo.value?.remoteSettings.enabled === false || registrationStatus.value?.isRegistered === false);

async function shareNative() {
  if (!shareResult.value) return;
  try {
    await navigator.share({
      title: t('cameras.share.message_title'),
      text: `${shareResult.value.link}\n\n${t('cameras.share.code')}: ${shareResult.value.code}`,
    });
  } catch {
    // cancelled or failed
  }
}

async function onConfirm(): Promise<void | null> {
  if (shareResult.value) return;

  let result: ShareCreateResult;
  try {
    result = await createShare({
      shareData: {
        cameraId: props.cameraId,
        sourceId: sourceId.value,
        ttlHours: ttl.value,
        maxViewers: maxViewers.value,
        label: label.value || undefined,
        turn: hasTurnServer.value && turn.value,
      },
    });
  } catch {
    return null;
  }

  shareResult.value = result;
  dialogRefProps.confirmText!.value = t('common.action.done');
  return null;
}

defineExpose<CustomDialogComponent>({
  isLoading,
  onConfirm,
});
</script>
