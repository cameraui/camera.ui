<template>
  <div>
    <Card class="cui-card">
      <template #content>
        <Transition name="fade">
          <div v-if="!markerVisible" class="absolute right-[20px] top-[5px] z-2">
            <i-flowbite:arrow-right-outline width="20px" height="20px" class="opacity-15" />
          </div>
        </Transition>

        <div ref="scrollTarget" class="overflow-x-auto relative">
          <div v-if="loading" class="flex justify-center p-8">
            <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
          </div>

          <table v-else class="cui-chart-table w-full" :class="{ 'cui-chart-table-grouped': groups }">
            <thead>
              <tr>
                <th
                  v-for="(header, i) in headers"
                  :key="i"
                  :class="[header.columnProps?.headerClass, { 'cui-chart-sortable': header.sortable, 'cui-chart-sorted': sortOrder(header) }]"
                  :tabindex="header.sortable ? 0 : undefined"
                  :aria-sort="ariaSort(header)"
                  class="p-2 h-7 min-h-7 max-h-7 text-sm"
                  @click="toggleSort(header)"
                  @keydown.enter.space.prevent="toggleSort(header)"
                >
                  <div class="flex items-center gap-1">
                    <span>{{ header.name ?? '' }}</span>
                    <span v-if="header.headerTooltip" v-tooltip="{ value: header.headerTooltip }" class="inline-flex shrink-0" @click.stop>
                      <i-mdi:information-outline class="w-3.5 h-3.5 text-muted-color" />
                    </span>
                    <component :is="sortIcon(header)" v-if="header.sortable" class="cui-chart-sort-icon shrink-0" />
                  </div>
                </th>
                <th ref="endMarker" class="w-0 p-0 m-0" />
              </tr>
            </thead>
            <tbody ref="bodyRef">
              <tr v-if="!displayItems.length" class="text-sm text-secondary">
                <td :colspan="headers.length + 1" class="p-4 text-center text-muted">
                  {{ emptyMessage ?? $t('components.process_table.empty') }}
                </td>
              </tr>

              <tr
                v-for="(data, ri) in displayItems"
                v-else
                :key="ri"
                class="text-sm text-secondary"
                :class="[rowClass?.(data), { 'cui-chart-row-alt': groups?.alt[ri], 'cui-chart-row-link': onRowClick }]"
                :data-entry="ri"
                @click="clickRow($event, data)"
              >
                <template v-for="(header, hi) in headers" :key="hi">
                  <td
                    v-if="groupSpan(ri, header) !== 0"
                    :rowspan="groupSpan(ri, header)"
                    :class="[header.columnProps?.class, { 'cui-entry-cell': entryMenu && isHeaderAction(header) }]"
                    class="p-2 h-7 min-h-7 max-h-7"
                  >
                    <div v-if="isHeaderIndicator(header)" v-bind="header.props">
                      <Badge v-tooltip="{ value: header.tooltip?.(data) }" :style="{ background: header.color?.(data) ?? 'gray' }" />
                    </div>

                    <div v-else-if="isHeaderCategory(header)" v-tooltip="{ value: header.tooltip?.(data) }" class="w-fit flex flex-wrap items-center gap-1.5">
                      <Chip v-if="header.asChip" v-bind="header.chipProps">
                        <span>{{ header.altName ? header.altName : typeof header.field === 'string' ? data[header.field] : header.field(data) }}</span>
                        <span v-if="header.suffix">{{ header.suffix }}</span>
                      </Chip>
                      <span v-else v-bind="header.props">
                        <span>{{ header.altName ? header.altName : typeof header.field === 'string' ? data[header.field] : header.field(data) }}</span>
                        <span v-if="header.suffix">{{ header.suffix }}</span>
                      </span>
                      <component
                        :is="header.hint(data)!.icon"
                        v-if="header.hint?.(data)"
                        v-tooltip="{ value: header.hint(data)!.tooltip }"
                        :class="header.hint(data)!.class"
                        class="shrink-0"
                      />
                      <CuiLinkChip
                        v-if="header.badge?.(data)"
                        v-tooltip="{ value: header.badgeTooltip?.(data) }"
                        :label="header.badge(data)!"
                        :to="header.badgeTo?.(data)"
                        class="shrink-0"
                      />
                    </div>

                    <div v-else-if="isHeaderChart(header) && chartData && chartData[`${data.name}_${header.for}`]" v-bind="header.props">
                      <ChartWrapper :data="chartData[`${data.name}_${header.for}`]!" :options="getChartOptions(header, data)" :height="25" />
                    </div>

                    <div v-else-if="isHeaderAction(header)" v-bind="header.props" class="flex items-center justify-end gap-1">
                      <template v-if="entryMenu">
                        <ProgressSpinner v-if="rowBusy(header, data)" class="w-6 h-6 m-0 p-1" stroke-width="6" />
                        <CuiEntryMore v-else @click="menu.openFrom" />
                      </template>
                      <template v-else-if="header.buttons?.length">
                        <template v-for="(btn, bi) in header.buttons" :key="bi">
                          <Button
                            v-if="!btn.disabled?.(data)"
                            v-tooltip.left="btn.tooltip?.(data)"
                            rounded
                            :loading="btn.loading?.(data)"
                            v-bind="btn.buttonProps"
                            :class="['cui-icon-md', { 'text-white': btn.buttonProps?.severity !== 'secondary' }]"
                            @click="btn.action(data)"
                          >
                            <template #icon>
                              <component :is="btn.icon" />
                            </template>
                          </Button>
                        </template>
                      </template>
                      <Button
                        v-else-if="!header.disabled?.(data)"
                        v-tooltip.left="header.tooltip?.(data)"
                        rounded
                        :loading="header.loading?.(data)"
                        v-bind="header.buttonProps"
                        :class="['cui-icon-md', { 'text-white': header.buttonProps?.severity !== 'secondary' }]"
                        @click="header.action?.(data)"
                      >
                        <template #icon>
                          <component :is="header.icon" />
                        </template>
                      </Button>
                    </div>
                  </td>
                </template>
                <td class="w-0 p-0 m-0" />
              </tr>
            </tbody>
          </table>

          <Paginator
            v-if="paginator && totalPages > 1"
            :rows="rows"
            :total-records="totalRecords ?? 0"
            :first="(currentPage - 1) * rows"
            :template="TABLE_PAGINATOR_TEMPLATE"
            :page-link-size="TABLE_PAGE_LINK_SIZE"
            @page="goToPage($event.page + 1)"
          />
        </div>

        <div v-if="$slots.actions" class="flex flex-wrap items-end justify-between gap-2 pt-4">
          <slot name="actions" />
        </div>
      </template>
    </Card>
  </div>
