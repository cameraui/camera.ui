import type { ValueRange } from '../range.js';

export type ClimateActivity = 'off' | 'idle' | 'heat' | 'cool';

export type ClimateKnob = 'target' | 'low' | 'high';

export interface ClimateTargets {
  target: number;
  low: number;
  high: number;
}

export interface CuiClimateDialProps {
  range: ValueRange;
  activity: ClimateActivity;
  percent?: boolean;
  value?: string;
  reading?: string;
  current?: number;
  target?: number;
  low?: number;
  high?: number;
  disabled?: boolean;
  still?: boolean;
}

export interface CuiClimateDialEmits {
  (e: 'input', knob: ClimateKnob, value: number): void;
  (e: 'commit', knob: ClimateKnob, value: number): void;
}
