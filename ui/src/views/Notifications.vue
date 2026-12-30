<template>
  <div class="flex flex-col h-full min-h-0">
    <DefineRow v-slot="{ item, series, nested }">
      <CuiSwipeRow
        :data-notification-id="item.id"
        :right-label="item.seenAt == null ? t('notification_center.list.mark_read') : t('notification_center.list.mark_unread')"
        :left-label="t('common.action.delete')"
      >
        <div
          class="notification-row group flex gap-3 sm:gap-4 px-2 cursor-pointer select-none"
          :class="[nested ? 'py-2 items-center' : 'py-3 items-start', { 'notification-row-active': isActive(item) }]"
          @click="onRowClick(item, $event)"
        >
          <CuiSelectMark v-if="selectionMode" :selected="selectedIds.has(item.id)" class="self-center" />

          <span class="hidden sm:block min-w-11 shrink-0 whitespace-nowrap text-xs text-muted tabular-nums" :class="{ 'pt-0.5': !nested }">{{
            formatTime(item.createdAt)
          }}</span>

          <div
            class="relative flex items-center justify-center w-16 aspect-video rounded-lg overflow-hidden shrink-0"
            :class="[imageOf(item) ? 'bg-black' : tileClass(item), { 'ring-2 ring-red-500': isAlarm(item) }]"
          >
            <img v-if="imageOf(item)" :src="imageOf(item)" alt="" loading="lazy" decoding="async" class="w-full h-full object-cover" />
            <component :is="sourceOf(item).icon" v-else class="w-4.5 h-4.5" />
            <span v-if="videoOf(item)" class="absolute right-0.5 bottom-0.5 flex items-center justify-center w-3.5 h-3.5 rounded-full bg-black/60 text-white">
              <i-mdi:play class="w-2.5 h-2.5" />
            </span>
          </div>

          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-1.5">
              <span v-if="severityIcon(item)" v-tooltip.top="{ value: severityLabel(item) }" class="flex shrink-0">
                <component :is="severityIcon(item)" class="w-4 h-4" :class="severityTextClass(item)" />
              </span>
              <span v-if="nested" class="text-sm truncate text-color">{{ summaryOf(item) || item.title }}</span>
              <span v-else class="text-sm truncate text-color" :class="item.seenAt == null ? 'font-semibold' : 'font-medium'">{{ item.title }}</span>
              <span v-if="hasUnread(item, series)" class="w-2 h-2 rounded-full bg-primary-500 shrink-0" />
              <span class="ml-auto pl-2 flex items-center gap-1 shrink-0 text-xs text-muted">
                <template v-if="!nested && showsSource(item)">
                  <span class="max-w-28 sm:max-w-48 truncate">{{ sourceOf(item).label }}</span>
                  <span class="sm:hidden">·</span>
                </template>
                <span class="sm:hidden tabular-nums">{{ formatTime(item.createdAt) }}</span>
              </span>
            </div>
            <template v-if="!nested">
              <p v-if="summaryOf(item)" class="text-[13px] text-muted line-clamp-2 mt-0.5" data-lift-full>{{ summaryOf(item) }}</p>
              <p v-if="detailOf(item)" hidden class="text-[13px] text-muted whitespace-pre-line mt-1" data-lift-reveal>{{ detailOf(item) }}</p>
              <p v-if="occurrencesOf(item)" class="text-xs text-muted mt-0.5">{{ occurrencesOf(item) }}</p>
              <span
                v-if="series?.length"
                class="inline-flex items-center gap-0.5 mt-1 text-xs font-medium text-primary cursor-pointer"
                @click.stop="toggleSeries(item.id)"
              >
                {{ t('notification_center.list.more_of_series', { count: series.length }) }}
                <i-mdi:chevron-down class="w-4 h-4 transition-transform duration-200" :class="{ 'rotate-180': expandedIds.has(item.id) }" />
              </span>
            </template>
          </div>
        </div>
      </CuiSwipeRow>
    </DefineRow>

    <h1 v-if="!phoneChrome" class="page-title">
      {{ t('common.noun.notifications') }}
    </h1>

    <CuiTopbarSlot position="left">
      <CuiTopbarBack fallback="/home" />
    </CuiTopbarSlot>

    <div class="flex gap-2 mb-4">
      <InputGroup class="flex-1">
        <IconField class="flex-1">
          <InputIcon>
            <i-carbon:search class="w-4 h-4" />
          </InputIcon>
          <InputText v-model="searchQuery" :placeholder="t('notification_center.list.search')" class="w-full" />
        </IconField>
        <InputGroupAddon>
          <Button severity="secondary" text :class="activeFilter === 'all' ? 'text-color' : 'text-primary'" @click="openFilterMenu">
            <template #icon>
              <i-mdi:filter-variant class="w-4 h-4" />
            </template>
          </Button>
        </InputGroupAddon>
        <InputGroupAddon v-if="sourcePicker">
          <Button severity="secondary" text :class="activeSource ? 'text-primary' : 'text-color'" @click="openSourceMenu">
            <template #icon>
              <component :is="activeFilter === 'cameras' ? CameraIcon : PluginIcon" class="w-4 h-4" />
            </template>
          </Button>
        </InputGroupAddon>
      </InputGroup>
      <Button
        v-tooltip.left="{ value: t('quick_actions.mute.action') }"
        severity="secondary"
        outlined
        class="cui-button cui-button-field shrink-0"
        :class="{ 'text-primary': mutedUntil }"
        @click="muteMenuRef?.toggleMenu($event)"
      >
        <template #icon>
          <i-mdi:bell-off-outline class="w-4.5 h-4.5" />
        </template>
      </Button>
      <Button
        v-tooltip.left="{ value: t('notification_center.list.settings') }"
        severity="secondary"
        outlined
        class="cui-button cui-button-field shrink-0"
        @click="$router.push('/settings/notifications')"
      >
        <template #icon>
          <i-carbon:settings class="w-4.5 h-4.5" />
        </template>
      </Button>
    </div>

    <CuiNotificationMuted class="mb-4" />

    <div class="flex flex-1 min-h-0 gap-4">
      <div class="relative flex-1 min-w-0">
        <div ref="listRef" class="h-full overflow-y-auto overscroll-contain pb-[var(--cui-bottom-gap)]">
          <Transition name="fade-2" mode="out-in">
            <div v-if="groups.length" key="content" class="flex flex-col gap-4" @vue:mounted="returnToPlace">
              <section v-for="group in groups" :key="group.key" :data-day="group.label" :class="{ 'notification-day': !returned }">
                <span class="card-title text-color">{{ group.label }}</span>
                <div class="notification-rows flex flex-col">
                  <div
                    v-for="row in group.rows"
                    :key="row.head.id"
                    :class="{ 'notification-group-open': row.series.length && expandedIds.has(row.head.id), 'notification-group-active': isActive(row.head) }"
                  >
                    <ReuseRow :item="row.head" :series="row.series" />
                    <div v-if="row.series.length && expandedIds.has(row.head.id)" class="ml-4 mb-2 border-l-2 border-primary-500/30">
                      <ReuseRow v-for="child in row.series" :key="child.id" :item="child" :nested="true" />
                    </div>
                  </div>
                </div>
              </section>
              <div v-if="loading" class="flex justify-center py-2">
                <ProgressSpinner stroke-width="5" class="w-[30px] h-[30px]" />
              </div>
            </div>

            <div v-else-if="loading" key="loading" class="flex justify-center py-20">
              <ProgressSpinner stroke-width="5" class="w-[30px] h-[30px]" />
            </div>

            <CuiEmptyState
              v-else
              key="empty"
              class="h-full"
              :title="t('notification_center.list.empty')"
              :hint="activeFilter !== 'all' || appliedQuery ? t('notification_center.list.no_matches_hint') : t('notification_center.list.empty_hint')"
            >
              <template #icon>
                <i-mdi:bell-outline />
              </template>
            </CuiEmptyState>
          </Transition>
        </div>

        <div class="absolute top-2 left-1/2 -translate-x-1/2 z-2 flex flex-col items-center gap-2 pointer-events-none">
          <Transition name="fade-2">
            <span v-if="stuckDay" class="px-3 py-1 rounded-full text-xs font-medium text-color bg-(--card-background) border border-color shadow-md whitespace-nowrap">
              {{ stuckDay }}
            </span>
          </Transition>
          <Transition name="slide-down">
            <Button
              v-if="incoming.length"
              rounded
              class="cui-button-small shadow-md pointer-events-auto"
              :label="t('notification_center.list.new_count', { count: incoming.length })"
              @click="showIncoming"
            >
              <template #icon>
                <i-mdi:arrow-up class="w-4 h-4" />
              </template>
            </Button>
          </Transition>
        </div>
      </div>

      <Transition name="slide-left">
        <div v-if="selected && !mdBreakpoint" class="w-[340px] xl:w-[420px] shrink-0 pb-[var(--cui-bottom-gap)]">
          <Card class="cui-card" :pt="{ body: { class: 'p-0 gap-0' } }">
            <template #content>
              <div class="h-full overflow-y-auto overscroll-contain">
                <CuiNotificationDetail :notification="selected" closable @close="center.close()" @toggle-seen="toggleSeen" @remove="deleteItem" />
              </div>
            </template>
          </Card>
        </div>
      </Transition>
    </div>

    <CuiBottomSheet v-model="sheetOpen">
      <div class="-mx-4">
        <CuiNotificationDetail v-if="selected" :notification="selected" @navigate="sheetOpen = false" @toggle-seen="toggleSeen" @remove="deleteItem" />
      </div>
    </CuiBottomSheet>

    <CuiMenu ref="filterMenuRef" :items="filterMenuItems" :popover="menuPopover" />
    <CuiMenu ref="sourceMenuRef" :items="sourceMenuItems" :popover="menuPopover" />
    <CuiMenu ref="muteMenuRef" :items="muteMenuItems" :popover="menuPopover" />

    <CuiFloatingButtonGroup v-if="items.length || selectionMode" :force-visible="selectionMode" :scroll-y="scrollY" :list="listRef">
      <CuiFabMenu
        v-model:open="selectionMode"
        :count="selectedIds.size"
        :label="t('notification_center.list.select')"
        :close-label="t('common.action.cancel_selection')"
        @select-all="!allSelected && toggleSelectAll()"
        @delete="selectedIds.size && deleteSelected()"
      >
        <CuiFloatingButton
          v-if="!selectedIds.size"
          :tooltip-props="{ value: t('notification_center.list.delete_all') }"
          :button-props="{ severity: 'secondary' }"
          :icon="CleanIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="deleteAll"
        />
        <CuiFloatingButton
          v-if="selectedIds.size"
          :tooltip-props="{ value: t('common.action.delete_selected') }"
          :button-props="{ severity: 'danger' }"
          :icon="TrashIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="deleteSelected"
        />
        <CuiFloatingButton
          v-if="selectedIds.size"
          :tooltip-props="{ value: t('notification_center.list.mark_selected_read') }"
          :button-props="{ severity: 'secondary' }"
          :icon="CheckIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="markSelectedRead"
        />
        <CuiFloatingButton
          :tooltip-props="{ value: allSelected ? t('common.action.deselect_all') : t('common.action.select_all') }"
          :button-props="{ severity: allSelected ? 'primary' : 'secondary' }"
          :icon="SelectAllIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="toggleSelectAll"
        />
      </CuiFabMenu>
      <CuiFloatingButton
        :tooltip-props="{ value: t('notification_center.list.mark_all_read') }"
        :button-props="{ class: 'text-white', disabled: !unread }"
        :icon="CheckAllIcon"
        :icon-props="{ width: '100%', height: '100%' }"
        @click="center.markSeen()"
      />
    </CuiFloatingButtonGroup>
  </div>
