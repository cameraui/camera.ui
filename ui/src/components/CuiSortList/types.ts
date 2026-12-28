export interface CuiSortListItem {
  id: string;
  name: string;
  detail?: string;
  dimmed?: boolean;
}

export interface CuiSortListProps {
  items: CuiSortListItem[];
}

export interface CuiSortListEmits {
  (e: 'sort', ids: string[]): void;
}
