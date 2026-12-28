import { attributeThumbnails, getPrimaryType, resolveThumbnail, thumbnailToUrl, useEventPictures } from '@camera.ui/nvr';

import { pictureCaption } from '@/common/eventLabels.js';
import { segmentLabel } from '@/utils/eventAnchor.js';
import { onlyFace } from '@/utils/eventFace.js';

import type { RecordedEvent } from '@camera.ui/nvr';
import type { FaceTarget } from '@/utils/eventFace.js';

export interface EventCarouselImage {
  url: string;
  label?: string;
  type: string;
  crop: boolean;
  faceSeg?: number;
  attrIndex?: number;
}

export function useEventCarousel(event: () => RecordedEvent, segIndex: () => number | undefined, active?: () => boolean) {
  const { pictures, state } = useEventPictures(
    event,
    () => [
      { kind: 'cover', segIndex: segIndex() },
      { kind: 'tiles', segIndex: segIndex() },
    ],
    active,
  );

  const picked = ref(0);
  const corrected = shallowRef<FaceTarget>();

  const primary = computed(() => (pictures.value ? resolveThumbnail(pictures.value, event(), 'card', segIndex()) : null));
  const primaryType = computed(() => primary.value?.type ?? getPrimaryType(event()));
  const shownSegIndex = computed(() => segIndex() ?? primary.value?.segIndex);

  const images = computed<EventCarouselImage[]>(() => {
    const thumbs = pictures.value;
    const sceneUrl = primary.value?.url;
    if (!thumbs || !sceneUrl) return [];

    const list: EventCarouselImage[] = [{ url: sceneUrl, label: primary.value?.label, type: primaryType.value, crop: false }];
    for (const tile of attributeThumbnails(thumbs, segIndex(), event())) {
      if (list.some((image) => image.url === tile.url)) continue;
      list.push({ url: tile.url, label: tile.label, type: tile.type, crop: true, faceSeg: tile.seg ?? -1, attrIndex: tile.attrIndex });
    }
    if (segIndex() === undefined) {
      for (const key of Object.keys(thumbs.cards ?? thumbs.strips ?? {}).sort((a, b) => Number(a) - Number(b))) {
        const url = thumbnailToUrl(thumbs.cards?.[key] ?? thumbs.strips?.[key]);
        if (!url || list.some((image) => image.url === url)) continue;
        const label = segmentLabel(event(), key);
        list.push({ url, label, type: label, crop: false });
      }
    }
    return list.length > 1 ? list : [];
  });

  const activeIndex = computed(() => Math.min(picked.value, Math.max(images.value.length - 1, 0)));
  const activeImage = computed<EventCarouselImage | undefined>(() => images.value[activeIndex.value]);
  const cropShown = computed(() => Boolean(activeImage.value?.crop));
  const displayUrl = computed(() => activeImage.value?.url ?? primary.value?.url);
  const caption = computed(() => (activeImage.value ? pictureCaption(activeImage.value) : primary.value?.label));

  const face = computed<FaceTarget | undefined>(() => {
    const image = activeImage.value;
    if (image?.crop) return image.type === 'face' ? { seg: image.faceSeg ?? -1, label: image.label || 'unknown', attrIndex: image.attrIndex } : undefined;
    return activeIndex.value === 0 ? onlyFace(event(), shownSegIndex.value) : undefined;
  });

  function show(index: number): void {
    corrected.value = undefined;
    picked.value = index;
  }

  function step(delta: number): void {
    const count = images.value.length;
    if (count) show((activeIndex.value + delta + count) % count);
  }

  function followFace(target: FaceTarget): void {
    corrected.value = target;
  }

  watch(images, (list) => {
    const target = corrected.value;
    if (!target) return;
    const index = list.findIndex(
      (image) => image.crop && image.faceSeg === target.seg && (target.attrIndex === undefined ? image.label === target.label : image.attrIndex === target.attrIndex),
    );
    if (index >= 0) show(index);
  });

  return { state, primary, primaryType, shownSegIndex, images, activeIndex, activeImage, cropShown, displayUrl, caption, face, show, step, followFace };
}