</template>

<script setup lang="ts">
import { NOTIFICATION_FILTERS, notificationBucket, notificationCameraId } from '@shared/types';
import CameraIcon from '~icons/bx/cctv';
import CleanIcon from '~icons/carbon/clean';
import SelectAllIcon from '~icons/fluent/select-all-on-20-filled';
import CheckIcon from '~icons/mdi/check';
import CheckAllIcon from '~icons/mdi/check-all';
import CheckCircleIcon from '~icons/mdi/check-circle-outline';
import TrashIcon from '~icons/mdi/delete-outline';
import PluginIcon from '~icons/mdi/puzzle-outline';

import { isSelectClick } from '@/common/entryMenu.js';
import { formatTime } from '@/common/format.js';
import CuiMenu from '@/components/CuiMenu/CuiMenu.vue';

import type { EntryMenuPreview } from '@/components/CuiEntryMenu/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { NotificationFilter, StoredNotification } from '@shared/types';

interface NotificationRow {
  head: StoredNotification;
  series: StoredNotification[];
}

interface NotificationGroup {
  key: string;
  label: string;
  rows: NotificationRow[];
}

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const { mdBreakpoint } = useSharedCuiBreakpoint();
const { phoneChrome } = useSharedCuiStates();
const { registerScrollToTop } = useCuiTopbarSlots();
const {
  confirmDeleteAll,
  entryItems,
  sourceOf,
  summaryOf,
  occurrencesOf,
  showsSource,
  imageOf,
  detailOf,
  menuPreview,
  videoOf,
  isAlarm,
  severityLabel,
  severityIcon,
  severityTextClass,
  tileClass,
  dayLabel,
} = useNotificationDisplay();
const { mutedUntil, muteLabel, muteFor, unmute } = useNotificationMute();
const activeFilter = useLocalStorage<NotificationFilter>('cui-notifications-filter', 'all');
const [DefineRow, ReuseRow] = createReusableTemplate<{ item: StoredNotification; series?: StoredNotification[]; nested?: boolean }>();

