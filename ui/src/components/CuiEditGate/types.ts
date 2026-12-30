import type { ComputedRef, InjectionKey } from 'vue';

export interface CuiEditGateProps {
  editable: boolean;
  hintClass?: string;
}

export const EDITABLE_KEY: InjectionKey<ComputedRef<boolean>> = Symbol('editable');
