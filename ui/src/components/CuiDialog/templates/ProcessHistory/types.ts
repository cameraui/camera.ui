export type ProcessHistoryKind = 'system' | 'core' | 'frameworker' | 'plugins';

export interface ProcessHistoryProps {
  kind: ProcessHistoryKind;
  name: string;
}

export interface ProcessHistoryChartProps {
  label: string;
  times: number[];
  values: number[];
  index?: number;
}

export interface ProcessHistoryChartEmits {
  (e: 'update:index', index: number | undefined): void;
}

export const PROCESS_HISTORY_COLOR = '#df2a4c';

export const PROCESS_HISTORY_AXIS = {
  dark: { grid: 'rgba(255, 255, 255, 0.1)', ticks: 'rgba(255, 255, 255, 0.55)' },
  light: { grid: 'rgba(0, 0, 0, 0.08)', ticks: 'rgba(0, 0, 0, 0.55)' },
};
