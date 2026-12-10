import type { Component } from 'vue';

export interface CuiPaletteItemProps {
  icon: Component;
  label: string;
  hint?: string;
  color?: string;
}
