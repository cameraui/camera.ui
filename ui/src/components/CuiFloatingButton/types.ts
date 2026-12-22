import type { InjectionKey, Ref } from 'vue';
import type { TooltipValue } from '@/plugins/tooltip.js';
import type { CuiButtonAttrs } from '../CuiButton/types.js';

export interface CuiFloatingButtonProps {
  buttonProps?: CuiButtonAttrs;
  tooltipProps?: TooltipValue;
  label?: string;
  icon?: any;
  iconProps?: Record<string, any>;
  subtle?: boolean;
  tonal?: boolean;
}

export interface CuiFloatingButtonEmits {
  (e: 'click', event: MouseEvent): void;
}

export const FAB_BAR_KEY: InjectionKey<Readonly<Ref<boolean>>> = Symbol('fab-bar');
export const FAB_RAIL_KEY: InjectionKey<Readonly<Ref<boolean>>> = Symbol('fab-rail');
