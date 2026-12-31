import { SensorType } from '@camera.ui/sdk';

import { withPicture } from '../../utils/image.js';
import { containment, iou, mergeWindowDetections, sharedSides } from './detection-window.js';
import { FrameScaler } from './frame-scaler.js';
import { isVideoInputSpec } from './plugin-registry.js';
import { detectInFrame, detectInWindow } from './window-detect.js';

import type { Logger } from '@camera.ui/common/logger';
import type { BoundingBox, Detection } from '@camera.ui/sdk';
import type { Frame } from 'node-av/lib';
import type { TrainingBoxSource } from '../../api/database/types.js';
import type { TrainingCandidateBox } from '../../rpc/interfaces/core.js';
import type { DetectionPipeline } from './detection-pipeline.js';
import type { WindowDetection } from './detection-window.js';
import type { PluginRegistry } from './plugin-registry.js';
import type { SecondaryStage } from './secondary-stage.js';

const TILE_SIDE = 0.7;
const TILE_OVERLAP = 0.2;
const SURE_SCORE = 0.7;
const SUGGESTION_SCORE = 0.35;
const SAME_OBJECT_IOU = 0.5;
const SAME_OBJECT_CONTAINMENT = 0.7;
const SAME_SIZE_IOU = 0.7;
const MAX_PARENTS = 8;
const MAX_BOXES = 128; // the submission takes no more

export function searchWindows(width: number, height: number): BoundingBox[] {
  const side = Math.min(width, height) * TILE_SIDE;
  const starts = (length: number) => {
    const count = Math.ceil((length - side * TILE_OVERLAP) / (side * (1 - TILE_OVERLAP)));
    return Array.from({ length: count }, (_, i) => (i * (length - side)) / (count - 1));
  };
  return starts(height).flatMap((y) => starts(width).map((x) => ({ x: x / width, y: y / height, width: side / width, height: side / height })));
}

function isLabel(box: TrainingCandidateBox): boolean {
  return box.source !== 'suggestion';
}

function sameObject(a: TrainingCandidateBox, b: TrainingCandidateBox): boolean {
  return a.label === b.label && (iou(a, b) >= SAME_OBJECT_IOU || containment(a, b) >= SAME_OBJECT_CONTAINMENT);
}

function addMissing(boxes: TrainingCandidateBox[], found: TrainingCandidateBox[]): TrainingCandidateBox[] {
  const result = [...boxes];
  for (const box of found) {
    if (!result.some((other) => sameObject(other, box))) result.push(box);
  }
  return result;
}

function wholeBox(box: TrainingCandidateBox, boxes: TrainingCandidateBox[], found: TrainingCandidateBox[]): TrainingCandidateBox {
  const alike = found.filter((other) => other.label === box.label);
  if (alike.some((other) => iou(other, box) >= SAME_SIZE_IOU)) return box;
  // with only two sides in common it may be the object next to it
  const [whole] = alike.filter((other) => isLabel(other) && sharedSides(box, other) >= 3).sort((a, b) => iou(b, box) - iou(a, box));
  // one large box around two people is no whole person
  if (!whole || boxes.some((other) => other !== box && other.label === box.label && containment(other, whole) >= 0.5)) return box;
  return { ...box, x: whole.x, y: whole.y, width: whole.width, height: whole.height };
}

export class TrainingLook {
  private readonly scaler: FrameScaler;

  constructor(
    private readonly plugins: PluginRegistry,
    private readonly pipeline: DetectionPipeline,
    private readonly secondaries: SecondaryStage,
    logger: Logger,
  ) {
    this.scaler = new FrameScaler(null, logger);
  }

  public async search(scene: Uint8Array, boxes: TrainingCandidateBox[]): Promise<TrainingCandidateBox[]> {
    return (await withPicture(Buffer.from(scene), (frame) => this.searchFrame(frame, boxes))) ?? boxes;
  }

  public dispose(): void {
    this.scaler.dispose();
  }

  private async searchFrame(frame: Frame, boxes: TrainingCandidateBox[]): Promise<TrainingCandidateBox[]> {
    const objects = (await this.findObjects(frame)).flatMap((object) => this.toBox(object, object.label, 'extra'));
    const known = boxes.filter(isLabel);
    const labeled = addMissing(
      known.map((box) => wholeBox(box, known, objects)),
      objects.filter(isLabel),
    );
    const attributes = await this.findAttributes(frame, labeled);
    // the second look sees whole objects, the live suggestion may be cut by a zoom window
    const suggestions = [...objects, ...boxes, ...attributes].filter((box) => !isLabel(box));
    return addMissing(addMissing(labeled, attributes.filter(isLabel)), suggestions).slice(0, MAX_BOXES);
  }

  private async findObjects(frame: Frame): Promise<WindowDetection[]> {
    const plugin = [SensorType.Object, SensorType.ObjectAssist].map((type) => this.plugins.get(type)).find((p) => isVideoInputSpec(p?.modelSpec?.input));
    const spec = plugin?.modelSpec?.input;
    if (!plugin || !isVideoInputSpec(spec)) return [];

    const detections: WindowDetection[] = await detectInFrame(plugin, frame, this.scaler, spec);
    // one call at a time, the live detection shares this plugin and must not queue behind a batch
    for (const window of searchWindows(frame.width, frame.height)) {
      const inWindow = await detectInWindow(plugin, frame, this.scaler, window, spec);
      // a neighbouring tile or the whole frame sees it uncut
      detections.push(...inWindow.detections.filter((d) => !d.clipped));
    }
    return mergeWindowDetections(detections);
  }

  private async findAttributes(frame: Frame, labeled: TrainingCandidateBox[]): Promise<TrainingCandidateBox[]> {
    const largest = [...labeled].sort((a, b) => b.width * b.height - a.width * a.height);
    const parents = ['person', 'vehicle'].flatMap((label) => largest.filter((box) => box.label === label).slice(0, MAX_PARENTS));

    const found: TrainingCandidateBox[] = [];
    for (const { label, score, x, y, width, height } of parents) {
      const { faces, plates } = await this.secondaries.findAttributes(frame, this.scaler, { label, confidence: score, box: { x, y, width, height } } as Detection);
      found.push(
        ...faces.flatMap((face) => this.toBox(face, 'face', 'face')),
        // a plate that was read needs no second proof, an unreadable one is still a plate
        ...plates.kept.flatMap((plate) => this.toBox(plate, 'license_plate', 'plate', 0)),
        ...plates.weak.flatMap((plate) => this.toBox(plate, 'license_plate', 'plate')),
      );
    }
    return found;
  }

  private toBox(
    { confidence, box }: Pick<Detection, 'confidence' | 'box'>,
    label: string,
    source: TrainingBoxSource,
    sureFrom = Math.max(SURE_SCORE, this.pipeline.threshold(label)),
  ): TrainingCandidateBox[] {
    if (confidence < SUGGESTION_SCORE) return [];
    return [{ label, x: box.x, y: box.y, width: box.width, height: box.height, source: confidence >= sureFrom ? source : 'suggestion', score: confidence }];
  }
}
