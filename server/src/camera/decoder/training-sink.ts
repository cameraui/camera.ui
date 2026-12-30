import { NamespaceManager } from '../../rpc/namespaces.js';
import { iou } from './detection-window.js';

import type { RPCClient } from '@camera.ui/rpc';
import type { BoundingBox, LoggerService } from '@camera.ui/sdk';
import type { TrainingSelection, TrainingSource } from '../../api/database/types.js';
import type { CoreManagerInterface, TrainingCandidateBox } from '../../rpc/interfaces/core.js';

const FLUSH_INTERVAL_MS = 15_000;
const FIRST_PLATE_INTERVAL_MS = 10_000; // the server takes no two frames of a camera closer than this
const DISABLED_BACKOFF_MS = 5 * 60_000;
const HOLD_WINDOW_MS = 5_000;
const SCORE_IMPROVEMENT = 1.25;
const MAX_SAMPLES_PER_EVENT = 64;
const SAME_SPOT_IOU = 0.5;
const SCENE_FORGET_MS = 10 * 60_000;
const MAX_SCENE_SPOTS = 128;
const RANDOM_WINDOW_SHARE = 0.1;
const UNCERTAINTY_FLOOR = 0.2;
const ANIMAL_WEIGHT = 1.5;
const ATTRIBUTE_SCORE = 0.2;
const FIRST_PLATE_SCORE = 1;
const FIRST_FACE_SCORE = 0.8;
const CLEAR_FACE_PX = 80;
const MAX_SHOWN_ATTRIBUTES = 256;
const FRAME_MAX_SIDE = 2048; // the training pool takes no larger picture
const INFRARED_SATURATION = 0.02;

export interface SceneObservation {
  label: string;
  box: BoundingBox;
}

export interface TrainingSubject extends SceneObservation {
  score: number;
  hint?: boolean;
  first?: { key: string; score: number };
}

export interface TrainingShot {
  detectorPluginId?: string;
  source?: TrainingSource;
  infrared?: boolean;
}

export type TrainingLookAgain = (scene: Uint8Array, boxes: TrainingCandidateBox[]) => Promise<TrainingCandidateBox[]>;

interface SceneSpot {
  label: string;
  box: BoundingBox;
  lastSeenAt: number;
}

interface HeldCandidate {
  eventId: string;
  scene: Uint8Array;
  boxes: TrainingCandidateBox[];
  subjects: TrainingSubject[];
  capturedAt: number;
  score: number;
  shot: TrainingShot;
  random: boolean;
}

export function trainingValue(label: string, confidence: number, threshold: number, box: BoundingBox): number {
  const headroom = Math.max(1 - threshold, 0.05);
  const uncertainty = Math.max(UNCERTAINTY_FLOOR, 1 - Math.max(0, confidence - threshold) / headroom);
  const size = 1 - Math.min(Math.sqrt(box.width * box.height), 0.5);
  return uncertainty * size * (label === 'animal' ? ANIMAL_WEIGHT : 1);
}

export function attributeSubject(
  label: 'face' | 'license_plate',
  { box, parentTrackId }: { box: BoundingBox; parentTrackId?: number },
  frameWidth: number,
): TrainingSubject {
  const subject: TrainingSubject = { label, box, score: ATTRIBUTE_SCORE };
  if (parentTrackId === undefined) return subject;
  // has to outrank the far-away sighting of the same track that opened the window
  const clarity = Math.min(1, (box.width * frameWidth) / CLEAR_FACE_PX);
  const score = label === 'license_plate' ? FIRST_PLATE_SCORE : ATTRIBUTE_SCORE + clarity * (FIRST_FACE_SCORE - ATTRIBUTE_SCORE);
  return { ...subject, first: { key: `${label}:${parentTrackId}`, score } };
}

export function trainingFrameWidth(width: number, height: number): number {
  return height > width ? Math.floor((FRAME_MAX_SIDE * width) / height) & ~1 : FRAME_MAX_SIDE;
}

