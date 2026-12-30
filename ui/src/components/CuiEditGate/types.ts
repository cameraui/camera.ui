import type { AccessRight } from '@camera.ui/sdk';
import type { ComputedRef, InjectionKey } from 'vue';

export interface CuiEditGateProps {
  editable?: boolean;
  right?: AccessRight;
  hintClass?: string;
}

export const EDITABLE_KEY: InjectionKey<ComputedRef<boolean>> = Symbol('editable');
