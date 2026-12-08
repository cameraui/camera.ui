import type { Component } from 'vue';
import type { MenuItem } from '../CuiMenu/types.js';

export interface EntryMenuPreview {
  poster?: string;
  aspect?: number;
  width?: number;
  title?: string;
  subtitle?: string;
  content?: { component: Component; props: Record<string, unknown> };
  loading?: () => boolean;
  progress?: () => number | undefined;
  start?: (canvas: HTMLCanvasElement) => void;
  stop?: () => void;
}

export interface EntryMenuRequest {
  source: HTMLElement;
  items: MenuItem[];
  touch: boolean;
  point: { x: number; y: number };
  anchor?: HTMLElement;
  preview?: EntryMenuPreview;
  previewAbove?: boolean;
}

export interface CuiEntryMoreEmits {
  (e: 'click', event: MouseEvent): void;
}