export function isInfrared(rgb: Uint8Array): boolean {
  let saturation = 0;
  let lit = 0;
  for (let i = 0; i + 2 < rgb.length; i += 3) {
    const max = Math.max(rgb[i], rgb[i + 1], rgb[i + 2]);
    // a blacked-out privacy zone says nothing about the light
    if (max === 0) continue;
    saturation += (max - Math.min(rgb[i], rgb[i + 1], rgb[i + 2])) / max;
    lit++;
  }
  return lit > 0 && saturation / lit < INFRARED_SATURATION;
}

export class TrainingSink {
  private rpc?: CoreManagerInterface;
  private enabled = true;
  private secondLook = true;
  private held?: HeldCandidate;
  private holdTimer?: NodeJS.Timeout;
  private sentEventId?: string;
  private sceneMemory: SceneSpot[] = [];
  private readonly shownAttributes = new Set<string>();
  private eventSamples = 0;
  private pending = false;
  private lastFlushAt = 0;
  private disabledUntil = 0;
  private unsubscribe?: () => void;

  constructor(
    private readonly cameraId: string,
    private readonly proxy: RPCClient,
    private readonly logger: LoggerService,
    private readonly lookAgain?: TrainingLookAgain,
    private readonly random: () => number = Math.random,
  ) {
    this.core()
      .getTrainingCollectionEnabled()
      .then((enabled) => {
        this.enabled = enabled;
      })
      .catch(() => {});
    this.core()
      .getTrainingSecondLook()
      .then((secondLook) => {
        this.secondLook = secondLook;
      })
      .catch(() => {});

    this.proxy
      .subscribe<{ type: string; data?: { enabled?: boolean; secondLook?: boolean } }>(NamespaceManager.coreManagerNamespaces().coreManagerSubject, (msg) => {
        if (msg.type !== 'trainingSettingsChanged') return;
        this.enabled = msg.data?.enabled !== false;
        this.secondLook = msg.data?.secondLook !== false;
        if (this.enabled) {
          this.disabledUntil = 0;
        } else {
          this.discard();
        }
      })
      .then((unsub) => {
        this.unsubscribe = unsub;
      })
      .catch(() => {});
  }

  public wantsFrame(eventId: string | undefined, subjects: TrainingSubject[] = []): boolean {
    if (!this.enabled || this.pending) return false;
    const now = Date.now();
    if (now < this.disabledUntil) return false;
    // an open window only accepts a clear upgrade, everything else is free ticks
    if (this.held && this.held.eventId === eventId) return !this.held.random && this.novelScore(subjects, now) > this.held.score * SCORE_IMPROVEMENT;
    const firstPlate = subjects.some((s) => s.label === 'license_plate' && this.isFirst(s));
    if (now - this.lastFlushAt < (firstPlate ? FIRST_PLATE_INTERVAL_MS : FLUSH_INTERVAL_MS)) return false;
    // a stuck-open event must not churn the whole per-camera pool
    if (eventId && this.sentEventId === eventId && this.eventSamples >= MAX_SAMPLES_PER_EVENT) return false;
    return subjects.some((s) => !s.hint && this.isNovel(s, now));
  }

  public consider(eventId: string, scene: Uint8Array, boxes: TrainingCandidateBox[], capturedAt: number, subjects: TrainingSubject[], shot: TrainingShot = {}): void {
    if (boxes.length === 0 || !this.wantsFrame(eventId, subjects)) return;

    if (this.held && this.held.eventId !== eventId) this.flush();

    const score = this.novelScore(subjects, Date.now());
    if (this.held) {
      this.held.scene = scene;
      this.held.boxes = boxes;
      this.held.subjects = subjects;
      this.held.capturedAt = capturedAt;
      this.held.score = score;
      this.held.shot = shot;
      return;
    }

    this.held = { eventId, scene, boxes, subjects, capturedAt, score, shot, random: this.random() < RANDOM_WINDOW_SHARE };
    this.holdTimer = setTimeout(() => this.flush(), HOLD_WINDOW_MS);
  }

  public observe(observations: SceneObservation[], now: number): void {
    this.sceneMemory = this.sceneMemory.filter((spot) => now - spot.lastSeenAt <= SCENE_FORGET_MS);
    if (this.sceneMemory.length === 0) return;
    for (const seen of observations) {
      const spot = this.matchSpot(seen.label, seen.box, now);
      if (spot) spot.lastSeenAt = now;
    }
  }