const SERIES_GAP = 5 * 60_000;
const menuPopover = { pt: { root: { class: 'min-w-56' } } };

const searchQuery = ref('');
const appliedQuery = ref('');
const activeSource = ref('');
const sheetOpen = ref(false);
const expandedIds = ref(new Set<string>());
const stuckDay = ref<string>();
const filterMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('filterMenuRef');
const sourceMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('sourceMenuRef');
const muteMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('muteMenuRef');
const listRef = useTemplateRef<HTMLElement>('listRef');

const center = useNotificationCenter({ filter: activeFilter, query: appliedQuery, source: activeSource, isAtTop: () => (listRef.value?.scrollTop ?? 0) <= 40 });
const { items, incoming, counts, sources, unread, loading, hasMore, selected } = center;

const filterMenuItems = computed<MenuItem[]>(() =>
  NOTIFICATION_FILTERS.map((key) => {
    const count = counts.value[key] ?? 0;
    return {
      key,
      label: t(`notification_center.filter.${key}`),
      badge: String(count),
      active: activeFilter.value === key,
      hide: key !== 'all' && key !== 'unread' && key !== activeFilter.value && !count,
      onClick: () => {
        activeFilter.value = key;
        activeSource.value = '';
      },
    };
  }),
);

const muteMenuItems = computed<MenuItem[]>(() => [
  ...(mutedUntil.value
    ? [
        {
          key: 'unmute',
          label: t('quick_actions.mute.unmute'),
          description: muteLabel('muted_until', mutedUntil.value),
          onClick: () => unmute(),
        },
      ]
    : []),
  ...MUTE_HOURS.map((hours) => ({
    key: String(hours),
    label: t('quick_actions.mute.for_hours', { count: hours }),
    onClick: () => muteFor(hours * 60),
  })),
  { key: 'no_end', label: t('quick_actions.mute.for_no_end'), onClick: () => muteFor() },
]);

