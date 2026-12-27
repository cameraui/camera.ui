import type { MaybeRefOrGetter, Ref } from 'vue';

const MAX_ZOOM = 5;

const DOUBLE_TAP_DELAY = 300;
const DOUBLE_TAP_DISTANCE = 50;

export interface ScreenInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ZoomStage {
  width: number;
  height: number;
  covered: number;
  insets: ScreenInsets;
}

export interface ResizableZoomOptions {
  container: Readonly<Ref<HTMLElement | null>>;
  content: Readonly<Ref<HTMLElement | null>>;
  aspectRatio: MaybeRefOrGetter<string>;
  enabled: MaybeRefOrGetter<boolean>;
  zoom?: Ref<number>;
  pan?: Ref<{ x: number; y: number }>;
  canDoubleTap?: () => boolean;
  onDoubleTap?: (clientX: number, clientY: number) => void;
  stage?: () => ZoomStage | undefined;
  frame?: () => number | undefined;
  locked?: () => boolean;
}

export function useResizableZoom(options: ResizableZoomOptions) {
  const {
    container,
    content,
    aspectRatio,
    enabled,
    canDoubleTap = () => true,
    onDoubleTap,
    stage = () => undefined,
    frame = () => undefined,
    locked = () => false,
  } = options;
  const zoom = options.zoom ?? ref(1);
  const pan = options.pan ?? ref({ x: 0, y: 0 });
  const zoomingIn = ref(false);
  const panning = ref(false);
  const resizing = ref(false);
  const animating = ref(false);

  const { width: containerWidth, height: containerHeight } = useElementSize(container);
  const { width: measuredWidth, height: measuredHeight } = useElementSize(content);
  const { height: windowHeight } = useSharedWindowSize();

  let resizeStartY = 0;
  let resizeStartZoom = 1;
  let panMoved = false;
  let panStartPos = { x: 0, y: 0 };
  let panStartValue = { x: 0, y: 0 };
  let pinching = false;
  let pinchStartDistance = 0;
  let pinchStartZoom = 1;
  let pinchStartPan = { x: 0, y: 0 };
  let pinchStartOffset = { x: 0, y: 0 };
  let origin = { x: 0, y: 0 };
  let animationTimer: ReturnType<typeof setTimeout> | undefined;
  let tapTime = 0;
  let tapPos = { x: 0, y: 0 };

  const aspect = computed(() => {
    const [w, h] = toValue(aspectRatio).split('/');
    return { w: parseFloat(w) || 16, h: parseFloat(h) || 9 };
  });

  const fullscreen = computed(stage);

  const frameHeight = computed(() => {
    const ratio = frame();
    return ratio ? Math.min(containerWidth.value / ratio, windowHeight.value * 0.5) : 0;
  });

  const baseHeight = computed(() => {
    if (fullscreen.value) return Math.min(fullscreen.value.height, fullscreen.value.width * (aspect.value.h / aspect.value.w));
    const width = containerWidth.value;
    if (!width) return 0;
    const height = Math.min(width * (aspect.value.h / aspect.value.w), windowHeight.value * 0.5);
    return frameHeight.value ? Math.min(height, frameHeight.value) : height;
  });

  const maxHeight = computed(() => fullscreen.value?.height ?? windowHeight.value * 0.6);

  const maxZoom = computed(() => {
    if (fullscreen.value || !baseHeight.value) return MAX_ZOOM;
    return Math.max(1, Math.min(MAX_ZOOM, maxHeight.value / baseHeight.value));
  });

  const baseWidth = computed(() => Math.min(fullscreen.value?.width ?? containerWidth.value, baseHeight.value * (aspect.value.w / aspect.value.h)));

  const interacting = computed(() => panning.value || resizing.value);

  const containerStyle = computed(() => {
    if (!toValue(enabled) || !baseHeight.value) return undefined;
    if (fullscreen.value) return { marginBottom: `${fullscreen.value.height - heightAt(zoom.value) - 2 * topAt(zoom.value)}px` };
    return { height: `${heightAt(zoom.value)}px` };
  });

  const contentStyle = computed(() => {
    if (!toValue(enabled) || !baseHeight.value) return undefined;
    const style = { width: `${baseWidth.value}px`, height: `${baseHeight.value}px` };
    if (zoom.value <= 1) return style;
    return {
      ...style,
      transform: `scale(${zoom.value}) translate(${pan.value.x / zoom.value}px, ${pan.value.y / zoom.value}px)`,
      transformOrigin: 'center center',
      willChange: 'transform',
    };
  });

  const minimapStyle = computed(() => {
    const level = zoom.value;
    const cw = containerWidth.value;
    const ch = containerHeight.value;
    const width = measuredWidth.value;
    const height = measuredHeight.value;
    if (level <= 1 || !cw || !ch || !width || !height) return null;

    const scaledWidth = width * level;
    const scaledHeight = height * level;
    const canPanX = scaledWidth > cw;
    const canPanY = scaledHeight > ch;
    return {
      width: `${canPanX ? (cw / scaledWidth) * 100 : 100}%`,
      height: `${canPanY ? (ch / scaledHeight) * 100 : 100}%`,
      left: `${canPanX ? ((1 - cw / scaledWidth) / 2) * 100 - (pan.value.x / scaledWidth) * 100 : 0}%`,
      top: `${canPanY ? ((1 - ch / scaledHeight) / 2) * 100 - (pan.value.y / scaledHeight) * 100 : 0}%`,
    };
  });

  const bleed = computed<ScreenInsets>(() => {
    if (!fullscreen.value || zoom.value <= 1) return { top: 0, right: 0, bottom: 0, left: 0 };
    const { insets } = fullscreen.value;
    const overX = (baseWidth.value * zoom.value - widthAt(zoom.value)) / 2;
    const overY = (baseHeight.value * zoom.value - heightAt(zoom.value)) / 2;
    return {
      top: Math.max(0, Math.min(insets.top, overY - pan.value.y)),
      right: Math.max(0, Math.min(insets.right, overX + pan.value.x)),
      bottom: Math.max(0, Math.min(insets.bottom, overY + pan.value.y)),
      left: Math.max(0, Math.min(insets.left, overX - pan.value.x)),
    };
  });

  function heightAt(level: number): number {
    // the container grows a frame later, so the height comes from the model, not the DOM
    return Math.min(Math.max(baseHeight.value * level, frameHeight.value), maxHeight.value);
  }

  function widthAt(level: number): number {
    return fullscreen.value ? Math.min(fullscreen.value.width, baseWidth.value * level) : containerWidth.value;
  }

  function topAt(level: number): number {
    if (!fullscreen.value) return 0;
    const free = fullscreen.value.height - heightAt(level);
    return Math.max(0, Math.min(free / 2, free - fullscreen.value.covered));
  }

  function coveredAt(level: number): number {
    if (!fullscreen.value) return 0;
    return Math.max(0, topAt(level) + heightAt(level) - (fullscreen.value.height - fullscreen.value.covered));
  }

  function panRange(over: number, extra: number, before: number, after: number) {
    // a picture too small to fill the screen moves towards its middle while it grows
    const fill = before + after ? Math.min(1, (2 * over + extra) / (before + after)) : 0;
    return { min: -over - extra + after * fill, max: over - before * fill };
  }

  function constrain(value: { x: number; y: number }, level: number) {
    const width = widthAt(level);
    if (!width || !baseHeight.value || level <= 1) return { x: 0, y: 0 };
    const modelled = fullscreen.value || frameHeight.value;
    const pictureWidth = modelled ? baseWidth.value : measuredWidth.value;
    const pictureHeight = modelled ? baseHeight.value : measuredHeight.value;
    const maxX = Math.max(0, (pictureWidth * level - width) / 2);
    const maxY = Math.max(0, (pictureHeight * level - heightAt(level)) / 2);
    const covered = coveredAt(level);
    const insets = fullscreen.value?.insets;
    const x = panRange(maxX, 0, insets?.left ?? 0, insets?.right ?? 0);
    const y = panRange(maxY, Math.min(covered, pictureHeight * (level - 1)), insets?.top ?? 0, covered ? 0 : (insets?.bottom ?? 0));
    return {
      x: Math.max(x.min, Math.min(x.max, value.x)),
      y: Math.max(y.min, Math.min(y.max, value.y)),
    };
  }

  function measureOrigin(): void {
    const rect = container.value?.getBoundingClientRect();
    if (rect) origin = { x: rect.left + rect.width / 2, y: rect.top - topAt(zoom.value) };
  }

  function offsetAt(point: { x: number; y: number }, level: number) {
    return { x: point.x - origin.x, y: point.y - origin.y - topAt(level) - heightAt(level) / 2 };
  }

  function zoomAround(point: { x: number; y: number }, level: number, from: { zoom: number; pan: { x: number; y: number }; offset: { x: number; y: number } }): void {
    const ratio = level / from.zoom;
    const offset = offsetAt(point, level);
    zoom.value = level;
    pan.value = constrain({ x: offset.x - (from.offset.x - from.pan.x) * ratio, y: offset.y - (from.offset.y - from.pan.y) * ratio }, level);
  }

  function animate(): void {
    clearTimeout(animationTimer);
    animating.value = true;
    animationTimer = setTimeout(stopAnimation, 220);
  }

  function stopAnimation(): void {
    clearTimeout(animationTimer);
    animating.value = false;
  }

  function reset(): void {
    zoom.value = 1;
    pan.value = { x: 0, y: 0 };
    zoomingIn.value = false;
  }

  function touchDistance(touches: TouchList): number {
    return Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
  }

  function touchCenter(touches: TouchList): { x: number; y: number } {
    return { x: (touches[0].clientX + touches[1].clientX) / 2, y: (touches[0].clientY + touches[1].clientY) / 2 };
  }

  function onTouchStart(event: TouchEvent): void {
    if (!toValue(enabled) || locked()) return;
    panMoved = false;
    stopAnimation();

    if (event.touches.length === 2) {
      panning.value = false;
      pinching = true;
      pinchStartDistance = touchDistance(event.touches);
      pinchStartZoom = zoom.value;
      pinchStartPan = { ...pan.value };
      measureOrigin();
      pinchStartOffset = offsetAt(touchCenter(event.touches), zoom.value);
      return;
    }

    if (event.touches.length === 1 && zoom.value > 1) {
      panning.value = true;
      panStartPos = { x: event.touches[0].clientX, y: event.touches[0].clientY };
      panStartValue = { ...pan.value };
    }
  }

  function onTouchMove(event: TouchEvent): void {
    if (!toValue(enabled)) return;

    if (pinching && event.touches.length === 2) {
      event.preventDefault();
      const next = Math.max(1, Math.min(maxZoom.value, pinchStartZoom * (touchDistance(event.touches) / pinchStartDistance)));
      if (next > zoom.value) zoomingIn.value = true;
      zoomAround(touchCenter(event.touches), next, { zoom: pinchStartZoom, pan: pinchStartPan, offset: pinchStartOffset });
      return;
    }

    if (panning.value && event.touches.length === 1) {
      const deltaX = event.touches[0].clientX - panStartPos.x;
      const deltaY = event.touches[0].clientY - panStartPos.y;
      if (Math.abs(deltaX) > 10 || Math.abs(deltaY) > 10) panMoved = true;
      pan.value = constrain({ x: panStartValue.x + deltaX, y: panStartValue.y + deltaY }, zoom.value);
    }
  }

  function onTouchEnd(event: TouchEvent): void {
    if (event.touches.length === 1 && pinching) {
      pinching = false;
      zoomingIn.value = false;
      if (zoom.value > 1) {
        panning.value = true;
        panMoved = false;
        panStartPos = { x: event.touches[0].clientX, y: event.touches[0].clientY };
        panStartValue = { ...pan.value };
      }
      return;
    }

    if (event.touches.length === 0 && event.changedTouches.length === 1 && !panMoved && !pinching) {
      const touch = event.changedTouches[0];
      const now = Date.now();
      const dist = Math.hypot(touch.clientX - tapPos.x, touch.clientY - tapPos.y);
      if (now - tapTime < DOUBLE_TAP_DELAY && dist < DOUBLE_TAP_DISTANCE) {
        if (!toValue(enabled)) onDoubleTap?.(touch.clientX, touch.clientY);
        else if (canDoubleTap()) toggleAt(touch.clientX, touch.clientY);
        tapTime = 0;
        tapPos = { x: 0, y: 0 };
      } else {
        tapTime = now;
        tapPos = { x: touch.clientX, y: touch.clientY };
      }
    }

    panning.value = false;
    panMoved = false;
    pinching = false;
    zoomingIn.value = false;
  }

  function onDoubleClick(event: MouseEvent): void {
    if (!toValue(enabled) || !canDoubleTap()) return;
    event.preventDefault();
    event.stopPropagation();
    toggleAt(event.clientX, event.clientY);
  }

  function toggleAt(clientX: number, clientY: number): void {
    if (fullscreen.value) {
      if (locked()) return;
      animate();
      measureOrigin();
      const point = { x: clientX, y: clientY };
      if (zoom.value > 1.01) reset();
      else zoomAround(point, maxZoom.value, { zoom: zoom.value, pan: pan.value, offset: offsetAt(point, zoom.value) });
      return;
    }
    if (zoom.value > 1.01) {
      reset();
      return;
    }
    const rect = container.value?.getBoundingClientRect();
    if (!rect) return;

    const level = maxZoom.value;
    const offsetX = (rect.width / 2 - (clientX - rect.left)) * (level - 1);
    zoomingIn.value = true;
    zoom.value = level;
    pan.value = constrain({ x: offsetX, y: 0 }, level);
    setTimeout(() => (zoomingIn.value = false), 200);
  }

  function onMouseDown(event: MouseEvent): void {
    if (!toValue(enabled) || zoom.value <= 1 || locked()) return;
    stopMousePan();
    panning.value = true;
    panStartPos = { x: event.clientX, y: event.clientY };
    panStartValue = { ...pan.value };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', stopMousePan);
  }

  function onMouseMove(event: MouseEvent): void {
    if (!panning.value) return;
    pan.value = constrain({ x: panStartValue.x + event.clientX - panStartPos.x, y: panStartValue.y + event.clientY - panStartPos.y }, zoom.value);
  }

  function stopMousePan(): void {
    panning.value = false;
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', stopMousePan);
  }

  function onWheel(event: WheelEvent): void {
    if (!toValue(enabled) || locked()) return;
    event.preventDefault();
    if (fullscreen.value) {
      wheelAt(event);
      return;
    }
    let next = Math.max(1, Math.min(maxZoom.value, zoom.value - event.deltaY * 0.002));
    if (next < 1.02) next = 1;
    if (next === zoom.value) return;

    const previous = zoom.value;
    if (next <= 1) {
      reset();
    } else if (next < previous && previous > 1) {
      // shrink pan with the zoom so no stale offset is left
      const scale = (next - 1) / (previous - 1);
      zoom.value = next;
      pan.value = constrain({ x: pan.value.x * scale, y: pan.value.y * scale }, next);
    } else {
      zoom.value = next;
    }
  }

  function wheelAt(event: WheelEvent): void {
    // a trackpad pinch arrives as a wheel with ctrl and much smaller steps
    const speed = event.ctrlKey ? 0.01 : 0.003;
    const next = Math.max(1, Math.min(maxZoom.value, zoom.value * Math.exp(-event.deltaY * speed)));
    const point = { x: event.clientX, y: event.clientY };
    stopAnimation();
    measureOrigin();
    zoomAround(point, next, { zoom: zoom.value, pan: pan.value, offset: offsetAt(point, zoom.value) });
  }

  function onResizeStart(event: MouseEvent): void {
    if (!toValue(enabled)) return;
    resizing.value = true;
    resizeStartY = event.clientY;
    resizeStartZoom = zoom.value;
    document.addEventListener('mousemove', onResizeMove);
    document.addEventListener('mouseup', stopResize);
  }

  function onResizeTouchStart(event: TouchEvent): void {
    if (!toValue(enabled)) return;
    resizing.value = true;
    resizeStartY = event.touches[0].clientY;
    resizeStartZoom = zoom.value;
    document.addEventListener('touchmove', onResizeTouchMove, { passive: false });
    document.addEventListener('touchend', stopResize);
  }

  function resizeTo(clientY: number): void {
    if (!baseHeight.value) return;
    zoom.value = Math.max(1, Math.min(maxZoom.value, resizeStartZoom + (clientY - resizeStartY) / baseHeight.value));
    pan.value = constrain(pan.value, zoom.value);
  }

  function onResizeMove(event: MouseEvent): void {
    if (resizing.value) resizeTo(event.clientY);
  }

  function onResizeTouchMove(event: TouchEvent): void {
    if (!resizing.value) return;
    event.preventDefault();
    resizeTo(event.touches[0].clientY);
  }

  function stopResize(): void {
    resizing.value = false;
    document.removeEventListener('mousemove', onResizeMove);
    document.removeEventListener('mouseup', stopResize);
    document.removeEventListener('touchmove', onResizeTouchMove);
    document.removeEventListener('touchend', stopResize);
  }

  watch(
    () => toValue(enabled),
    (on) => {
      stopMousePan();
      stopResize();
      pinching = false;
      // a zoom from the other layout carries over, the box grows with it
      if (on && zoom.value > 1) return;
      reset();
    },
  );

  watch(fullscreen, (now, before) => {
    if (Boolean(now) !== Boolean(before)) reset();
  });

  watch([maxZoom, containerWidth, measuredWidth, fullscreen], ([max]) => {
    if (!toValue(enabled) || zoom.value <= 1) return;
    const level = Math.min(zoom.value, max);
    zoom.value = level;
    pan.value = constrain(pan.value, level);
  });

  useEventListener(window, 'blur', () => {
    stopMousePan();
    stopResize();
  });

  tryOnScopeDispose(() => {
    stopAnimation();
    stopMousePan();
    stopResize();
  });

  return {
    zoom,
    pan,
    zoomingIn,
    interacting,
    animating,
    maxZoom,
    baseWidth,
    baseHeight,
    covered: computed(() => coveredAt(zoom.value)),
    bleed,
    containerStyle,
    contentStyle,
    minimapStyle,
    reset,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onDoubleClick,
    onMouseDown,
    onWheel,
    onResizeStart,
    onResizeTouchStart,
  };
}
