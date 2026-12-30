export type Point = { x: number; y: number };
export interface VisionClient {
  warm(): Promise<boolean>;
  locate(box: HTMLElement): Promise<Point | null>;
  dispose(): void;
}
export function makeVisionClient(): VisionClient;
export function s4MediaGeometry(box: HTMLElement): { left: number; top: number; width: number; height: number; element: HTMLElement } | null;
