import type { DBCamera } from '@shared/types';

export interface CuiCameraSwitchProps {
  cameras: DBCamera[];
  shownId: string;
  timed?: boolean;
  rotate?: number;
}

export interface CuiCameraSwitchEmits {
  (e: 'show', id: string): void;
}