</template>

<script setup lang="ts">
import SortAltIcon from '@openvue/icons/sortalt';
import SortAmountDownIcon from '@openvue/icons/sortamountdown';
import SortAmountUpAltIcon from '@openvue/icons/sortamountupalt';

import { TABLE_PAGE_LINK_SIZE, TABLE_PAGINATOR_TEMPLATE } from '@/common/constants.js';
import { isHeaderAction, isHeaderCategory, isHeaderChart, isHeaderIndicator } from './types.js';

import type { ChartData, ChartOptions } from 'chart.js';
import type { Component } from 'vue';
import type { MenuItem } from '../CuiMenu/types.js';
import type { CuiChartTableEmits, CuiChartTableProps, TableHeader, TableHeaderAction, TableHeaderChart } from './types.js';

type RowAction = Pick<TableHeaderAction, 'icon' | 'action' | 'loading' | 'disabled' | 'tooltip' | 'buttonProps'>;

const props = defineProps<CuiChartTableProps>();

const emit = defineEmits<CuiChartTableEmits>();

const uiStore = useUiStore();
const { uiSettings } = storeToRefs(uiStore);

const { headers, items: value, loading, chartData, paginator, pagination, totalRecords, groupBy } = toRefs(props);

const rows = computed(() => props.rows ?? uiSettings.value.interface.tableRows);

const endMarker = useTemplateRef<HTMLElement>('endMarker');
const bodyRef = useTemplateRef<HTMLElement>('bodyRef');

const menu = useEntryMenu(bodyRef, {
  selector: 'tr[data-entry]',
  items: (entry) => {
    const item = displayItems.value[Number(entry.dataset.entry)];
    return [...(props.menuItems?.(item) ?? []), ...(props.entryMenu ? rowMenu(item) : [])];
  },
});
const scrollTarget = useTemplateRef<HTMLElement>('scrollTarget');