const sourcePicker = computed(() => (activeFilter.value === 'cameras' || activeFilter.value === 'plugins') && (sources.value.length > 1 || !!activeSource.value));

const sourceMenuItems = computed<MenuItem[]>(() => [
  {
    key: 'all',
    label: t('notification_center.filter.all'),
    badge: String(counts.value[activeFilter.value] ?? 0),
    active: !activeSource.value,
    onClick: () => {
      activeSource.value = '';
    },
  },
  ...sources.value.map((source) => ({
    key: source.id,
    label: source.name,
    badge: String(source.count),
    active: activeSource.value === source.id,
    onClick: () => {
      activeSource.value = source.id;
    },
  })),
]);

const groups = computed<NotificationGroup[]>(() => {
  const byDay = new Map<string, StoredNotification[]>();
  for (const item of items.value) {
    const key = new Date(item.createdAt).toDateString();
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key)!.push(item);
  }
  return Array.from(byDay, ([key, dayItems]) => ({ key, label: dayLabel(dayItems[0].createdAt), rows: toRows(dayItems) }));
});

const { selectionMode, selectedIds, allSelected, exitSelectionMode, toggleSelectAll, toggleSelection } = useCardSelection(items, (item) => item.id);

const wholeListSelected = computed(() => allSelected.value && activeFilter.value === 'all' && !searchQuery.value && !activeSource.value);

