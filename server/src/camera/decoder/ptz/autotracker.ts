import { PTZCapability, PTZProperty } from '@camera.ui/sdk';
import { WRITE_CALL_TIMEOUT_MS } from '@camera.ui/sdk/internal';

import { NamespaceManager } from '../../../rpc/namespaces.js';
import { boxAnchorInPolygon, normalizePolygon } from '../../utils/filter.js';
import { PAN_TO_IMAGE_RATIO } from '../detection-pipeline.js';

import type { Logger } from '@camera.ui/common/logger';
import type { Promisify, RPCClient } from '@camera.ui/rpc';
import type {
  AutotrackZone,
  Detection,
  DetectionLabel,
  PtzAutotrackSettings,
  PTZPosition,
  PTZRelativeMove,
  SensorLike,
  TimeWindow,
  TrackedDetection,
} from '@camera.ui/sdk';
import type { PropertyChangedEvent } from '@camera.ui/sdk/internal';

export interface PtzPoseDelta {
  panDelta: number;
  tiltDelta: number;
}

const MIN_SPEED = 0.4;
const MAX_SPEED = 1.0;
const MIN_PULSE_MS = 250;
const MAX_PULSE_MS = 1000;

const MIN_COMMAND_INTERVAL_MS = 200;
const STILL_SPEED = 0.03;
const MAX_LEAD_DISPLACEMENT = 0.45;
const AIM_CONFIRM_FRAMES = 3;
const AIM_IMMEDIATE_ERROR = 0.25;

const POSE_EPSILON = 0.002;
const AIM_SETTLE_MS = 600;
const EDGE_TOUCH_MARGIN = 0.02;
const EDGE_ERR_FLOOR = 0.3;
const POST_STOP_MOTION_SETTLE_MS = 1200;
const MOVE_WATCHDOG_MS = 5000;
const HOME_WATCHDOG_MS = 20_000;
const HOME_RETRY_MS = 60_000;
const TARGET_MISS_GRACE_MS = 3000;
const CONTINUATION_GATE = 0.08;
const CONTINUATION_MAX_S = 6;
const CONTINUATION_GATE_MAX = 0.3;
const AIM_VELOCITY_ALPHA = 0.3;
const AIM_VELOCITY_MAX_GAP_S = 3;
const EXTERNAL_COOLDOWN_MS = 45_000;

// measured on a camera that turns in steps, a rough fit is enough
const STEP_SIZE = 0.12;
const STEP_TURN_MS = 250;
const STEP_PICTURE_LAG_MS = 800;
const STEP_INTERVAL_MS = 300;
const STEP_DEAD_ZONE = 0.1;
const STEP_TURN_BACK_MS = 1600;
const STEP_BLOCKED_MS = 10_000;
const STEP_PACE_WINDOW_MS = 900;

const DEFAULT_SPEED_GAIN = 2.0;
const DEFAULT_LEAD_MS = 1500;
const DEFAULT_PAN_RATE = 0.85;

type MoveStrategy = 'relative' | 'absolute' | 'velocity' | 'step';

