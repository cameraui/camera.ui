import { normalizePlateText } from '../../camera/decoder/plate-vote.js';

import type { DetectionEvent, DetectionEventType } from '@camera.ui/sdk';

export interface DetectionFilter {
  phases: DetectionEventType[];
  labels: string[];
  confidence: number;
  faces?: string[];
  plates?: string[];
  audio?: string[];
  classes?: string[];
}

export interface DetectionMatch {
  label: string;
  confidence: number;
  faces: string[];
  plates: string[];
}

interface Seen {
  types: Set<string>;
  scores: Map<string, number>;
  audio: Map<string, number>;
  faces: Map<string, string>;
  plates: Set<string>;
  classes: Map<string, { label: string; score: number }>;
}

interface TrackedSegment {
  index: number | undefined;
  fromStart: boolean;
  started: boolean;
}

interface TrackedEvent {
  id: string;
  fromStart: boolean;
  started: boolean;
  seen: Seen;
  segment?: TrackedSegment;
}

export const DETECTION_PHASES: DetectionEventType[] = ['start', 'update', 'end', 'segment-start', 'segment-update', 'segment-end'];
export const DETECTION_KINDS = ['motion', 'person', 'vehicle', 'animal', 'face', 'license_plate', 'audio', 'classifier'] as const;

const UNKNOWN_FACE = 'unknown';
const NOT_CLASSIFIER = new Set(['face', 'license_plate', 'clip']);
const KIND_KEYS = new Set<string>(['face', 'license_plate', 'audio', 'classifier']);

export function readDetectionFilter(data: Record<string, unknown>): DetectionFilter {
  const phases = strings(data.eventPhase) as DetectionEventType[];
  const kinds = strings(data.detectionLabels);
  const kind = (key: string, values: string[]) => (values.length > 0 || kinds.includes(key) ? values : undefined);
  return {
    phases: phases.length > 0 ? phases : DETECTION_PHASES,
    labels: kinds.filter((label) => !KIND_KEYS.has(label)),
    confidence: typeof data.confidenceThreshold === 'number' ? data.confidenceThreshold : 0,
    faces: kind('face', lowered(data.faceFilter)),
    plates: kind('license_plate', strings(data.licensePlateFilter).map(normalizePlateText).filter(Boolean)),
    audio: kind('audio', lowered(data.audioLabels)),
    classes: kind('classifier', lowered(data.classifierFilter)),
  };
}

export class DetectionMatcher {
  private tracked?: TrackedEvent;

  constructor(private filter: DetectionFilter) {}

  public offer(type: DetectionEventType, event: DetectionEvent): DetectionMatch | undefined {
    if (this.tracked?.id !== event.id) this.tracked = { id: event.id, fromStart: type === 'start', started: false, seen: emptySeen() };
    const tracked = this.tracked;
    const message = seenIn(event);
    merge(tracked.seen, message);
    if (type === 'end') this.tracked = undefined;

    const { phases } = this.filter;
    let hit: Seen | undefined;

    // an event starts with motion or a sensor, the object, face or plate the filter waits for joins later
    if (type !== 'end' && phases.includes('start') && tracked.fromStart && !tracked.started && this.matches(tracked.seen)) {
      tracked.started = true;
      hit = tracked.seen;
    }
    if ((type === 'update' || type === 'end') && phases.includes(type) && this.matches(tracked.seen)) hit = tracked.seen;

    if (type.startsWith('segment-')) {
      const segment = trackSegment(tracked, type, event);
      if (phases.includes('segment-start') && segment.fromStart && !segment.started && this.matches(message)) {
        segment.started = true;
        hit ??= message;
      }
      if (type !== 'segment-start' && phases.includes(type) && this.matches(message)) hit ??= message;
    }

    return hit && this.describe(hit);
  }

  private matches(seen: Seen): boolean {
    const { labels, confidence, faces, plates, audio, classes } = this.filter;
    if (labels.length === 0 && !faces && !plates && !audio && !classes) {
      return confidence === 0 || seen.scores.size === 0 || Math.max(...seen.scores.values()) >= confidence;
    }
    return (
      labels.some((label) => labelSeen(seen, label, confidence)) ||
      (faces !== undefined && knownFaces(seen).some(([key]) => faces.length === 0 || faces.includes(key))) ||
      (plates !== undefined && [...seen.plates].some((plate) => plates.length === 0 || plates.includes(plate))) ||
      (audio !== undefined && [...seen.audio.keys()].some((label) => audio.length === 0 || audio.includes(label))) ||
      this.classSeen(seen) !== undefined
    );
  }