const { y: scrollY } = useScroll(listRef, { throttle: 100 });

registerScrollToTop(() => listRef.value?.scrollTo({ top: 0, behavior: 'smooth' }));

const { reset: checkLoadMore } = useInfiniteScroll(listRef, center.loadMore, { distance: 400, canLoadMore: () => hasMore.value });

useEventListener(listRef, 'scroll', updateStuckDay, { passive: true });

let place = useReturnPlace(topRow);
const returned = !!place;

function topRow() {
  const list = listRef.value;
  if (!list?.scrollTop) return undefined;
  const { top } = list.getBoundingClientRect();
  const row = headRows(list).find((el) => el.getBoundingClientRect().bottom > top);
  return row && { id: row.dataset.notificationId, offset: row.getBoundingClientRect().top - top, loaded: items.value.length };
}

function returnToPlace() {
  const list = listRef.value;
  const row = list && place && headRows(list).find((el) => el.dataset.notificationId === place?.id);
  if (!list || !row || !place) return;
  row.scrollIntoView({ block: 'start' });
  list.scrollTop -= place.offset;
  place = undefined;
}

function headRows(list: HTMLElement): HTMLElement[] {
  return Array.from(list.querySelectorAll<HTMLElement>('.notification-rows > div > [data-notification-id]'));
}

function openFilterMenu(event: Event) {
  center.refreshCounts();
  filterMenuRef.value?.toggleMenu(event);
}

function openSourceMenu(event: Event) {
  center.refreshCounts();
  sourceMenuRef.value?.toggleMenu(event);
}

function showIncoming() {
  if ((listRef.value?.scrollTop ?? 0) < 8) center.mergeIncoming();
  // webkit cancels a smooth scroll when rows land above it, the scrollY watcher merges once the list is at the top
  else listRef.value?.scrollTo({ top: 0, behavior: 'smooth' });
}

function toRows(list: StoredNotification[]): NotificationRow[] {
  const rows: NotificationRow[] = [];
  for (const item of list) {
    const last = rows.at(-1);
    const previous = last?.series.at(-1) ?? last?.head;
    if (last && previous && sameSeries(previous, item)) last.series.push(item);
    else rows.push({ head: item, series: [] });
  }
  return rows;
}

function sameSeries(newer: StoredNotification, older: StoredNotification): boolean {
  if (newer.log || older.log || newer.createdAt - older.createdAt > SERIES_GAP) return false;
  const cameraId = notificationCameraId(newer);
  if (cameraId) return cameraId === notificationCameraId(older);
  return notificationBucket(newer) === notificationBucket(older) && newer.title === older.title;
}

function updateStuckDay() {
  const list = listRef.value;
  if (!list) return;

  const top = list.getBoundingClientRect().top;
  let day: string | undefined;
  for (const section of Array.from(list.querySelectorAll<HTMLElement>('[data-day]'))) {
    if (section.getBoundingClientRect().top > top) break;
    day = section.firstElementChild!.getBoundingClientRect().bottom <= top ? section.dataset.day : undefined;
  }
  stuckDay.value = day;
}

function hasUnread(item: StoredNotification, series?: StoredNotification[]): boolean {
  return item.seenAt == null || !!series?.some((entry) => entry.seenAt == null);
}

useEntryMenu(listRef, {
  selector: '[data-notification-id]',
  enabled: () => !selectionMode.value,
  items: notificationMenuItems,
  preview: notificationPreview,
  previewAbove: true,
});

useSwipeActions(listRef, {
  selector: '[data-notification-id]',
  enabled: () => !selectionMode.value,
  left: (entry) => withNotification(entry, deleteItem),
  right: (entry) => withNotification(entry, toggleSeen),
});

