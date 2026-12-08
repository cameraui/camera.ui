import type { Component } from 'vue';

export interface CuiCanvasControl {
  label: string;
  icon: Component;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export interface CuiCanvasControlsProps {
  items: CuiCanvasControl[];
}