  public flushNow(): void {
    this.flush();
  }

  public destroy(): void {
    this.flush(false);
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  private core(): CoreManagerInterface {
    this.rpc ??= this.proxy.createProxy<CoreManagerInterface>(NamespaceManager.coreManagerNamespaces().coreManagerRpc);
    return this.rpc;
  }

  private discard(): void {
    if (this.holdTimer) clearTimeout(this.holdTimer);
    this.holdTimer = undefined;
    this.held = undefined;
  }

  private matchSpot(label: string, box: BoundingBox, now: number): SceneSpot | undefined {
    let best: SceneSpot | undefined;
    let bestIou = SAME_SPOT_IOU;
    for (const spot of this.sceneMemory) {
      if (spot.label !== label || now - spot.lastSeenAt > SCENE_FORGET_MS) continue;
      const overlap = iou(spot.box, box);
      if (overlap >= bestIou) {
        best = spot;
        bestIou = overlap;
      }
    }
    return best;
  }

  private isFirst(subject: TrainingSubject): boolean {
    return subject.first !== undefined && !this.shownAttributes.has(subject.first.key);
  }

  private isNovel(subject: TrainingSubject, now: number): boolean {
    return this.isFirst(subject) || this.matchSpot(subject.label, subject.box, now) === undefined;
  }

  private novelScore(subjects: TrainingSubject[], now: number): number {
    return subjects.reduce((sum, s) => {
      if (s.first && this.isFirst(s)) return sum + s.first.score;
      return sum + (this.isNovel(s, now) ? s.score : 0);
    }, 0);
  }

  private async searchAgain({ scene, boxes }: HeldCandidate): Promise<TrainingCandidateBox[]> {
    try {
      return (await this.lookAgain?.(scene, boxes)) ?? boxes;
    } catch (error) {
      this.logger.debug('Second look at a training frame failed:', error);
      return boxes;
    }
  }

  private flush(secondLook = this.secondLook): void {
    const held = this.held;
    this.discard();
    if (!held) return;

    this.pending = true;
    this.lastFlushAt = Date.now();

    (secondLook ? this.searchAgain(held) : Promise.resolve(held.boxes))
      .then((boxes) => {
        held.boxes = boxes;
        return this.core().ingestTrainingCandidate({
          cameraId: this.cameraId,
          eventId: held.eventId,
          capturedAt: held.capturedAt,
          boxes,
          scene: held.scene,
          ...held.shot,
          selection: (held.random ? 'random' : 'scored') satisfies TrainingSelection,
          selectionScore: held.score,
        });
      })
      .then((result) => {
        if (result === 'stored') {
          if (this.sentEventId !== held.eventId) this.eventSamples = 0;
          this.sentEventId = held.eventId;
          this.eventSamples += 1;
          if (this.shownAttributes.size > MAX_SHOWN_ATTRIBUTES) this.shownAttributes.clear();
          for (const { first } of held.subjects) {
            if (first) this.shownAttributes.add(first.key);
          }
          // positions are charged for the shipped frame only, every shipped box counts, statics included
          const now = Date.now();
          for (const box of held.boxes) {
            // a suggestion is no label, its spot stays free for a confident sighting
            if (box.source === 'suggestion') continue;
            const spot = this.matchSpot(box.label, box, now);
            if (spot) {
              spot.box = { x: box.x, y: box.y, width: box.width, height: box.height };
              spot.lastSeenAt = now;
            } else {
              this.sceneMemory.push({ label: box.label, box: { x: box.x, y: box.y, width: box.width, height: box.height }, lastSeenAt: now });
            }
          }
          if (this.sceneMemory.length > MAX_SCENE_SPOTS) {
            this.sceneMemory.sort((a, b) => b.lastSeenAt - a.lastSeenAt);
            this.sceneMemory.length = MAX_SCENE_SPOTS;
          }
        } else if (result === 'disabled') {
          this.enabled = false;
          this.disabledUntil = Date.now() + DISABLED_BACKOFF_MS;
        }
      })
      .catch((error: unknown) => {
        this.logger.debug('Training candidate was not taken:', error);
      })
      .finally(() => {
        this.pending = false;
      });
  }
}
