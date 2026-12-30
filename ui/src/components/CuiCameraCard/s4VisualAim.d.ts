import type { Point } from './s4VisionClient.js';
export function aim(options: {
  target: Point;
  locate(): Promise<Point | null>;
  move(direction: 'left' | 'right' | 'up' | 'down', step: number): Promise<void>;
  reacquire?(): Promise<void>;
  active(): boolean;
  report?(value: string): void;
  marker?(value: Point): void;
  wait?(milliseconds: number): Promise<void>;
  now?(): number;
}): Promise<{ outcome: 'focused' | 'no-match' | 'unexpected' | 'unverified' | 'overshoot' | 'limit' | 'cancelled'; moves: number; position?: Point }>;