  private classSeen(seen: Seen): { label: string; score: number } | undefined {
    const { classes } = this.filter;
    if (!classes) return undefined;
    if (classes.length === 0) return seen.classes.values().next().value;
    return classes.map((term) => seen.classes.get(term)).find((hit) => hit !== undefined);
  }

  private describe(seen: Seen): DetectionMatch {
    const { labels, confidence: threshold, audio } = this.filter;
    const object = labels.find((candidate) => labelSeen(seen, candidate, threshold));
    const sound = audio && [...seen.audio.keys()].find((label) => audio.length === 0 || audio.includes(label));
    const classified = this.classSeen(seen);
    const label = object ?? classified?.label ?? sound ?? bestOf(seen.scores) ?? bestOf(seen.audio) ?? seen.types.values().next().value ?? '';
    const confidence =
      seen.scores.get(label) ??
      seen.audio.get(label) ??
      (classified?.label === label ? classified.score : undefined) ??
      Math.max(0, ...seen.scores.values(), ...seen.audio.values());
    return { label, confidence, faces: knownFaces(seen).map(([, name]) => name), plates: [...seen.plates] };
  }
}

function trackSegment(tracked: TrackedEvent, type: DetectionEventType, event: DetectionEvent): TrackedSegment {
  if (!tracked.segment || type === 'segment-start' || tracked.segment.index !== event.segmentIndex) {
    tracked.segment = { index: event.segmentIndex, fromStart: type === 'segment-start', started: false };
  }
  return tracked.segment;
}

function labelSeen(seen: Seen, label: string, confidence: number): boolean {
  const score = seen.scores.get(label);
  return score !== undefined ? score >= confidence : seen.types.has(label);
}

function knownFaces(seen: Seen): [string, string][] {
  return [...seen.faces].filter(([key]) => key !== UNKNOWN_FACE);
}

function bestOf(scores: Map<string, number>): string | undefined {
  let best: string | undefined;
  for (const [label, score] of scores) {
    if (best === undefined || score > scores.get(best)!) best = label;
  }
  return best;
}

function emptySeen(): Seen {
  return { types: new Set(), scores: new Map(), audio: new Map(), faces: new Map(), plates: new Set(), classes: new Map() };
}

function seenIn(event: DetectionEvent): Seen {
  const seen = emptySeen();
  for (const type of event.types) seen.types.add(type);
  for (const trigger of event.triggers) {
    if (trigger.type === 'audio' && trigger.label) keepBest(seen.audio, trigger.label.toLowerCase(), trigger.score ?? 0);
  }
  for (const segment of event.segments ?? []) {
    for (const detection of segment.detections ?? []) keepBest(seen.scores, detection.label, detection.score);
    for (const attribute of segment.attributes ?? []) {
      if (!attribute.label) continue;
      if (attribute.type === 'face') seen.faces.set(attribute.label.toLowerCase(), attribute.label);
      if (attribute.type === 'license_plate') seen.plates.add(normalizePlateText(attribute.label));
      if (!NOT_CLASSIFIER.has(attribute.type)) {
        // a filter names the category or the result, the result is what the flow gets
        const result = { label: attribute.label, score: attribute.confidence ?? 0 };
        seen.classes.set(attribute.label.toLowerCase(), result);
        if (!seen.classes.has(attribute.type.toLowerCase())) seen.classes.set(attribute.type.toLowerCase(), result);
      }
    }
  }
  return seen;
}

function merge(into: Seen, from: Seen): void {
  for (const type of from.types) into.types.add(type);
  for (const [label, score] of from.scores) keepBest(into.scores, label, score);
  for (const [label, score] of from.audio) keepBest(into.audio, label, score);
  for (const [key, name] of from.faces) into.faces.set(key, name);
  for (const plate of from.plates) into.plates.add(plate);
  for (const [term, result] of from.classes) if (!into.classes.has(term)) into.classes.set(term, result);
}

function keepBest(scores: Map<string, number>, label: string, score: number): void {
  if (score > (scores.get(label) ?? -1)) scores.set(label, score);
}

function lowered(value: unknown): string[] {
  return strings(value)
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string' && entry !== '') : [];
}