function withNotification(entry: HTMLElement, action: (item: StoredNotification) => void) {
  const item = items.value.find((candidate) => candidate.id === entry.dataset.notificationId);
  if (item) action(item);
}

function notificationPreview(entry: HTMLElement): EntryMenuPreview | undefined {
  const item = items.value.find((candidate) => candidate.id === entry.dataset.notificationId);
  return item && menuPreview(item, entry);
}

function notificationMenuItems(entry: HTMLElement): MenuItem[] {
  const item = items.value.find((candidate) => candidate.id === entry.dataset.notificationId);
  if (!item) return [];
  const [seen, remove] = entryItems(item, { toggleSeen, remove: deleteItem });
  return [seen, { key: 'select', label: t('common.action.select'), icon: CheckCircleIcon, onClick: () => selectItem(item) }, remove];
}

function selectItem(item: StoredNotification) {
  selectionMode.value = true;
  if (!selectedIds.value.has(item.id)) toggleSelection(item.id);
}

function isActive(item: StoredNotification): boolean {
  return !selectionMode.value && item.id === selected.value?.id && (!mdBreakpoint.value || sheetOpen.value);
}

function onRowClick(item: StoredNotification, event: MouseEvent) {
  if (!selectionMode.value && isSelectClick(event)) {
    selectItem(item);
    return;
  }
  if (selectionMode.value) {
    toggleSelection(item.id);
    return;
  }

  center.select(item);
  if (mdBreakpoint.value) sheetOpen.value = true;
}

async function openFromQuery() {
  const id = route.query.id;
  if (typeof id !== 'string') return;

  await center.open(id);
  if (selected.value && mdBreakpoint.value) sheetOpen.value = true;

  // without the id in the url the same link opens the entry again
  const query = { ...route.query };
  delete query.id;
  router.replace({ query });
}

function toggleSeries(id: string) {
  if (expandedIds.value.has(id)) expandedIds.value.delete(id);
  else expandedIds.value.add(id);
}

function toggleSeen(item: StoredNotification) {
  center.setSeen(item, item.seenAt == null);
}

function deleteItem(item: StoredNotification) {
  center.remove([item.id]);
  sheetOpen.value = false;
}

function markSelectedRead() {
  center.markSeen(wholeListSelected.value ? undefined : [...selectedIds.value]);
  exitSelectionMode();
}

function deleteSelected() {
  if (wholeListSelected.value) {
    deleteAll();
    return;
  }
  center.remove([...selectedIds.value]);
  exitSelectionMode();
}

function deleteAll() {
  confirmDeleteAll(() => {
    center.clear();
    exitSelectionMode();
  });
}

watch(scrollY, (y) => {
  if (y < 8 && incoming.value.length) center.mergeIncoming();
});

// a deletion shrinks the list without a scroll, the next page would never load
watch(
  () => items.value.length,
  (length, previous) => {
    if (length < previous) checkLoadMore();
  },
);

watch([activeFilter, appliedQuery, activeSource], () => {
  listRef.value?.scrollTo({ top: 0 });
  center.reload();
});

watchDebounced(
  searchQuery,
  (query) => {
    appliedQuery.value = query.trim();
  },
  { debounce: 300 },
);

watch(groups, updateStuckDay, { flush: 'post' });

watch(() => route.query.id, openFromQuery);

onMounted(async () => {
  const loaded = center.loadUntil(place?.loaded ?? 0);
  openFromQuery();
  await loaded;
  await nextTick();
  returnToPlace();
});
</script>

<style scoped>
.notification-day {
  content-visibility: auto;
  contain-intrinsic-size: auto 480px;
}

.notification-row:hover {
  background: var(--card-inner-background);
}

.notification-rows > * + * > .cui-swipe:first-child {
  border-top: 1px solid var(--border-color);
  transition: border-color 0.2s;
}

.notification-rows > * > .cui-swipe:first-child:hover,
.notification-rows > .notification-group-active > .cui-swipe:first-child,
.notification-rows > :not(.notification-group-open):is(:hover, .notification-group-active) + * > .cui-swipe:first-child {
  border-top-color: transparent;
}

.notification-row-active,
.notification-row-active:hover {
  background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
}
</style>
