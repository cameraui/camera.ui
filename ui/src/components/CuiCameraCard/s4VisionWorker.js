import cvReady from '@techstark/opencv-js';
import { locate } from './s4VisionLocator.js';
self.onmessage = async ({ data: { id, gray, w, h } }) => {
  try {
    const cv = await cvReady;
    self.postMessage(gray ? { id, result: locate(cv, new Uint8Array(gray), w, h) } : { id, ready: true });
  } catch {
    self.postMessage({ id, error: true });
  }
};
