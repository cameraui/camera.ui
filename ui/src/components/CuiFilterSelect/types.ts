export interface CuiFilterOption {
  value: string;
  label: string;
  group?: string;
}

export interface CuiFilterSelectProps {
  label: string;
  allLabel: string;
  options: CuiFilterOption[];
}
