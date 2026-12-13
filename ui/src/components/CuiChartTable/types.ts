import type { PaginationQuery } from '@shared/types';
import type { ChartData, ChartOptions } from 'chart.js';
import type { ChipProps, ColumnProps, DataTableProps } from 'openvue';
import type { Component, HTMLAttributes } from 'vue';
import type { CuiButtonAttrs } from '../CuiButton/types.js';
import type { MenuItem } from '../CuiMenu/types.js';

interface TableHeaderBase {
  type: TableHeaderType;
  field: string | ((item: any) => string);
  name?: ColumnProps['header'];
  altName?: ColumnProps['header'];
  headerTooltip?: string;
  props?: HTMLAttributes;
  columnProps?: ColumnProps;
  sortable?: boolean;
  sortValue?: (item: any) => number | string | undefined;
}

export type TableHeaderType = 'action' | 'category' | 'chart' | 'indicator';

export interface TableHeaderIndicator extends TableHeaderBase {
  type: 'indicator';
  color: (item: any) => string | undefined;
  tooltip: (item: any) => string | undefined;
}

export interface TableHeaderActionButton {
  icon: any;
  loading?: (item: any) => boolean;
  disabled?: (item: any) => boolean;
  tooltip?: (item: any) => string | undefined;
  action: (item: any) => void;
  buttonProps?: CuiButtonAttrs;
}

export interface TableHeaderAction extends TableHeaderBase {
  type: 'action';
  icon?: any;
  loading?: (item: any) => boolean;
  disabled?: (item: any) => boolean;
  tooltip?: (item: any) => string | undefined;
  action?: (item: any) => void;
  buttonProps?: CuiButtonAttrs;
  buttons?: TableHeaderActionButton[];
}

export interface TableHeaderChart extends TableHeaderBase {
  type: 'chart';
  for: string;
}

export interface TableCellHint {
  icon: Component;
  tooltip?: string;
  class?: string;
}

export interface TableHeaderCategory extends TableHeaderBase {
  type: 'category';
  asChip?: boolean;
  chipProps?: ChipProps;
  suffix?: string;
  tooltip?: (item: any) => string | undefined;
  hint?: (item: any) => TableCellHint | undefined;
  badge?: (item: any) => string | undefined;
  badgeTo?: (item: any) => string | undefined;
  badgeTooltip?: (item: any) => string | undefined;
}

export type TableHeader = TableHeaderCategory | TableHeaderAction | TableHeaderChart | TableHeaderIndicator;

export interface CuiChartTableProps {
  headers: TableHeader[];
  items?: DataTableProps['value'];
  loading?: DataTableProps['loading'];
  paginator?: DataTableProps['paginator'];
  totalRecords?: DataTableProps['totalRecords'];
  rows?: DataTableProps['rows'];
  pagination?: PaginationQuery;
  chartData?: Record<string, ChartData<'bar'>>;
  emptyMessage?: string;
  groupBy?: string;
  entryMenu?: boolean;
  onRowClick?: (item: any) => void;
  rowClass?: (item: any) => string | undefined;
  menuItems?: (item: any) => MenuItem[];
}

export const isHeaderCategory = (header: TableHeader): header is TableHeaderCategory => {
  return header.type === 'category';
};

export const isHeaderAction = (header: TableHeader): header is TableHeaderAction => {
  return header.type === 'action';
};

export const isHeaderChart = (header: TableHeader): header is TableHeaderChart => {
  return header.type === 'chart';
};

export const isHeaderIndicator = (header: TableHeader): header is TableHeaderIndicator => {
  return header.type === 'indicator';
};

export interface CuiChartTableEmits {
  (e: 'update:page', page: { page: number; rows: number; first: number }): void;
}

export interface ChartWrapperProps {
  data: ChartData<'bar'>;
  options: ChartOptions<'bar'>;
  width?: number;
  height?: number;
}

export const CHART_WRAPPER_DEFAULTS = {
  width: 200,
  height: 25,
};