const markerVisible = useElementVisibility(endMarker, {
  scrollTarget,
});

const sort = ref<{ key: string; order: 1 | -1 }>();

const currentPage = computed(() => pagination.value?.page ?? 1);
const totalPages = computed(() => {
  if (!totalRecords.value || !rows.value) return 1;
  return Math.max(1, Math.ceil(totalRecords.value / rows.value));
});

const sortedItems = computed(() => {
  const items = value.value ?? [];
  const header = sort.value && headers.value.find((h) => h.sortable && columnKey(h) === sort.value!.key);
  if (!header) return items;
  const order = sort.value!.order;
  const sorted = [...items].sort((a, b) => compareSortValues(sortValue(header, a), sortValue(header, b), order));
  return groupBy.value ? keepGroupsTogether(sorted, groupBy.value) : sorted;
});

const displayItems = computed(() => {
  if (!paginator.value) return sortedItems.value;
  const pageSize = rows.value;
  const page = currentPage.value - 1;
  return sortedItems.value.slice(page * pageSize, (page + 1) * pageSize);
});

const groups = computed(() => {
  const field = groupBy.value;
  if (!field) return undefined;
  const spans: number[] = [];
  const alt: boolean[] = [];
  let start = -1;
  let stripe = true;
  displayItems.value.forEach((item, i) => {
    if (start >= 0 && item[field] === displayItems.value[start][field]) {
      spans[start]++;
      spans.push(0);
    } else {
      start = i;
      stripe = !stripe;
      spans.push(1);
    }
    alt.push(stripe);
  });
  return { spans, alt };
});

function rowActions(header: TableHeader): RowAction[] {
  return isHeaderAction(header) ? (header.buttons ?? [header]) : [];
}

function rowBusy(header: TableHeader, item: unknown): boolean {
  return rowActions(header).some((button) => button.loading?.(item));
}

function rowMenu(item: unknown): MenuItem[] {
  return props.headers.flatMap(rowActions).map((button, index) => ({
    key: String(index),
    label: button.tooltip?.(item) ?? '',
    icon: button.icon,
    hide: !button.action || button.disabled?.(item),
    buttonProps: button.buttonProps?.severity === 'danger' ? { severity: 'danger' } : undefined,
    onClick: () => button.action?.(item),
  }));
}

function groupSpan(rowIndex: number, header: TableHeader): number | undefined {
  if (!groups.value || !isHeaderCategory(header) || header.field !== groupBy.value) return undefined;
  return groups.value.spans[rowIndex];
}

function columnKey(header: TableHeader): string {
  return typeof header.field === 'string' ? header.field : (header.name ?? '');
}

function sortValue(header: TableHeader, item: any): unknown {
  if (header.sortValue) return header.sortValue(item);
  return typeof header.field === 'string' ? item[header.field] : header.field(item);
}

function compareSortValues(a: unknown, b: unknown, order: number): number {
  const aEmpty = a === undefined || a === null || a === '';
  const bEmpty = b === undefined || b === null || b === '';
  if (aEmpty || bEmpty) return Number(aEmpty) - Number(bEmpty);
  if (typeof a === 'number' && typeof b === 'number') return (a - b) * order;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }) * order;
}

function keepGroupsTogether(items: any[], field: string): any[] {
  const groups = new Map<unknown, any[]>();
  for (const item of items) {
    const group = groups.get(item[field]);
    if (group) group.push(item);
    else groups.set(item[field], [item]);
  }
  return [...groups.values()].flat();
}

function sortOrder(header: TableHeader): 1 | -1 | undefined {
  return header.sortable && sort.value?.key === columnKey(header) ? sort.value.order : undefined;
}

function sortIcon(header: TableHeader): Component {
  const order = sortOrder(header);
  if (!order) return SortAltIcon;
  return order > 0 ? SortAmountUpAltIcon : SortAmountDownIcon;
}

function ariaSort(header: TableHeader): 'ascending' | 'descending' | 'none' | undefined {
  if (!header.sortable) return undefined;
  const order = sortOrder(header);
  if (!order) return 'none';
  return order > 0 ? 'ascending' : 'descending';
}