type AutotrackState = 'idle' | 'active' | 'lost';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function minutesOfDay(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function withinWindow(window: TimeWindow | undefined, at: number): boolean {
  if (!window?.from || !window?.to) return true;

  const from = minutesOfDay(window.from);
  const to = minutesOfDay(window.to);
  if (from === null || to === null || from === to) return true;

  try {
    const local = new Date(new Date(at).toLocaleString('en-US', { timeZone: window.timezone }));
    const minutes = local.getHours() * 60 + local.getMinutes();
    // a window that ends before it starts runs across midnight
    return from < to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
  } catch {
    return true;
  }
}

interface TimedPoint {
  at: number;
  x: number;
  y: number;
}

export interface PtzSensorInfo {
  pluginId: string;
  sensorId: string;
  capabilities: string[];
}

export interface PtzAutotrackerDeps {
  logger: Logger;
  proxy: RPCClient;
  cameraId: string;
  settings?: PtzAutotrackSettings;
  zones: AutotrackZone[];
  onSuppressionActivated: () => void;
}

export class PtzAutotracker {
  private sensorInfo?: PtzSensorInfo;
  private watcherUnsubscribe?: () => void;
  private settings?: PtzAutotrackSettings;
  private zones: AutotrackZone[] = [];

  private isPtzMoving = false;
  private state: AutotrackState = 'idle';
  private activeTrackId?: number;
  private targetCentered = false;
  private lostSinceTs = 0;
  private missingSince = 0;
  private aim?: { x: number; y: number; at: number; vx: number; vy: number; shiftX: number; shiftY: number; label: string; width: number; height: number };
  private companions = new Set<number>();
  private lastCommandAt = 0;
  private stopTimer?: NodeJS.Timeout;
  private moveWatchdog?: NodeJS.Timeout;
  private homeTimer?: NodeJS.Timeout;
  private atHome = false;
  private homing = false;
  private lastStopIssuedAt = 0;
  private ownMoveUntil = 0;
  private externalControlUntil = 0;
  private lastStrategy?: MoveStrategy;
  private currentPose: { pan: number; tilt: number; zoom: number } = { pan: 0, tilt: 0, zoom: 0 };
  private writeRefused = false;

  private aimStreak = { x: { dir: 0, frames: 0 }, y: { dir: 0, frames: 0 } };

  private lastMove?: { pose: { pan: number; tilt: number }; panDir: number; tiltDir: number };
  private pinnedPan?: { dir: number; pose: number };
  private pinnedTilt?: { dir: number; pose: number };
  private referencePose?: { pan: number; tilt: number };

  private steps: TimedPoint[] = [];
  private sightings: TimedPoint[] = [];
  private refusedSteps = 0;
  private blockedStep?: { x: number; y: number; until: number };

  constructor(private readonly deps: PtzAutotrackerDeps) {
    this.settings = deps.settings;
    this.updateZones(deps.zones);
  }

  public updateSettings(settings: PtzAutotrackSettings | undefined): void {
    this.settings = settings;
    if (!settings?.enabled) this.reset();
    this.waitForHome();
  }

  public updateZones(zones: AutotrackZone[]): void {
    this.zones = zones.map((zone) => ({ ...zone, points: normalizePolygon(zone.points) }));
    this.waitForHome();
  }

  public get suppressionActive(): boolean {
    if (this.isPtzMoving) return true;
    if (this.lastStopIssuedAt > 0 && Date.now() - this.lastStopIssuedAt < POST_STOP_MOTION_SETTLE_MS) return true;
    return false;
  }

  public get following(): string | undefined {
    return this.state === 'active' ? this.aim?.label : undefined;
  }

  public isBoundTo(sensorId: string): boolean {
    return this.sensorInfo?.sensorId === sensorId;
  }

  public async bind(info: PtzSensorInfo): Promise<void> {
    this.teardown();
    this.sensorInfo = { ...info, capabilities: [...info.capabilities] };

    try {
      const values = await this.getPtzRpc(info).getValues();
      const initialPos = values[PTZProperty.Position] as PTZPosition | undefined;
      if (initialPos) {
        this.currentPose = { pan: initialPos.pan ?? 0, tilt: initialPos.tilt ?? 0, zoom: initialPos.zoom ?? 0 };
      }
    } catch {
      // ignore
    }

    const subject = NamespaceManager.sensorEventNamespaces(info.sensorId).sensorSubject;
    this.watcherUnsubscribe = await this.deps.proxy.subscribe<{ type: string; data: PropertyChangedEvent }>(subject, (msg) => {
      if (msg.type !== 'property:changed') return;
      if (msg.data.sensorId !== this.sensorInfo?.sensorId) return;
      if ((msg.data.property as PTZProperty) === PTZProperty.Moving) {
        this.handleMovementChange(msg.data.value as boolean);
      } else if ((msg.data.property as PTZProperty) === PTZProperty.Position) {
        this.handlePositionChange(msg.data.value as PTZPosition | undefined);
      }
    });
    this.waitForHome();
  }

  public unbind(sensorId: string): void {
    if (this.sensorInfo?.sensorId !== sensorId) return;
    this.teardown();
  }

  public setCapabilities(sensorId: string, capabilities: string[]): void {
    if (this.sensorInfo?.sensorId !== sensorId) return;
    this.sensorInfo.capabilities = [...capabilities];
    this.waitForHome();
  }

  public handleObjectDetections(detections: readonly TrackedDetection[]): void {
    const settings = this.settings;
    if (!settings?.enabled) return;
    const ptz = this.sensorInfo;
    if (!ptz) return;

    const now = Date.now();

    if (!withinWindow(settings.activeHours, now)) {
      if (this.state === 'active') {
        this.deps.logger.trace('[autotracker] outside the active hours, resting');
        this.letGo(now);
      }
      return;
    }

    // the late picture is part of the step calculation, every other camera is aimed only once it stands still
    if (this.state !== 'active' || this.pickStrategy(ptz) !== 'step') {
      if (this.isPtzMoving) {
        return;
      }
      // frames right after a stop were captured mid-move, aiming on them overshoots
      if (this.lastStopIssuedAt > 0 && now - this.lastStopIssuedAt < AIM_SETTLE_MS) {
        return;
      }
    }

    if (now < this.externalControlUntil) {
      return;
    }

    const targets = this.filterTargets(detections, settings);

    switch (this.state) {
      case 'idle':
        this.stepIdle(targets, now);
        return;
      case 'active':
        this.stepActive(ptz, targets, settings, now);
        return;
      case 'lost':
        this.stepLost(targets, now);
        return;
    }
  }

  public handlePresenceDetections(detections: readonly Detection[]): void {
    const settings = this.settings;
    if (!settings?.enabled) return;
    if (!this.sensorInfo) return;
    if (!withinWindow(settings.activeHours, Date.now())) return;

    // external sensors only extend the LOST grace, never drive the motor
    if (this.state === 'lost' && this.filterTargets(detections, settings).length > 0) {
      this.lostSinceTs = Date.now();
    }
  }

  public dispose(): void {
    this.teardown();
  }

  public consumePoseDelta(): PtzPoseDelta | undefined {
    if (!this.referencePose) return undefined;
    // emit even (0,0) once seeded, toggling the transform mid-session would strand filter state
    return {
      panDelta: this.currentPose.pan - this.referencePose.pan,
      tiltDelta: this.currentPose.tilt - this.referencePose.tilt,
    };
  }

  private get zoned(): boolean {
    // the zones are drawn on the picture of the home position
    return this.zones.length > 0 && !!this.sensorInfo?.capabilities.includes(PTZCapability.Home);
  }

  private inZone(target: TrackedDetection): boolean {
    return this.zones.some((zone) => this.followedIn(zone, target.label) && boxAnchorInPolygon(target.box, zone.points));
  }

  private followedIn(zone: AutotrackZone, label: DetectionLabel): boolean {
    return zone.labels.length === 0 || zone.labels.includes(label);
  }

  private pickLargestFresh(targets: readonly TrackedDetection[]): TrackedDetection | undefined {
    const { zoned } = this;
    if (zoned && !this.atHome) return undefined;
    let best: TrackedDetection | undefined;
    let bestArea = -1;
    for (const t of targets) {
      if (typeof t.trackId !== 'number') continue;
      if (zoned && !this.inZone(t)) continue;
      const area = t.box.width * t.box.height;
      if (area > bestArea) {
        best = t;
        bestArea = area;
      }
    }
    return best;
  }

  private follow(target: TrackedDetection, now: number): void {
    this.activeTrackId = target.trackId;
    this.missingSince = 0;
    this.aim = undefined;
    this.companions.clear();
    this.sightings = [];
    this.observe(target, now);
    this.targetCentered = false;
    this.state = 'active';
  }

  private observe(target: TrackedDetection, now: number): void {
    const x = target.box.x + target.box.width / 2;
    const y = target.box.y + target.box.height / 2;
    const prev = this.aim;
    let vx = prev?.vx ?? target.trackVelocity?.x ?? 0;
    let vy = prev?.vy ?? target.trackVelocity?.y ?? 0;
    // the target's own motion is the picture displacement minus what our moves shifted
    if (prev) {
      const dt = (now - prev.at) / 1000;
      if (dt >= 0.05 && dt <= AIM_VELOCITY_MAX_GAP_S) {
        vx += ((x - prev.x - prev.shiftX) / dt - vx) * AIM_VELOCITY_ALPHA;
        vy += ((y - prev.y - prev.shiftY) / dt - vy) * AIM_VELOCITY_ALPHA;
      }
    }
    this.aim = { x, y, at: now, vx, vy, shiftX: 0, shiftY: 0, label: target.label, width: target.box.width, height: target.box.height };
  }

  private shifted(pan: number, tilt: number): void {
    if (!this.aim) return;
    this.aim.shiftX -= pan;
    this.aim.shiftY += tilt;
  }

  private continuation(targets: readonly TrackedDetection[], now: number): TrackedDetection | undefined {
    const aim = this.aim;
    if (!aim) return undefined;
    const dt = (now - aim.at) / 1000;
    if (dt > CONTINUATION_MAX_S) return undefined;
    const shift = this.stepShift(aim.at, now);
    const px = aim.x + aim.shiftX + shift.x + aim.vx * dt;
    const py = aim.y + aim.shiftY + shift.y + aim.vy * dt;
    const slack = this.stepSlack(aim.at);
    const gateX = Math.min(CONTINUATION_GATE_MAX, Math.max(aim.width * 1.5, CONTINUATION_GATE) + Math.abs(aim.vx) * dt * 2 + Math.abs(aim.shiftX) * 0.3 + slack.x);
    const gateY = Math.min(CONTINUATION_GATE_MAX, Math.max(aim.height * 0.5, CONTINUATION_GATE) + Math.abs(aim.vy) * dt * 2 + Math.abs(aim.shiftY) * 0.3 + slack.y);
    let best: TrackedDetection | undefined;
    let bestDist = Infinity;
    for (const t of targets) {
      if (typeof t.trackId !== 'number' || t.trackId === this.activeTrackId || t.label !== aim.label || this.companions.has(t.trackId)) continue;
      const dx = Math.abs(t.box.x + t.box.width / 2 - px) / gateX;
      const dy = Math.abs(t.box.y + t.box.height / 2 - py) / gateY;
      if (dx > 1 || dy > 1) continue;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        best = t;
        bestDist = dist;
      }
    }
    return best;
  }

  private onlyOneAround(targets: readonly TrackedDetection[]): TrackedDetection | undefined {
    // a zone says who is followed, a stranger further out is not
    if (this.zoned || this.companions.size > 0) return undefined;
    // nobody else was there, whoever shows up after the gap is the target that turned around
    const alike = targets.filter((t) => typeof t.trackId === 'number' && t.label === this.aim?.label);
    return alike.length === 1 ? alike[0] : undefined;
  }

  private stepIdle(targets: readonly TrackedDetection[], now: number): void {
    const best = this.pickLargestFresh(targets);
    if (!best) return;
    this.deps.logger.trace(`[autotracker] following ${best.label}#${best.trackId}`);
    this.follow(best, now);
  }

  private stepActive(ptz: PtzSensorInfo, targets: readonly TrackedDetection[], settings: PtzAutotrackSettings, now: number): void {
    let target = targets.find((t) => t.trackId === this.activeTrackId);
    if (!target) {
      // a pan or a gap can give the same person a new id, the track where the target should be takes over
      target = this.continuation(targets, now) ?? this.onlyOneAround(targets);
      if (target) {
        this.deps.logger.trace(`[autotracker] target #${this.activeTrackId} continues as #${target.trackId}`);
        this.activeTrackId = target.trackId;
      }
    }
    if (!target) {
      // hold the pose through the gap instead of handing the camera to another person
      this.missingSince ||= now;
      if (now - this.missingSince < TARGET_MISS_GRACE_MS) return;
      this.deps.logger.trace(`[autotracker] lost target #${this.activeTrackId}`);
      this.letGo(now);
      return;
    }
    this.missingSince = 0;
    this.observe(target, now);
    for (const t of targets) {
      if (typeof t.trackId === 'number' && t.trackId !== target.trackId) this.companions.add(t.trackId);
    }

    const strategy = this.pickStrategy(ptz);
    if (strategy !== this.lastStrategy) {
      this.lastStrategy = strategy;
      this.deps.logger.trace(`[autotracker] move strategy: ${strategy}`);
    }
    if (strategy === 'step') {
      this.stepTowards(ptz, target, now);
      return;
    }

    const cx = target.box.x + target.box.width * 0.5;
    const cy = target.box.y + target.box.height * 0.5;

    // lead across the move and settle window in real time, velocity is frame widths per second
    const leadSec = (settings.leadMs ?? DEFAULT_LEAD_MS) / 1000;
    const vx = this.aim?.vx ?? 0;
    const vy = this.aim?.vy ?? 0;
    // the speed estimate never quite reaches zero, so the lead fades out with the speed
    const leadScale = clamp((Math.hypot(vx, vy) - STILL_SPEED) / STILL_SPEED, 0, 1);
    const leadX = clamp(vx * leadSec * leadScale, -MAX_LEAD_DISPLACEMENT, MAX_LEAD_DISPLACEMENT);
    const leadY = clamp(vy * leadSec * leadScale, -MAX_LEAD_DISPLACEMENT, MAX_LEAD_DISPLACEMENT);

    let errX = cx + leadX - 0.5;
    let errY = cy + leadY - 0.5;

    errX = this.pushToEdge(errX, target.box.x, target.box.width);
    errY = this.pushToEdge(errY, target.box.y, target.box.height);

    const deadZone = settings.triggerDeadZone;

    const outsideDeadZone = Math.abs(errX) > deadZone || Math.abs(errY) > deadZone;
    if (!outsideDeadZone) {
      this.targetCentered = true;
      this.resetAimStreak();
      return;
    }

    // an off-centre target is approached at once, once centred only a displacement lasting a few frames counts
    const confirmedX = this.confirmAxis('x', errX, deadZone);
    const confirmedY = this.confirmAxis('y', errY, deadZone);
    if (this.targetCentered && !confirmedX && !confirmedY) return;

    if (now - this.lastCommandAt < MIN_COMMAND_INTERVAL_MS) return;

    // command space for the displacement strategies: pan +right, tilt +up
    const cmdPan = confirmedX ? errX : 0;
    const cmdTilt = confirmedY ? -errY : 0;

    if (strategy === 'relative') {
      // err is already in frame fractions, the firmware drives the exact distance
      const move = this.applyPins(cmdPan, cmdTilt);
      if (!move) return;
      this.lastCommandAt = now;
      this.rememberMove(Math.sign(move.pan), Math.sign(move.tilt));
      this.sendRelativeMove(ptz, { panDelta: move.pan, tiltDelta: move.tilt, zoomDelta: 0 });
      this.shifted(move.pan, move.tilt);
      this.deps.logger.trace(`[autotracker] relative move err=(${errX.toFixed(2)},${errY.toFixed(2)})`);
      return;
    }

    if (strategy === 'absolute') {
      const move = this.applyPins(cmdPan, cmdTilt);
      if (!move) return;
      const target = {
        pan: clamp(this.currentPose.pan + move.pan / PAN_TO_IMAGE_RATIO, -1, 1),
        tilt: clamp(this.currentPose.tilt + move.tilt / PAN_TO_IMAGE_RATIO, -1, 1),
        // a camera can report a pose outside the space it accepts
        zoom: clamp(this.currentPose.zoom, -1, 1),
      };

      // a space-limit clamp can pin the target onto the pose, a 360° camera crosses that seam only by velocity
      const panProgress = Math.abs(target.pan - this.currentPose.pan) > POSE_EPSILON;
      const tiltProgress = Math.abs(target.tilt - this.currentPose.tilt) > POSE_EPSILON;
      if (panProgress || tiltProgress) {
        this.lastCommandAt = now;
        // clamped axes stay dir 0: the clamp is not an end-stop
        this.rememberMove(panProgress ? Math.sign(move.pan) : 0, tiltProgress ? Math.sign(move.tilt) : 0);
        this.sendAbsoluteMove(ptz, target);
        this.shifted((target.pan - this.currentPose.pan) * PAN_TO_IMAGE_RATIO, (target.tilt - this.currentPose.tilt) * PAN_TO_IMAGE_RATIO);
        this.deps.logger.trace(`[autotracker] absolute move to (${target.pan.toFixed(3)},${target.tilt.toFixed(3)}) err=(${errX.toFixed(2)},${errY.toFixed(2)})`);
        return;
      }

      this.deps.logger.trace(`[autotracker] absolute target pinned at space limits, trying velocity err=(${errX.toFixed(2)},${errY.toFixed(2)})`);
    }

    // the minor axis is scaled so both arrive together, its own speed floor would overshoot
    const speedGain = settings.trackingSpeed ?? DEFAULT_SPEED_GAIN;
    const panRate = settings.panRate ?? DEFAULT_PAN_RATE;
    const absX = confirmedX ? Math.abs(errX) : 0;
    const absY = confirmedY ? Math.abs(errY) : 0;
    const domErr = Math.max(absX, absY);
    const domSpeed = Math.min(MAX_SPEED, Math.max(MIN_SPEED, domErr * speedGain));

    // pulse sized to close the dominant error once, panRate is travel per second at full speed
    const estMs = (domErr / Math.max(0.01, domSpeed * panRate)) * 1000;
    const pulseMs = Math.max(MIN_PULSE_MS, Math.min(MAX_PULSE_MS, estMs));
    const pulseSec = pulseMs / 1000;
    const minorSpeed = (err: number) => Math.min(MAX_SPEED, err / Math.max(0.01, panRate * pulseSec));

    // tilt is inverted: image Y grows downward, positive ONVIF tilt rotates up
    const finalPan = absX === 0 ? 0 : Math.sign(errX) * (absX === domErr ? domSpeed : minorSpeed(absX));
    const finalTilt = absY === 0 ? 0 : -Math.sign(errY) * (absY === domErr ? domSpeed : minorSpeed(absY));

    this.sendVelocity(ptz, { panSpeed: finalPan, tiltSpeed: finalTilt, zoomSpeed: 0 });
    this.shifted(finalPan * panRate * pulseSec, finalTilt * panRate * pulseSec);
    this.lastCommandAt = now;
    this.deps.logger.trace(
      `[autotracker] move pan=${finalPan.toFixed(2)} tilt=${finalTilt.toFixed(2)} pulse=${Math.round(pulseMs)}ms err=(${errX.toFixed(2)},${errY.toFixed(2)})`,
    );

    this.clearStopTimer();
    this.stopTimer = setTimeout(() => {
      this.stopTimer = undefined;
      if (!this.sensorInfo) return;
      this.sendVelocity(this.sensorInfo, { panSpeed: 0, tiltSpeed: 0, zoomSpeed: 0 });
    }, pulseMs);
  }

  private stepTowards(ptz: PtzSensorInfo, target: TrackedDetection, now: number): void {
    const { box } = target;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const pace = this.pace(x, y, now);
    if (this.aim) Object.assign(this.aim, { vx: pace.x, vy: pace.y });
    if (now - this.lastCommandAt < STEP_INTERVAL_MS) return;

    // steps on their way are taken off, the picture does not show them yet
    const pending = this.stepShift(now, Infinity);
    const errX = this.pushToEdge(x - 0.5, box.x, box.width) + this.stepLead(pace.x) + pending.x;
    const errY = this.pushToEdge(y - 0.5, box.y, box.height) + this.stepLead(pace.y) + pending.y;
    let dirX = this.stepDirection('x', errX, now);
    let dirY = this.stepDirection('y', errY, now);
    // the camera turns one axis at a time
    if (dirX !== 0 && dirY !== 0) {
      if (Math.abs(errX) >= Math.abs(errY)) dirY = 0;
      else dirX = 0;
    }
    if (dirX === 0 && dirY === 0) return;

    this.lastCommandAt = now;
    this.sendStep(ptz, { at: now, x: dirX * STEP_SIZE, y: dirY * STEP_SIZE });
    this.deps.logger.trace(`[autotracker] step (${dirX},${dirY}) err=(${errX.toFixed(2)},${errY.toFixed(2)})`);
  }

  private stepDirection(axis: 'x' | 'y', err: number, now: number): number {
    const dir = Math.sign(err);
    if (Math.abs(err) < STEP_DEAD_ZONE) return 0;
    if (this.blockedStep && now < this.blockedStep.until && this.blockedStep[axis] === dir) return 0;
    // turning back too early makes the camera swing, the picture has to show the last step for sure
    const last = this.steps.findLast((step) => step[axis] !== 0);
    if (last && last[axis] * dir < 0 && now - last.at < STEP_TURN_BACK_MS) return 0;
    return dir;
  }

  private stepLead(speed: number): number {
    if (Math.abs(speed) < STILL_SPEED) return 0;
    return clamp((speed * (STEP_PICTURE_LAG_MS + STEP_TURN_MS)) / 1000, -MAX_LEAD_DISPLACEMENT, MAX_LEAD_DISPLACEMENT);
  }

  private pace(x: number, y: number, now: number): { x: number; y: number } {
    this.sightings = [...this.sightings.filter((s) => now - s.at <= STEP_PACE_WINDOW_MS), { at: now, x, y }];
    const pace = { x: 0, y: 0 };
    const count = this.sightings.length;
    if (count < 4) return pace;

    // where each sighting would be in the picture of now, the slope over them is the person's own speed
    const places = this.sightings.map((s) => {
      const shift = this.stepShift(s.at, now);
      return { t: (s.at - now) / 1000, x: s.x + shift.x, y: s.y + shift.y };
    });
    const mean = (of: 't' | 'x' | 'y') => places.reduce((sum, p) => sum + p[of], 0) / count;
    const t = mean('t');
    const spread = places.reduce((sum, p) => sum + (p.t - t) ** 2, 0);
    for (const axis of ['x', 'y'] as const) {
      const middle = mean(axis);
      pace[axis] = places.reduce((sum, p) => sum + (p.t - t) * (p[axis] - middle), 0) / spread;
    }
    return pace;
  }

  private stepShift(from: number, to: number): { x: number; y: number } {
    const shift = { x: 0, y: 0 };
    const shown = (step: TimedPoint, at: number) => clamp((at - STEP_PICTURE_LAG_MS - step.at) / STEP_TURN_MS, 0, 1);
    for (const step of this.steps) {
      const share = shown(step, to) - shown(step, from);
      shift.x -= step.x * share;
      shift.y -= step.y * share;
    }
    return shift;
  }

  private stepSlack(since: number): { x: number; y: number } {
    // a step can come out smaller and show earlier than assumed
    const recent = this.steps.filter((step) => step.at > since - STEP_PICTURE_LAG_MS - STEP_TURN_MS);
    return { x: recent.reduce((sum, step) => sum + Math.abs(step.x), 0), y: recent.reduce((sum, step) => sum + Math.abs(step.y), 0) };
  }

  private pushToEdge(err: number, start: number, size: number): number {
    // a box clipped at one edge goes on beyond it, one that fills the picture does not
    const clippedStart = start <= EDGE_TOUCH_MARGIN;
    const clippedEnd = start + size >= 1 - EDGE_TOUCH_MARGIN;
    if (clippedStart === clippedEnd) return err;
    if (clippedStart) return err < 0 ? Math.min(err, -EDGE_ERR_FLOOR) : err;
    return err > 0 ? Math.max(err, EDGE_ERR_FLOOR) : err;
  }

  private confirmAxis(axis: 'x' | 'y', err: number, deadZone: number): boolean {
    const streak = this.aimStreak[axis];
    if (Math.abs(err) <= deadZone) {
      streak.dir = 0;
      streak.frames = 0;
      return false;
    }
    if (Math.abs(err) >= AIM_IMMEDIATE_ERROR) return true;

    const dir = Math.sign(err);
    streak.frames = streak.dir === dir ? streak.frames + 1 : 1;
    streak.dir = dir;
    return !this.targetCentered || streak.frames >= AIM_CONFIRM_FRAMES;
  }

  private resetAimStreak(): void {
    this.aimStreak.x = { dir: 0, frames: 0 };
    this.aimStreak.y = { dir: 0, frames: 0 };
  }

  private clearStopTimer(): void {
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = undefined;
    }
  }

  private pickStrategy(ptz: PtzSensorInfo): MoveStrategy {
    if (ptz.capabilities.includes(PTZCapability.StepMove)) return 'step';
    if (ptz.capabilities.includes(PTZCapability.RelativeMove)) return 'relative';
    // absolute needs real pose feedback, referencePose proves we get it
    if (ptz.capabilities.includes(PTZCapability.AbsolutePosition) && this.referencePose) return 'absolute';
    return 'velocity';
  }

  private applyPins(pan: number, tilt: number): { pan: number; tilt: number } | undefined {
    this.evaluatePins();
    if (this.pinnedPan && pan !== 0 && Math.sign(pan) !== this.pinnedPan.dir) this.pinnedPan = undefined;
    if (this.pinnedTilt && tilt !== 0 && Math.sign(tilt) !== this.pinnedTilt.dir) this.pinnedTilt = undefined;
    const outPan = this.pinnedPan ? 0 : pan;
    const outTilt = this.pinnedTilt ? 0 : tilt;
    if (outPan === 0 && outTilt === 0) return undefined;
    return { pan: outPan, tilt: outTilt };
  }

  private evaluatePins(): void {
    const last = this.lastMove;
    if (!last) return;
    this.lastMove = undefined;
    // without real pose feedback a zero delta proves nothing
    if (!this.referencePose) return;
    if (last.panDir !== 0 && Math.abs(this.currentPose.pan - last.pose.pan) < POSE_EPSILON) {
      this.pinnedPan = { dir: last.panDir, pose: this.currentPose.pan };
      this.deps.logger.trace(`[autotracker] pan axis at end-stop, skipping until error flips (dir=${last.panDir})`);
    }
    if (last.tiltDir !== 0 && Math.abs(this.currentPose.tilt - last.pose.tilt) < POSE_EPSILON) {
      this.pinnedTilt = { dir: last.tiltDir, pose: this.currentPose.tilt };
      this.deps.logger.trace(`[autotracker] tilt axis at end-stop, skipping until error flips (dir=${last.tiltDir})`);
    }
  }

  private rememberMove(panDir: number, tiltDir: number): void {
    this.lastMove = { pose: { pan: this.currentPose.pan, tilt: this.currentPose.tilt }, panDir, tiltDir };
  }

  private sendRelativeMove(ptz: PtzSensorInfo, move: PTZRelativeMove): void {
    this.markOwnMoveStart();
    this.write(ptz, PTZProperty.RelativeMove, move);
  }

  private sendStep(ptz: PtzSensorInfo, step: TimedPoint): void {
    this.steps = [...this.steps.filter((s) => step.at - s.at < CONTINUATION_MAX_S * 1000), step];
    this.markOwnMoveStart();
    this.write(
      ptz,
      PTZProperty.RelativeMove,
      { panDelta: step.x, tiltDelta: -step.y, zoomDelta: 0 },
      () => {
        this.steps = this.steps.filter((s) => s !== step);
        // one refusal can be a hiccup, the second in a row is the end of the range
        if (++this.refusedSteps < 2) return;
        this.refusedSteps = 0;
        this.blockedStep = { x: Math.sign(step.x), y: Math.sign(step.y), until: Date.now() + STEP_BLOCKED_MS };
      },
      () => {
        this.refusedSteps = 0;
        const blocked = this.blockedStep;
        if (blocked && step.x * blocked.x + step.y * blocked.y < 0) this.blockedStep = undefined;
      },
    );
  }

  private sendAbsoluteMove(ptz: PtzSensorInfo, target: { pan: number; tilt: number; zoom: number }): void {
    this.markOwnMoveStart();
    this.write(ptz, PTZProperty.Position, target);
  }

  private markOwnMoveStart(): void {
    const was = this.isPtzMoving;
    this.isPtzMoving = true;
    this.leaveHome();
    if (!was) {
      this.deps.onSuppressionActivated();
    }
    this.watchMove(MOVE_WATCHDOG_MS);
  }

  private watchMove(ms: number): void {
    this.ownMoveUntil = Date.now() + ms;
    this.clearMoveWatchdog();
    this.moveWatchdog = setTimeout(() => {
      this.moveWatchdog = undefined;
      if (this.isPtzMoving) {
        this.isPtzMoving = false;
        this.lastStopIssuedAt = Date.now();
      }
      this.arriveHome();
    }, ms);
  }

  private clearMoveWatchdog(): void {
    if (this.moveWatchdog) {
      clearTimeout(this.moveWatchdog);
      this.moveWatchdog = undefined;
    }
  }

  private stepLost(targets: readonly TrackedDetection[], now: number): void {
    const reappeared = targets.find((t) => t.trackId === this.activeTrackId);
    if (reappeared) {
      this.state = 'active';
      return;
    }

    // same person under a new id or a new person, beats staring at an empty spot until the home timeout
    const successor = this.continuation(targets, now) ?? this.pickLargestFresh(targets);
    if (successor) {
      this.deps.logger.trace(`[autotracker] reacquired ${successor.label}#${successor.trackId} (was #${this.activeTrackId})`);
      this.follow(successor, now);
    }
  }

  private letGo(now: number): void {
    this.state = 'lost';
    this.lostSinceTs = now;
    this.missingSince = 0;
    this.waitForHome();
  }

  private waitForHome(ms = this.settings?.homeWaitMs): void {
    // not counted in ticks, the detection stops in a quiet scene
    clearTimeout(this.homeTimer);
    if (!this.sensorInfo || !this.settings?.enabled) return;
    this.homeTimer = setTimeout(() => this.returnHome(), ms);
  }

  private returnHome(): void {
    const ptz = this.sensorInfo;
    const settings = this.settings;
    if (!ptz?.capabilities.includes(PTZCapability.Home) || !settings?.enabled || this.state === 'active') return;
    // without a zone the camera only goes back from a target it followed
    const goesBack = this.state === 'lost' ? this.zoned || settings.returnToHome : this.zoned && !this.atHome;
    if (!goesBack) return;

    const left = Math.max(this.lostSinceTs + settings.homeWaitMs, this.externalControlUntil) - Date.now();
    if (left > 0 || this.isPtzMoving) {
      this.waitForHome(Math.max(left, 1000));
      return;
    }
    // a camera moved by hand at other times stays where it was put
    if (this.state === 'idle' && !withinWindow(settings.activeHours, Date.now())) {
      this.waitForHome(HOME_RETRY_MS);
      return;
    }

    this.activeTrackId = undefined;
    this.state = 'idle';
    if (this.atHome) return;

    this.deps.logger.trace('[autotracker] returning to the home position');
    this.sendHome(ptz);
  }

  private leaveHome(): void {
    this.atHome = false;
    this.homing = false;
  }

  private arriveHome(): void {
    if (!this.homing) return;
    this.homing = false;
    this.atHome = true;
    // a hand on the joystick right after the arrival is not ours
    this.ownMoveUntil = Date.now() + POST_STOP_MOTION_SETTLE_MS;
  }

  private filterTargets<T extends Detection>(detections: readonly T[], settings: PtzAutotrackSettings): readonly T[] {
    if (this.zoned) return detections.filter((d) => this.zones.some((zone) => this.followedIn(zone, d.label)));
    return detections.filter((d) => settings.targetLabels.includes(d.label));
  }

  private handlePositionChange(pos: PTZPosition | undefined): void {
    if (!pos) return;
    this.currentPose = {
      pan: pos.pan ?? this.currentPose.pan,
      tilt: pos.tilt ?? this.currentPose.tilt,
      zoom: pos.zoom ?? this.currentPose.zoom,
    };
    // pose moved off the pin (external reposition), axis is drivable again
    if (this.pinnedPan && Math.abs(this.currentPose.pan - this.pinnedPan.pose) > POSE_EPSILON) this.pinnedPan = undefined;
    if (this.pinnedTilt && Math.abs(this.currentPose.tilt - this.pinnedTilt.pose) > POSE_EPSILON) this.pinnedTilt = undefined;
    // seed from a real event, the SDK's (0,0) default would give the tracker a spurious offset
    this.referencePose ??= { pan: this.currentPose.pan, tilt: this.currentPose.tilt };
  }

  private handleMovementChange(moving: boolean): void {
    const now = Date.now();
    const was = this.isPtzMoving;
    this.isPtzMoving = moving;

    if (moving && now > this.ownMoveUntil) {
      // nothing of ours is in flight: a human drives the camera
      if (now >= this.externalControlUntil) {
        this.deps.logger.trace(`[autotracker] external ptz control, backing off for ${EXTERNAL_COOLDOWN_MS / 1000}s`);
      }
      this.externalControlUntil = now + EXTERNAL_COOLDOWN_MS;
      this.leaveHome();
      if (this.state === 'active') this.letGo(now);
      else this.waitForHome();
    } else if (!moving && now < this.externalControlUntil) {
      // cooldown counts from the last external stop
      this.externalControlUntil = now + EXTERNAL_COOLDOWN_MS;
    }

    // the way home can take longer than a tracking move
    if (moving && this.homing) this.watchMove(HOME_WATCHDOG_MS);

    if (was === moving) return;
    this.deps.logger.trace(`[autotracker] camera ${moving ? 'moving' : 'stopped'} (reported)`);
    if (moving) {
      // frame-diff is unusable while the camera moves
      this.deps.onSuppressionActivated();
    } else {
      // external stops get the same settle window as our own
      this.lastStopIssuedAt = now;
      this.clearMoveWatchdog();
      this.arriveHome();
    }
  }

  private reset(): void {
    // a pulse is cut off by a second command, without it the camera would pan on
    if (this.stopTimer && this.sensorInfo) this.sendVelocity(this.sensorInfo, { panSpeed: 0, tiltSpeed: 0, zoomSpeed: 0 });
    this.state = 'idle';
    this.activeTrackId = undefined;
    this.targetCentered = false;
    this.lostSinceTs = 0;
    this.missingSince = 0;
    this.aim = undefined;
    this.companions.clear();
    this.lastCommandAt = 0;
    this.lastStopIssuedAt = 0;
    this.ownMoveUntil = 0;
    this.externalControlUntil = 0;
    this.lastStrategy = undefined;
    this.lastMove = undefined;
    this.pinnedPan = undefined;
    this.pinnedTilt = undefined;
    this.steps = [];
    this.refusedSteps = 0;
    this.blockedStep = undefined;
    this.resetAimStreak();
    this.clearStopTimer();
    clearTimeout(this.homeTimer);
  }

  private teardown(): void {
    if (this.watcherUnsubscribe) {
      try {
        this.watcherUnsubscribe();
      } catch {
        // ignore
      }
      this.watcherUnsubscribe = undefined;
    }
    this.reset();
    this.clearMoveWatchdog();
    this.leaveHome();
    this.sensorInfo = undefined;
    this.isPtzMoving = false;
    this.currentPose = { pan: 0, tilt: 0, zoom: 0 };
    this.referencePose = undefined;
  }

  private sendVelocity(ptz: PtzSensorInfo, v: { panSpeed: number; tiltSpeed: number; zoomSpeed: number }): void {
    const isStop = v.panSpeed === 0 && v.tiltSpeed === 0 && v.zoomSpeed === 0;
    const wasMoving = this.isPtzMoving;
    this.isPtzMoving = !isStop;
    this.ownMoveUntil = Date.now() + MOVE_WATCHDOG_MS;
    if (!isStop && !wasMoving) {
      this.deps.onSuppressionActivated();
    }
    if (isStop) {
      this.lastStopIssuedAt = Date.now();
    } else {
      this.leaveHome();
    }
    this.write(ptz, PTZProperty.Velocity, v);
  }

  private sendHome(ptz: PtzSensorInfo): void {
    this.markOwnMoveStart();
    this.homing = true;
    this.write(ptz, PTZProperty.Home, true, () => {
      this.homing = false;
      this.waitForHome(HOME_RETRY_MS);
    });
  }

  private write(ptz: PtzSensorInfo, property: string, value: unknown, onRefused?: () => void, onDone?: () => void): void {
    this.getPtzRpc(ptz)
      .updateValue(property, value)
      .then(
        () => {
          this.writeRefused = false;
          onDone?.();
        },
        (error: unknown) => {
          onRefused?.();
          // the tracker writes several times a second, one line until a write goes through again
          if (this.writeRefused) return;
          this.writeRefused = true;
          this.deps.logger.warn(`[autotracker] the camera refused ${property}:`, error);
        },
      );
  }

  private getPtzRpc(ptz: PtzSensorInfo): Promisify<SensorLike> {
    const ns = NamespaceManager.sensorProviderNamespaces(ptz.pluginId, ptz.sensorId).sensorRpc;
    return this.deps.proxy.createProxy<SensorLike>(ns, { timeout: WRITE_CALL_TIMEOUT_MS });
  }
}
