<template>
  <div class="flex flex-col h-full min-h-0">
    <h1 v-if="!phoneChrome" class="page-title">
      {{ t('audit.page.title') }}
    </h1>

    <CuiTopbarSlot position="left">
      <CuiTopbarBack fallback="/menu" />
    </CuiTopbarSlot>

    <div class="flex gap-2 mb-3">
      <IconField class="flex-1">
        <InputIcon>
          <i-carbon:search class="w-4 h-4" />
        </InputIcon>
        <InputText v-model="searchQuery" :placeholder="t('audit.page.search')" class="w-full" />
      </IconField>
      <Button
        v-tooltip.left="{ value: t('audit.page.settings') }"
        severity="secondary"
        outlined
        class="cui-button cui-button-field shrink-0"
        :aria-label="t('audit.page.settings')"
        @click="router.push('/settings/audit')"
      >
        <template #icon>
          <i-carbon:settings class="w-4.5 h-4.5" />
        </template>
      </Button>
    </div>

    <div class="flex gap-2 mb-4 overflow-x-auto hide-scrollbar">
      <CuiFilterSelect
        v-for="{ key, ...select } in selects"
        :key="key"
        v-bind="select"
        :model-value="query[key]"
        @update:model-value="(value: string | undefined) => applyFilter({ [key]: value })"
      />
      <Button v-if="filtered" severity="secondary" text class="cui-button-small shrink-0" :label="t('common.action.reset')" @click="resetFilters" />
    </div>

    <div class="flex flex-1 min-h-0 gap-4">
      <div class="relative flex-1 min-w-0">
        <div ref="listRef" class="h-full overflow-y-auto overscroll-contain pb-[var(--cui-bottom-gap)]">
          <Transition name="fade-2" mode="out-in">
            <div v-if="days.length" key="content" ref="contentRef" class="flex flex-col gap-4 transition-opacity" :class="{ 'opacity-60': isPlaceholderData }">
              <section v-for="day in days" :key="day.key" :data-day="day.label" class="audit-day" :style="{ '--day-height': `${day.entries.length * ENTRY_HEIGHT}px` }">
                <span class="card-title text-color">{{ day.label }}</span>
                <div class="audit-rows flex flex-col">
                  <CuiAuditEntry v-for="entry in day.entries" :key="entry.id" :entry="entry" :active="isActive(entry)" @click="open(entry)" />
                </div>
              </section>

              <div v-if="isFetchNextPageError" class="flex justify-center">
                <Button severity="secondary" class="cui-button-medium" :label="t('common.action.retry')" @click="loadMore" />
              </div>
              <div v-else-if="hasNextPage" class="flex justify-center py-2">
                <ProgressSpinner stroke-width="5" class="w-[30px] h-[30px]" />
              </div>
              <span v-else-if="settings" class="py-2 text-center text-xs text-muted">{{ t('audit.page.kept', { count: settings.retentionDays }) }}</span>
            </div>

            <div v-else-if="isLoading || hasNextPage" key="loading" class="flex justify-center py-20">
              <ProgressSpinner stroke-width="5" class="w-[30px] h-[30px]" />
            </div>

            <CuiEmptyState
              v-else
              key="empty"
              class="h-full"
              :title="filtered ? t('audit.page.no_matches') : t('audit.page.empty')"
              :hint="filtered ? t('audit.page.no_matches_hint') : t('audit.page.empty_hint')"
            >
              <template #icon><i-mdi:clipboard-text-clock-outline /></template>
            </CuiEmptyState>
          </Transition>
        </div>

        <Transition name="fade-2">
          <span
            v-if="stuckDay"
            class="absolute top-2 left-1/2 z-2 -translate-x-1/2 px-3 py-1 rounded-full text-xs font-medium text-color bg-(--card-background) border border-color shadow-md whitespace-nowrap pointer-events-none"
          >
            {{ stuckDay }}
          </span>
        </Transition>
      </div>

      <Transition name="slide-left">
        <div v-if="selected && !mdBreakpoint" class="w-[340px] xl:w-[420px] shrink-0 pb-[var(--cui-bottom-gap)]">
          <Card class="cui-card" :pt="{ body: { class: 'p-0 gap-0' } }">
            <template #content>
              <div class="h-full overflow-y-auto overscroll-contain">
                <CuiAuditDetail :entry="selected" closable @close="selectedId = undefined" @filter="applyFilter" />
              </div>
            </template>
          </Card>
        </div>
      </Transition>
    </div>

    <CuiBottomSheet v-model="sheetOpen">
      <div class="-mx-4">
        <CuiAuditDetail v-if="selected" :entry="selected" @filter="applyFilter" />
      </div>
    </CuiBottomSheet>
  </div>
