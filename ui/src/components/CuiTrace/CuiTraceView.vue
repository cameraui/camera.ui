<template>
  <div class="trace w-full h-full min-h-0 overflow-hidden text-wrap">
    <div v-if="status === 'idle' || status === 'loading'" class="flex items-center justify-center py-12">
      <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
    </div>

    <div v-else-if="status !== 'ready'" class="text-sm text-muted text-center py-12">
      {{ status === 'empty' ? emptyText : $t('event_trace.view.load_failed') }}
    </div>

    <div v-else class="trace-body">
      <div v-if="media" class="trace-media">
        <div ref="stageRef" class="trace-stage" :style="{ '--stage-w': (stage ?? picture).w, '--stage-h': (stage ?? picture).h }">
          <VueZoomable
            v-model:pan="pan"
            v-model:zoom="zoom"
            :pan-enabled="zoom > 1"
            :enable-control-button="false"
            :dbl-click-enabled="false"
            :min-zoom="1"
            :max-zoom="STAGE_MAX_ZOOM"
            :selector="`[data-stage-zoom='${zoomId}']`"
            zoom-origin="pointer"
            class="absolute inset-0 flex items-center justify-center"
            :class="{ 'zoom-constraining': constraining, 'touch-none': mdBreakpoint }"
            @panned="onZoomPan"
            @zoom="onZoomPan"
            @dblclick="onDoubleClick"
            @touchstart="onTouchStart"
            @touchend="onTouchEnd"
          >
            <div ref="frameRef" :data-stage-zoom="zoomId" class="trace-frame" :style="{ '--picture-w': picture.w, '--picture-h': picture.h }">
              <slot name="picture" />
            </div>
          </VueZoomable>

          <slot name="overlay" />

          <div v-if="minimapStyle" class="zoom-minimap z-[5]" :style="minimapBoxStyle ?? undefined">
            <div class="zoom-minimap-viewport" :style="minimapStyle" />
          </div>
        </div>

        <div class="trace-bar dark-mode">
          <slot name="bar" />
        </div>

        <div class="relative shrink-0">
          <slot name="earlier" />
          <div ref="stripRef" class="trace-strip" @scroll.passive="emit('stripScroll')">
            <slot name="strip" />
          </div>
        </div>
      </div>

      <div class="trace-details px-4 py-3" :class="{ 'pb-safe-offset-3': mdBreakpoint }">
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import VueZoomable from 'vue-zoomable';

import { randomLetter } from '@/common/utils.js';
import { TRACE_THUMB_GAP } from './types.js';

import type { CuiTraceViewEmits, CuiTraceViewProps } from './types.js';

withDefaults(defineProps<CuiTraceViewProps>(), {
  picture: () => ({ w: 16, h: 9 }),
  stage: undefined,
  media: true,
});

const emit = defineEmits<CuiTraceViewEmits>();

const { mdBreakpoint } = useSharedCuiBreakpoint();

const zoomId = randomLetter();
const stripGap = `${TRACE_THUMB_GAP}px`;

const stageRef = useTemplateRef<HTMLElement>('stageRef');
const frameRef = useTemplateRef<HTMLElement>('frameRef');
const stripRef = useTemplateRef<HTMLElement>('stripRef');

const { zoom, pan, constraining, minimapStyle, minimapBoxStyle, onZoomPan, onDoubleClick, onTouchStart, onTouchEnd, reset } = useStageZoom(stageRef, frameRef);

function showThumb(index: number, behavior: ScrollBehavior = 'smooth'): void {
  const thumb = stripRef.value?.children[index];
  thumb?.scrollIntoView({ block: 'nearest', inline: 'center', behavior });
}

function closesBySwipe(target: Node): boolean {
  return zoom.value <= 1 && Boolean(stageRef.value?.contains(target));
}

useEventListener(
  stripRef,
  'wheel',
  (e: WheelEvent) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      stripRef.value?.scrollBy({ left: e.deltaY });
    }
  },
  { passive: false },
);

defineExpose({
  strip: stripRef,
  showThumb,
  closesBySwipe,
  resetZoom: reset,
});
</script>

<style scoped>
.trace {
  container: trace / size;
}

.trace-body {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.trace-media {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  min-width: 0;
  background: #000;
}

.trace-stage {
  position: relative;
  height: clamp(140px, calc(100cqw * var(--stage-h) / var(--stage-w)), 50cqh);
  overflow: hidden;
  container-type: size;
}

.trace-frame {
  position: relative;
  width: min(100cqw, calc(100cqh * var(--picture-w) / var(--picture-h)));
  height: min(100cqh, calc(100cqw * var(--picture-h) / var(--picture-w)));
}

.trace-bar {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 0.5rem;
  height: 44px;
  padding: 0 0.75rem;
  overflow: hidden;
  white-space: nowrap;
}

.trace-bar :deep(.p-button) {
  flex-shrink: 0;
  height: 36px;
  min-width: 36px;
  padding: 0 0.5rem;
  border-radius: 8px;
}

.trace-strip {
  display: flex;
  gap: v-bind(stripGap);
  padding: 0 1rem 0.75rem;
  overflow-x: auto;
  scrollbar-width: none;
}

.trace-strip::-webkit-scrollbar {
  display: none;
}

.trace-details {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.zoom-constraining :deep(> *) {
  transition: transform 0.15s ease-out !important;
}

@container trace (min-width: 600px) and (min-aspect-ratio: 5 / 4) {
  .trace-body {
    flex-direction: row;
  }

  .trace-media {
    flex: 1;
  }

  .trace-stage {
    flex: 1;
    height: auto;
    min-height: 0;
  }

  .trace-media + .trace-details {
    flex: none;
    width: clamp(280px, 36cqw, 440px);
    height: 100%;
  }
}
</style>