function toggleSort(header: TableHeader): void {
  if (!header.sortable) return;
  const key = columnKey(header);
  sort.value = { key, order: sort.value?.key === key ? (-sort.value.order as 1 | -1) : 1 };
  if (paginator.value && currentPage.value !== 1) goToPage(1);
}

function clickRow(event: MouseEvent, item: unknown): void {
  if (!props.onRowClick || (event.target as Element).closest('button, a')) return;
  props.onRowClick(item);
}

function goToPage(page: number) {
  const pageSize = rows.value;
  emit('update:page', { page: page - 1, rows: pageSize, first: (page - 1) * pageSize });
}

function getChartOptions(header: TableHeaderChart, data: any): ChartOptions<'bar'> {
  const chartKey = `${data.name}_${header.for}`;
  const chartDataset = (chartData.value?.[chartKey] as ChartData<'bar'>)?.datasets?.[0]?.data ?? [];
  const maxValue = Math.max(...chartDataset.map((value) => Number(value) || 0));
  const roundedMax = Math.ceil(maxValue / 10) * 10;

  return {
    responsive: false,
    maintainAspectRatio: false,
    devicePixelRatio: 1,
    animation: false,
    events: [],
    plugins: {
      legend: {
        display: false,
      },
    },
    scales: {
      x: {
        display: false,
        grid: {
          display: false,
        },
      },
      y: {
        display: false,
        min: 0,
        max: roundedMax || 100,
        grid: {
          display: false,
        },
      },
    },
  };
}
</script>

<style scoped>
.cui-chart-table {
  border-collapse: separate;
  border-spacing: 0;
}

.cui-chart-table th {
  text-align: left;
  font-weight: 600;
  white-space: nowrap;
  border-bottom: 1px solid var(--p-content-border-color);
}

.cui-chart-table th.cui-chart-sortable {
  cursor: pointer;
  user-select: none;
  outline-color: transparent;
}

.cui-chart-table th.cui-chart-sortable:not(.cui-chart-sorted):hover {
  background: var(--p-datatable-header-cell-hover-background);
  color: var(--p-datatable-header-cell-hover-color);
}

.cui-chart-table th.cui-chart-sortable:focus-visible {
  box-shadow: var(--p-datatable-header-cell-focus-ring-shadow);
  outline: var(--p-datatable-header-cell-focus-ring-width) var(--p-datatable-header-cell-focus-ring-style) var(--p-datatable-header-cell-focus-ring-color);
  outline-offset: var(--p-datatable-header-cell-focus-ring-offset);
}

.cui-chart-table th.cui-chart-sorted {
  background: var(--p-datatable-header-cell-selected-background);
  color: var(--p-datatable-header-cell-selected-color);
}

.cui-chart-sort-icon {
  width: 0.875rem;
  height: 0.875rem;
  color: var(--p-datatable-sort-icon-color);
  transition: color 0.2s;
}

.cui-chart-table th.cui-chart-sortable:not(.cui-chart-sorted):hover .cui-chart-sort-icon {
  color: var(--p-datatable-sort-icon-hover-color);
}

.cui-chart-table th.cui-chart-sorted .cui-chart-sort-icon {
  color: var(--p-datatable-header-cell-selected-color);
}

.cui-chart-table td {
  white-space: nowrap;
  border-bottom: 1px solid var(--p-datatable-body-cell-border-color);
}

.cui-chart-table td > div,
.cui-chart-table td > span {
  white-space: normal;
  overflow-wrap: break-word;
  word-break: break-all;
  hyphens: auto;
}

.cui-chart-table:not(.cui-chart-table-grouped) tbody tr:nth-child(even),
.cui-chart-table tbody tr.cui-chart-row-alt {
  background-color: var(--table-row-odd-background);
}

.cui-chart-table tbody tr.cui-chart-row-link {
  cursor: pointer;
}

.cui-chart-table tbody tr.cui-chart-row-link:hover td {
  background-color: var(--p-datatable-row-hover-background);
}

.cui-chart-table td.cui-entry-cell {
  background: linear-gradient(var(--row-tint, transparent), var(--row-tint, transparent)), var(--p-card-background);
}

.cui-chart-table:not(.cui-chart-table-grouped) tbody tr:nth-child(even) td.cui-entry-cell,
.cui-chart-table tbody tr.cui-chart-row-alt td.cui-entry-cell {
  --row-tint: var(--table-row-odd-background);
}
</style>