</template>

<script setup lang="ts">
import { ACCESS_AREAS } from '@camera.ui/sdk/internal';

import { AuditQuery } from '@/api/routes/audit.js';
import { CamerasQuery } from '@/api/routes/cameras.js';
import { UsersQuery } from '@/api/routes/users.js';
import { ACCESS_GROUPS } from '@/common/accessRights.js';
import { formatDayName } from '@/common/format.js';

import type { AuditItem, AuditResult } from '@shared/types';
import type { AuditFilter } from '@/api/routes/audit.js';
import type { CuiFilterSelectProps } from '@/components/CuiFilterSelect/types.js';

type FilterKey = 'user' | 'camera' | 'area' | 'result' | 'period';
type PageQuery = Partial<Record<FilterKey | 'search', string>>;

interface AuditDay {
  key: string;
  label: string;
  entries: AuditItem[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const ENTRY_HEIGHT = 66;
const PERIOD_DAYS = { today: 0, week: 6, month: 29 };
const QUERY_KEYS = ['user', 'camera', 'area', 'result', 'period', 'search'] as const;

const auditQuery = new AuditQuery();

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const { mdBreakpoint } = useSharedCuiBreakpoint();
const { phoneChrome } = useSharedCuiStates();
const { registerScrollToTop } = useCuiTopbarSlots();

const query = ref(pageQuery());
const searchQuery = ref(query.value.search ?? '');
const selectedId = ref<string>();
const sheetOpen = ref(false);
const listRef = useTemplateRef<HTMLElement>('listRef');
const contentRef = useTemplateRef<HTMLElement>('contentRef');

const applied = computed<AuditFilter>(() => {
  const { period, result, ...rest } = query.value;
  return { ...rest, ...(result && { result: result as AuditResult }), ...(period && { from: startOf(period as keyof typeof PERIOD_DAYS) }) };
});

const { data: pages, isLoading, isPlaceholderData, isFetchingNextPage, isFetchNextPageError, hasNextPage, fetchNextPage } = auditQuery.getAuditQuery(applied);
const { data: settings } = auditQuery.getAuditSettingsQuery();
const { data: users } = new UsersQuery().getUsersQuery({ page: 1, pageSize: -1 });
const { data: cameras } = new CamerasQuery().getCamerasQuery({ page: 1, pageSize: -1 });

const entries = computed(() => pages.value?.pages.flatMap((page) => page.entries) ?? []);
const filtered = computed(() => Object.keys(query.value).length > 0);
// while the spinner fades out the list is empty and looks as if it had room
const settled = computed(() => !days.value.length || !!contentRef.value);
const selected = computed(() => entries.value.find(({ id }) => id === selectedId.value));

const days = computed<AuditDay[]>(() => {
  const byDay = new Map<string, AuditItem[]>();
  for (const entry of entries.value) {
    const key = new Date(entry.time).toDateString();
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key)!.push(entry);
  }
  return Array.from(byDay, ([key, items]) => ({ key, label: formatDayName(items[0].time), entries: items }));
});

const userOptions = computed(() => {
  const options = (users.value?.result ?? []).map(({ _id, username }) => ({ value: _id, label: username }));
  const { user } = query.value;
  if (!user || options.some(({ value }) => value === user)) return options;
  // removed since then
  return [{ value: user, label: entries.value.find((entry) => entry.user?.id === user)?.user?.name ?? t('common.field.user') }, ...options];
});

const selects = computed<({ key: FilterKey } & CuiFilterSelectProps)[]>(() => [
  ...(userOptions.value.length ? [{ key: 'user' as const, label: t('common.field.user'), allLabel: t('audit.filter.user'), options: userOptions.value }] : []),
  {
    key: 'camera',
    label: t('common.noun.camera'),
    allLabel: t('audit.filter.camera'),
    options: (cameras.value?.result ?? []).map(({ _id, name }) => ({ value: _id, label: name })),
  },
  {
    key: 'area',
    label: t('audit.field.area'),
    allLabel: t('audit.filter.area'),
    options: [
      { value: 'account', label: t('audit.filter.account') },
      // reading is not logged
      ...ACCESS_GROUPS.flatMap(({ scope, areas }) =>
        areas
          .filter((area) => ACCESS_AREAS[area].levels.includes('write'))
          .map((area) => ({ value: area, label: t(`access.area.${area}`), group: t(`access.group.${scope}`) })),
      ),
    ],
  },
  {
    key: 'result',
    label: t('common.field.result'),
    allLabel: t('audit.filter.result'),
    options: (['done', 'refused', 'failed'] as const).map((value) => ({ value, label: t(`audit.result.${value}`) })),
  },
  {
    key: 'period',
    label: t('recordings.filter.time_range'),
    allLabel: t('audit.filter.period'),
    options: (['today', 'week', 'month'] as const).map((value) => ({ value, label: t(`audit.period.${value}`) })),
  },
]);

const stuckDay = useStuckDay(listRef, days);

registerScrollToTop(() => listRef.value?.scrollTo({ top: 0, behavior: 'smooth' }));

const { reset: checkLoadMore } = useInfiniteScroll(listRef, loadMore, {
  distance: 400,
  canLoadMore: () => hasNextPage.value && !isPlaceholderData.value && !isFetchingNextPage.value && !isFetchNextPageError.value && settled.value,
});

async function loadMore() {
  await fetchNextPage();
}

function pageQuery(): PageQuery {
  return withoutEmpty(Object.fromEntries(QUERY_KEYS.map((key) => [key, route.query[key]])));
}

function withoutEmpty(values: Record<string, unknown>): PageQuery {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => typeof value === 'string' && value));
}

