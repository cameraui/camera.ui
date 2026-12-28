import type { GridRegion } from '@/components/CuiGridSearch/types.js';
import type { RecordedEvent, SimilarResult } from '@camera.ui/nvr';
import type { DBCamera } from '@shared/types';

export type RecordingsContentKind = 'all' | 'events' | 'episodes';

export interface RecordingsFilterState {
  contentKind: RecordingsContentKind;
  favoritesOnly: boolean;
  search: string;
  semanticQuery: string;
  filterLogicTriggers: 'and' | 'or';
  filterLogicAttributes: 'and' | 'or';
  rooms: string[];
  cameraIds: string[];
  timeRange: '1h' | '1d' | '1w' | '1m' | 'custom' | null;
  customDateRange: [Date, Date] | null;
  eventTypes: string[];
  audioLabels: string[];
  hasAttributes: string[];
  vehicleColors: string[];
  vehicleTypes: string[];
  sensorEvents: string[];
  gridRegions: GridRegion[];
  minConfidence: number;
  minSemanticScore: number;
  onlyWithRecordings: boolean;
}

export const TOLERATED_ROWS = 2;

export interface CuiRecordingsGridProps<T> {
  items: T[];
  minItemWidth: number;
  aspectRatio?: number;
  gap?: number;
  hasMore?: boolean;
  loadMore?: () => void | Promise<void>;
  itemKey?: (item: T) => string | number;
  scrollStart?: number;
  returnTop?: number;
}

export const CUI_RECORDINGS_GRID_DEFAULTS = {
  aspectRatio: 1,
  gap: 8,
  hasMore: false,
  loadMore: undefined,
  itemKey: undefined,
  scrollStart: 0,
  returnTop: 0,
} satisfies Partial<CuiRecordingsGridProps<unknown>>;

export interface RecordingCardProps {
  event: RecordedEvent;
  cameraName?: string;
  camera?: DBCamera;
  semanticScore?: number;
  segIndex?: number;
  hideSegmentBadge?: boolean;
  selectionMode?: boolean;
  selected?: boolean;
  siblingActive?: boolean;
  selectable?: boolean;
}

export interface RecordingCardEmits {
  scrollToEvent: [timestamp: number];
  select: [];
  startSelection: [];
  segmentHover: [eventId: string | null];
}

export interface EventSelectMenuProps {
  count: number;
  allSelected: boolean;
  busy: boolean;
  hideTrigger?: boolean;
}

export interface EventSelectMenuEmits {
  toggleAll: [];
  delete: [];
}

export interface RecordingsSensorFilterProps {
  types: readonly string[];
}

export interface RecordingsFilterSidebarProps {
  filters: RecordingsFilterState;
  filtersActive: boolean;
  cameras: { id: string; name: string; room?: string }[];
  isOpen: boolean;
  isOverlay: boolean;
  resultCount: number;
  resultTotal?: number;
  resultCapped?: boolean;
  semanticCount?: number | string;
  semanticSearchAvailable?: boolean;
  semanticSearchLoading?: boolean;
  assistantSearchAvailable?: boolean;
  assistantSearchLoading?: boolean;
  assistantSearchNote?: string;
  imageSearchAvailable?: boolean;
}

export type RecordingsSearchMode = 'text' | 'semantic' | 'assistant' | 'image';

export interface RecordingsFilterSidebarEmits {
  'update:filters': [filters: RecordingsFilterState];
  'semantic-search': [query: string];
  'assistant-search': [text: string];
  'image-search': [image: File];
  reset: [];
  close: [];
}

export interface SimilarSearchBarProps {
  crops: string[];
  objectLabel?: string;
  results: SimilarResult[];
  count: number;
  searching: boolean;
  licenseRequired: boolean;
}

export interface SimilarSearchBarEmits {
  close: [];
}
