import { PromiseTimeout } from '@camera.ui/common/utils';

import { clippedBy } from './detection-window.js';
import { FrameScaler } from './frame-scaler.js';
import { DETECT_TIMEOUT_MS, ensureDetectionBoxes } from './types.js';

import type { BoundingBox, Detection, VideoFrameData, VideoInputSpec } from '@camera.ui/sdk';
import type { Frame } from 'node-av/lib';
import type { WindowDetection } from './detection-window.js';
import type { OutputLease } from './output-pool.js';
import type { RegisteredPlugin } from './plugin-registry.js';

export async function detectInWindow(
  plugin: RegisteredPlugin,
  frame: Frame,
  scaler: FrameScaler,
  window: BoundingBox,
  spec: VideoInputSpec,
  lease?: OutputLease,
): Promise<{ detections: WindowDetection[]; cropMs: number }> {
  const scaleStart = Date.now();
  const cropped = await scaler.cropToSpec(frame, window, spec, lease);
  const cropMs = Date.now() - scaleStart;
  if (!cropped) return { detections: [], cropMs };

  const detections = FrameScaler.undoLetterbox(await detectObjects(plugin, scaler.toVideoFrameData(cropped.padded, 'model')), cropped.geometry);
  // the crop snaps to the scaler grid, the box ends where the crop ends
  const seen = cropped.geometry.window ?? window;
  return { detections: detections.map((d) => (clippedBy(d.box, seen) ? { ...d, clipped: true } : d)), cropMs };
}

export async function detectInFrame(plugin: RegisteredPlugin, frame: Frame, scaler: FrameScaler, spec: VideoInputSpec): Promise<Detection[]> {
  const letterboxed = await scaler.letterboxToSpec(frame, spec);
  if (!letterboxed) return [];
  return FrameScaler.undoLetterbox(await detectObjects(plugin, scaler.toVideoFrameData(letterboxed.padded, 'model')), letterboxed.geometry);
}

async function detectObjects(plugin: RegisteredPlugin, frame: VideoFrameData): Promise<Detection[]> {
  const result = await PromiseTimeout(plugin.proxy.detectObjects(frame), DETECT_TIMEOUT_MS, undefined, `Object detection timed out after ${DETECT_TIMEOUT_MS}ms`);
  return ensureDetectionBoxes(result?.detections ?? []);
}