function startOf(period: keyof typeof PERIOD_DAYS): number {
  return new Date(Date.now() - PERIOD_DAYS[period] * DAY_MS).setHours(0, 0, 0, 0);
}

function applyFilter(change: PageQuery) {
  sheetOpen.value = false;
  router.replace({ query: withoutEmpty({ ...query.value, ...change }) });
}

function resetFilters() {
  searchQuery.value = '';
  router.replace({ query: {} });
}

function isActive({ id }: AuditItem): boolean {
  return id === selected.value?.id && (!mdBreakpoint.value || sheetOpen.value);
}

function open({ id }: AuditItem) {
  selectedId.value = id;
  if (mdBreakpoint.value) sheetOpen.value = true;
}

watch(
  () => route.query,
  () => {
    // the next page's query is already here while this one leaves
    if (route.name !== 'Audit') return;
    query.value = pageQuery();
    listRef.value?.scrollTo({ top: 0 });
  },
);

watchDebounced(searchQuery, (search) => search.trim() !== (query.value.search ?? '') && applyFilter({ search: search.trim() }), { debounce: 300 });

// a page without a match shows nothing to scroll to
watch([pages, settled], () => checkLoadMore(), { flush: 'post' });
</script>

<style scoped>
.audit-day {
  content-visibility: auto;
  contain-intrinsic-size: auto var(--day-height);
}

.audit-rows > * + * {
  border-top: 1px solid var(--border-color);
}
</style>
