<template>
  <div v-intersection-observer="onIntersection" class="cui-notification-entry">
    <CuiSwipeRow
      class="cui-notification-item rounded-xl"
      :data-notification-id="notification.id"
      :right-label="notification.seenAt == null ? $t('components.notification_menu.mark_read') : $t('views.notifications.mark_unread')"
      :left-label="$t('components.notification_menu.delete')"
    >
      <Button severity="secondary" text class="cui-button p-2 block w-full" @click="emit('open', notification)">
        <div class="flex gap-3">
          <div class="w-2 h-2 rounded-full mt-2" :style="{ backgroundColor: getColor(shownSeverity(notification)) }" />
          <div v-if="imageSrc" class="w-14 h-10 rounded-lg overflow-hidden shrink-0 self-center bg-black">
            <CuiImage v-if="seen" :src="imageSrc" alt="" :image-style="{ objectFit: 'cover' }" image-container-class="w-full h-full" />
          </div>
          <div v-else class="flex items-center justify-center w-14 h-10 rounded-lg shrink-0 self-center" :class="tileClass(notification)">
            <component :is="sourceOf(notification).icon" class="w-4.5 h-4.5" />
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex justify-between items-center gap-2">
              <h4 class="text-sm truncate max-w-[200px]" :class="notification.seenAt == null ? 'font-semibold text-color' : 'font-medium text-muted'">
                {{ notification.title }}
              </h4>
              <div class="flex items-center gap-1.5 shrink-0">
                <span v-if="notification.seenAt == null" class="w-2 h-2 rounded-full bg-primary-500" />
                <span class="text-xs text-muted">{{ time }}</span>
              </div>
            </div>
            <p class="text-xs text-muted mt-1 text-left line-clamp-2 overflow-hidden" data-lift-full>{{ summaryOf(notification) }}</p>
            <p v-if="detailOf(notification)" hidden class="text-xs text-muted mt-1 text-left whitespace-pre-line" data-lift-reveal>{{ detailOf(notification) }}</p>
          </div>
        </div>
      </Button>
    </CuiSwipeRow>
    <div class="cui-notification-divider" />
  </div>
</template>

<script setup lang="ts">
import { Severity } from '@camera.ui/sdk';
import { vIntersectionObserver } from '@vueuse/components';

import { notificationImageUrl } from '@/common/utils.js';

import type { CuiNotificationItemEmits, CuiNotificationItemProps } from './types.js';

const props = defineProps<CuiNotificationItemProps>();

const emit = defineEmits<CuiNotificationItemEmits>();

const { summaryOf, detailOf, shownSeverity, sourceOf, tileClass } = useNotificationDisplay();
const seen = ref(false);

const imageSrc = computed(() => notificationImageUrl(props.notification.imageUrl));

function onIntersection([entry]: IntersectionObserverEntry[]) {
  if (entry?.isIntersecting) seen.value = true;
}

function getColor(severity: Severity | undefined): string {
  switch (severity) {
    case Severity.Info:
      return 'rgb(33, 150, 243)';
    case Severity.Warn:
      return 'rgb(251, 140, 0)';
    case Severity.Error:
    case Severity.Critical:
      return 'rgb(176, 0, 32)';
    default:
      return 'rgb(69, 69, 69)';
  }
}
</script>

<style scoped>
.cui-notification-item {
  --cui-swipe-background: var(--p-popover-background);
}
</style>
