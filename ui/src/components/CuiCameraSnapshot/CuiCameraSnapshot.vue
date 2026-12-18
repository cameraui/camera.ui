<template>
  <div
    ref="rootRef"
    class="bg-black aspect-video flex items-center justify-center"
    :class="{ relative: showTimestamp }"
    :style="{
      width: `${width}`,
      height: `${height}`,
    }"
  >
    <ProgressSpinner
      v-if="isLoading"
      class="m-0 max-w-[30px] max-h-[30px]"
      stroke-width="5"
      :style="{
        width: `calc(${width} / 2)`,
        height: `calc(${height} / 2)`,
      }"
    />
    <CuiMediaNotice
      v-else-if="(isDisabled || isPrivate) && fullNotice"
      :title="isDisabled ? $t('views.camera.camera_disabled') : privacyLabel"
      :hint="isDisabled ? $t('views.camera.camera_disabled_hint') : $t('components.player.privacy_hint')"
    >
      <template #icon>
        <i-fluent:video-off-32-filled v-if="isDisabled" />
        <i-mdi:eye-off v-else />
      </template>
    </CuiMediaNotice>
    <i-fluent:video-off-32-filled
      v-else-if="isDisabled"
      role="img"
      :aria-label="$t('views.camera.camera_disabled')"
      class="w-[min(50px,25%)] h-auto aspect-square text-white/80"
    />
    <i-mdi:eye-off v-else-if="isPrivate" role="img" :aria-label="privacyLabel" class="w-[min(50px,25%)] h-auto aspect-square text-white/80" />
    <CuiImage
      v-else
      ref="cuiImageRef"
      :src="snapshotSrc"
      image-container-class="w-full h-full flex items-center justify-center"
      :image-style="cuiImageStyle"
      :image-class="cuiImageClass"
    />

    <span
      v-if="showTimestamp && snapshotTimestamp && !isDisabled && !isPrivate"
      class="absolute top-0 right-0 m-4 flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold bg-black/30 rounded-full text-white pointer-events-none"
    >
      <span v-if="isRefreshing" class="w-[10px] h-[10px] shrink-0 rounded-full border-[1.5px] border-white/30 border-t-white animate-spin" />
      {{ snapshotAge }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { usePrivacyActive, usePrivacyLabel } from '@/common/cameraPrivacy.js';
import { MEDIA_NOTICE_FULL_WIDTH } from '@/components/CuiMediaNotice/types.js';

import type { HTMLAttributes } from 'vue';
import type { CuiCameraSnapshotProps } from './types.js';

const props = withDefaults(defineProps<CuiCameraSnapshotProps>(), {
  showLoadingScreen: true,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
});

const { camera, loading, src, width, height, showLoadingScreen, objectFit, aspectRatio, imageStyle, imageClass, showTimestamp, compactNotice, refreshEvery } =
  toRefs(props);

const { t } = useI18n();
const { snapshotSrc: cachedSnapshotSrc, isLoading: snapshotLoading, isRefreshing, snapshotTimestamp, refresh } = useSnapshot(camera);
const { isVisible: tabVisible } = useTabVisibility();

const now = props.showTimestamp
  ? useNow({
      scheduler: (tick) => {
        // timers stand still in the background, the old age would stay until the next one fires
        useTabVisibility().onTabVisible(tick);
        return useIntervalFn(tick, 1000);
      },
    })
  : undefined;

const cuiImageRef = useTemplateRef('cuiImageRef');

let refreshTimer: ReturnType<typeof setTimeout> | undefined;
let lastRefreshAt = 0;

const isDisabled = computed(() => typeof camera.value === 'object' && camera.value?.disabled === true);
const isPrivate = usePrivacyActive(() => (typeof camera.value === 'object' ? camera.value : undefined));
const privacyLabel = usePrivacyLabel(() => (typeof camera.value === 'object' ? camera.value : undefined));

const rootRef = useTemplateRef<HTMLElement>('rootRef');
const rootSize = useElementSize(() => (!compactNotice.value && (isDisabled.value || isPrivate.value) ? rootRef.value : undefined));
const fullNotice = computed(() => !compactNotice.value && rootSize.width.value >= MEDIA_NOTICE_FULL_WIDTH);
const onDemandOnly = computed(() => typeof camera.value === 'object' && camera.value.snapshotSettings?.mode === 'onDemand');

const snapshotSrc = computed(() => src.value || cachedSnapshotSrc.value);

const isLoading = computed(() => {
  if (isDisabled.value || isPrivate.value) return false;
  return (loading.value || snapshotLoading.value) && showLoadingScreen.value && !snapshotSrc.value;
});

const cuiImageStyle = computed<HTMLAttributes['style']>(() => {
  if (imageStyle.value) {
    return imageStyle.value;
  }

  return {
    objectFit: objectFit.value,
    aspectRatio: aspectRatio.value,
    width: width.value,
    height: height.value,
  };
});

const cuiImageClass = computed<HTMLAttributes['class']>(() => {
  return imageClass.value || '';
});

const cameraName = computed(() => {
  const cam = camera.value;
  return typeof cam === 'string' ? cam : cam.name;
});

const snapshotDimensions = computed(() => cuiImageRef.value?.snapshotDimensions);

const snapshotAge = computed(() => {
  if (!now || !snapshotTimestamp.value) return undefined;
  return formatAge(now.value.getTime() - snapshotTimestamp.value);
});

function formatAge(ms: number): string {
  const secs = Math.floor(ms / 1000);
  if (secs < 1) return t('components.camera_snapshot.age_now');
  if (secs < 60) return t('components.camera_snapshot.age_seconds', { count: secs });
  const mins = Math.floor(secs / 60);
  if (mins < 60) return t('components.camera_snapshot.age_minutes', { count: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('components.camera_snapshot.age_hours', { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return t('components.camera_snapshot.age_days', { count: days });
  const months = Math.floor(days / 30);
  if (months < 12) return t('components.camera_snapshot.age_months', { count: months });
  return t('components.camera_snapshot.age_years', { count: Math.floor(days / 365) });
}

function scheduleRefresh(): void {
  clearTimeout(refreshTimer);
  const seconds = refreshEvery.value;
  if (!seconds || onDemandOnly.value) return;
  const intervalMs = seconds * 1000;
  // a picture from the camera's own refresh or a push counts, only an older one is fetched
  const dueAt = Math.max((snapshotTimestamp.value ?? 0) + intervalMs, lastRefreshAt + intervalMs);
  refreshTimer = setTimeout(refreshNow, Math.max(dueAt - Date.now(), 0));
}

async function refreshNow(): Promise<void> {
  lastRefreshAt = Date.now();
  if (tabVisible.value) await refresh();
  scheduleRefresh();
}

async function downloadSnapshot() {
  if (snapshotSrc.value && !isPrivate.value) {
    const imageName = `${cameraName.value.replace(/ /g, '_').toLowerCase()}_${new Date().toISOString()}.png`;
    await download({ dataUrl: snapshotSrc.value, filename: imageName, mimeType: 'image/png' });
  }
}

watch([refreshEvery, snapshotTimestamp, onDemandOnly], scheduleRefresh, { immediate: true });

onBeforeUnmount(() => clearTimeout(refreshTimer));

defineExpose({ download: downloadSnapshot, refresh, isLoading, snapshotSrc, snapshotDimensions });
</script>

<style scoped></style>
