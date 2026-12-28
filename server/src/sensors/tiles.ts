import { translate } from '@camera.ui/locales';
import common from '@camera.ui/locales/common';
import sensorControls from '@camera.ui/locales/sensor_controls';
import sensorStates from '@camera.ui/locales/sensor_states';
import { CoverKind, CoverProperty, LockState, SensorDomain, sensorMeta, SensorType, ThermostatAction, toUnitSystem, ValveKind, ValveProperty } from '@camera.ui/sdk';

import { MAX_NOTIFICATION_TILES } from '../api/schemas/cameras.schema.js';
import { instanceUnitSystem } from '../i18n/index.js';
import { sensorPropertySpec } from './types.js';

import type { Params, TextKey } from '@camera.ui/locales';
import type { Texts as CommonTexts } from '@camera.ui/locales/common';
import type { Texts as ControlTexts } from '@camera.ui/locales/sensor_controls';
import type { Texts as StateTexts } from '@camera.ui/locales/sensor_states';
import type { SensorSemantics } from '@camera.ui/sdk';
import type { TransformedSensor } from '../api/services/sensors.service.js';

export type TileTone = 'alarm' | 'warn' | 'ok' | 'info' | 'light' | 'night';

export type TileValue = string | number | boolean;

export interface TilePress {
  property: string;
  value: TileValue;
  hold?: string;
}

export interface TileLevel {
  property: string;
  value: number;
  min: number;
  max: number;
  step: number;
}

export interface SensorTile {
  id: string;
  type: SensorType;
  domain: SensorDomain;
  kind?: string;
  name: string;
  text: string;
  tone?: TileTone;
  active: boolean;
  online: boolean;
  moving: boolean;
  fill: number;
  press?: TilePress;
  level?: TileLevel;
}

export interface TileCommand {
  property: string;
  value: TileValue;
}

type TileSensor = Pick<
  TransformedSensor,
  'id' | 'type' | 'displayName' | 'connected' | 'sourceState' | 'properties' | 'capabilities' | 'propertySpecs' | 'semantics' | 'assignedCameraIds' | 'roomId'
>;

type Look = Pick<SensorTile, 'text' | 'tone' | 'active' | 'press' | 'level'> & Partial<Pick<SensorTile, 'moving' | 'fill'>>;

type Describe = (sensor: SensorReader) => Look;

export interface TileCamera {
  id: string;
  roomId?: string;
  tiles?: string[] | null;
}

const AUTOMATIC_CONTROLS: readonly SensorType[] = [
  SensorType.Light,
  SensorType.Siren,
  SensorType.Lock,
  SensorType.Garage,
  SensorType.Cover,
  SensorType.SecuritySystem,
  SensorType.Switch,
  SensorType.Outlet,
  SensorType.Valve,
  SensorType.Fan,
  SensorType.AirPurifier,
  SensorType.Humidifier,
];
const AUTOMATIC_STATES: readonly SensorType[] = [SensorType.Contact];
const WITHOUT_TILE: ReadonlySet<SensorType> = new Set([SensorType.Chime, SensorType.Doorbell]);

const CALM_BINARY = new Set<SensorType>([SensorType.Presence, SensorType.Occupancy, SensorType.Leak, SensorType.Cold]);
const LOUD_BINARY = new Set<SensorType>([SensorType.Smoke, SensorType.Gas, SensorType.CarbonMonoxide, SensorType.Heat, SensorType.Tamper, SensorType.GlassBreak]);
const BINARY_STATES: Partial<Record<SensorType, readonly [idle: string, active: string]>> = {
  [SensorType.Contact]: ['closed', 'open'],
  [SensorType.Occupancy]: ['empty', 'occupied'],
  [SensorType.Presence]: ['away', 'home'],
  [SensorType.Power]: ['off', 'on'],
};

const PASSING_STATES = ['opening', 'closing', 'stopped'];
const ALARM_TEXTS: Record<string, string> = {
  armed_home: 'stay_arm',
  armed_away: 'away_arm',
  armed_night: 'night_arm',
  triggered: 'alarm_triggered',
  disarmed: 'disarmed',
};
const ALARM_TONES: Record<string, TileTone> = { armed_home: 'ok', armed_away: 'info', armed_night: 'night', triggered: 'alarm' };
const VALVE_TONES: Record<string, TileTone> = { [ValveKind.Water]: 'info', [ValveKind.Irrigation]: 'ok', [ValveKind.Gas]: 'light' };

const LOOKS: Partial<Record<SensorDomain, Describe>> = {
  [SensorDomain.Light]: (sensor) => levelSwitch(sensor, 'light', sensor.semantics.brightness?.property),
  [SensorDomain.Fan]: (sensor) => levelSwitch(sensor, 'info', sensor.semantics.fan?.speed),
  [SensorDomain.AirPurifier]: (sensor) => levelSwitch(sensor, 'info', sensor.semantics.fan?.speed),
  [SensorDomain.Switch]: (sensor) => levelSwitch(sensor, 'ok', undefined),
  [SensorDomain.Siren]: siren,
  [SensorDomain.Lock]: lock,
  [SensorDomain.Cover]: cover,
  [SensorDomain.Valve]: valve,
  [SensorDomain.Alarm]: alarm,
  [SensorDomain.Humidifier]: humidifier,
  [SensorDomain.MediaPlayer]: mediaPlayer,
  [SensorDomain.Scene]: scene,
  [SensorDomain.Binary]: binary,
  [SensorDomain.Measurement]: measurement,
  [SensorDomain.Climate]: climate,
  [SensorDomain.WaterHeater]: climate,
  [SensorDomain.Vacuum]: (sensor) => robot(sensor, 'cleaning', 'info'),
  [SensorDomain.LawnMower]: (sensor) => robot(sensor, 'mowing', 'ok'),
};

class SensorReader {
  constructor(
    public readonly sensor: TileSensor,
    public readonly semantics: SensorSemantics,
    public readonly language: string,
  ) {}

  public get type(): SensorType {
    return this.sensor.type;
  }

  public get state(): unknown {
    return this.read(this.semantics.stateProperty);
  }

  public get wanted(): unknown {
    return this.read(this.semantics.commandProperty) ?? this.state;
  }

  public read(property: string | undefined): unknown {
    return property === undefined ? undefined : (this.sensor.properties[property] ?? undefined);
  }

  public number(property: string | undefined): number | undefined {
    const value = this.read(property);
    return typeof value === 'number' ? value : undefined;
  }

  public level(property: string, value: number): TileLevel {
    const spec = sensorPropertySpec(this.sensor, property);
    const min = spec?.min ?? 0;
    const max = spec?.max ?? 100;
    return { property, value: Math.min(Math.max(value, min), max), min, max, step: spec?.step ?? 1 };
  }

  public stateIs(name: string): boolean {
    return this.state !== undefined && this.state === this.semantics.states?.[name];
  }

  public command(value: unknown, hold?: string): TilePress | undefined {
    return value === undefined ? undefined : { property: this.semantics.commandProperty, value: value as TileValue, ...(hold && { hold }) };
  }

  public text(state: string, params?: Params): string {
    return translate(sensorStates, this.language, `${this.type}.${state}` as TextKey<StateTexts>, params);
  }

  public hint(key: TextKey<ControlTexts>): string {
    return translate(sensorControls, this.language, key);
  }

  public percent(value: number): string {
    return new Intl.NumberFormat(this.language, { style: 'percent', maximumFractionDigits: 0 }).format(value / 100);
  }

  public reading(property: string): string | undefined {
    const value = this.number(property);
    if (value === undefined) return undefined;
    const spec = sensorPropertySpec(this.sensor, property);
    if (spec?.unit === '%') return this.percent(value);
    const shown = spec?.unit ? toUnitSystem(value, spec.unit, instanceUnitSystem()) : { value, unit: '' };
    const text = new Intl.NumberFormat(this.language, { maximumFractionDigits: 1 }).format(shown.value);
    return shown.unit ? `${text} ${shown.unit}` : text;
  }
}

export function hasTile(type: SensorType): boolean {
  const domain = sensorMeta(type)?.semantics?.domain;
  return domain !== undefined && domain in LOOKS && !WITHOUT_TILE.has(type);
}

export function pickTiles<T extends TileSensor>(sensors: readonly T[], cameras: readonly TileCamera[]): T[] {
  const byId = new Map(sensors.filter((sensor) => hasTile(sensor.type)).map((sensor) => [sensor.id, sensor]));
  const chosen = cameras.flatMap((camera) => (camera.tiles ?? []).flatMap((id) => byId.get(id) ?? []));

  const automatic = cameras.filter((camera) => !camera.tiles);
  const cameraIds = new Set(automatic.map((camera) => camera.id));
  const roomIds = new Set(automatic.map((camera) => camera.roomId));
  const reachable = [...byId.values()].filter(isOnline);
  const own = reachable.filter((sensor) => sensor.assignedCameraIds.some((id) => cameraIds.has(id)));
  const near = reachable.filter((sensor) => sensor.roomId !== undefined && roomIds.has(sensor.roomId));

  const ranked = [
    ...chosen,
    ...ofTypes(own, AUTOMATIC_CONTROLS),
    ...ofTypes(near, AUTOMATIC_CONTROLS),
    ...ofTypes(own, AUTOMATIC_STATES),
    ...ofTypes(near, AUTOMATIC_STATES),
  ];
  return [...new Set(ranked)].slice(0, MAX_NOTIFICATION_TILES);
}

export function sensorTile(sensor: TileSensor, language: string, controllable: boolean): SensorTile | undefined {
  const { semantics } = sensor;
  const describe = semantics && LOOKS[semantics.domain];
  if (!describe || !hasTile(sensor.type)) return undefined;

  const reader = new SensorReader(sensor, semantics, language);
  const kind = reader.read('kind');
  const base = { id: sensor.id, type: sensor.type, domain: semantics.domain, name: sensor.displayName, ...(typeof kind === 'string' && { kind }) };
  if (!isOnline(sensor)) {
    const text = translate(common, language, 'state.offline' satisfies TextKey<CommonTexts>);
    return { ...base, text, active: false, online: false, moving: false, fill: 0 };
  }

  const { press, level, tone, ...look } = describe(reader);
  return {
    ...base,
    moving: false,
    fill: look.active ? 1 : 0,
    ...look,
    ...(tone && look.active && { tone }),
    online: true,
    ...(controllable && press && { press }),
    ...(controllable && level && { level }),
  };
}

export function tileCommands(sensor: TileSensor, { property, value }: TileCommand): TileCommand[] | undefined {
  const { semantics } = sensor;
  if (!semantics || !hasTile(sensor.type)) return undefined;

  const power = semantics.brightness?.property === property || semantics.fan?.speed === property;
  const known = [
    semantics.commandProperty,
    semantics.stop?.property,
    semantics.position?.target,
    semantics.humidifier?.target,
    semantics.mediaPlayer?.volume,
    semantics.mediaPlayer?.power,
  ];
  if (!power) return known.includes(property) ? [{ property, value }] : undefined;
  if (typeof value !== 'number') return undefined;

  // plugins differ in whether a level turns the device on, so say it
  const on = value > (sensorPropertySpec(sensor, property)?.min ?? 0);
  const follows = on !== (sensor.properties[semantics.commandProperty] === true);
  return [{ property, value }, ...(follows ? [{ property: semantics.commandProperty, value: on }] : [])];
}

function ofTypes<T extends TileSensor>(sensors: readonly T[], types: readonly SensorType[]): T[] {
  return sensors
    .filter((sensor) => types.includes(sensor.type))
    .sort((a, b) => types.indexOf(a.type) - types.indexOf(b.type) || a.displayName.localeCompare(b.displayName));
}

function isOnline(sensor: TileSensor): boolean {
  return sensor.connected && sensor.sourceState !== 'unavailable' && sensor.sourceState !== 'removed';
}

function ratioOf({ value, min, max }: TileLevel): number {
  return max > min ? (value - min) / (max - min) : 0;
}

function levelSwitch(sensor: SensorReader, tone: TileTone, property: string | undefined): Look {
  const active = sensor.state === true;
  const text = sensor.text(active ? 'on' : 'off');
  const toggle = sensor.command(!active);
  if (!property) return { text, tone, active, press: toggle };

  const current = sensor.level(property, sensor.number(property) ?? 100);
  const level = active ? current : { ...current, value: current.min };
  // turned on at its lowest level it would stay dark
  const press = !active && current.value <= current.min ? { property, value: current.max } : toggle;
  const fill = ratioOf(level);
  return { text: active ? sensor.percent(fill * 100) : text, tone, active, fill, press, level };
}

function siren(sensor: SensorReader): Look {
  const active = sensor.state === true;
  return { text: sensor.text(active ? 'on' : 'off'), tone: 'alarm', active, press: sensor.command(!active, active ? undefined : sensor.hint('siren.hold_to_sound')) };
}

function lock(sensor: SensorReader): Look {
  const { locked, unlocked } = sensor.semantics.states ?? {};
  const active = sensor.wanted === locked;
  const jammed = sensor.stateIs('jammed');
  const moving = !jammed && sensor.state !== undefined && sensor.wanted !== sensor.state;
  // a jammed lock tries again
  const next = (jammed ? active : !active) ? locked : unlocked;
  const state = sensor.state === LockState.Unknown ? 'unknown' : active ? 'secured' : 'unsecured';
  return {
    text: sensor.text(jammed ? 'jammed' : moving ? (active ? 'locking' : 'unlocking') : state),
    tone: jammed ? 'alarm' : 'ok',
    active: active || jammed,
    moving,
    press: sensor.command(next, next === unlocked ? sensor.hint('lock.hold_to_unlock') : undefined),
  };
}

function cover(sensor: SensorReader): Look {
  const guarded = sensor.type === SensorType.Garage || sensor.read(CoverProperty.Kind) === CoverKind.Door;
  const wantsOpen = sensor.wanted === sensor.semantics.states?.open;
  return passage(sensor, {
    tone: 'warn',
    reportsOpen: wantsOpen || sensor.stateIs('stopped'),
    hold: guarded ? sensor.hint('cover.hold_to_open') : undefined,
  });
}

function valve(sensor: SensorReader): Look {
  const kind = sensor.read(ValveProperty.Kind);
  return passage(sensor, {
    tone: (typeof kind === 'string' && VALVE_TONES[kind]) || 'info',
    // a valve that closed after its time still has open as its target
    reportsOpen: sensor.stateIs('open') || sensor.stateIs('opening'),
    hold: kind === ValveKind.Gas ? sensor.hint('valve.hold_to_open') : undefined,
  });
}

function passage(sensor: SensorReader, { tone, reportsOpen, hold }: { tone: TileTone; reportsOpen: boolean; hold: string | undefined }): Look {
  const { states, position, stop } = sensor.semantics;
  const at = position && (sensor.number(position.current) ?? sensor.number(position.target) ?? (reportsOpen ? 100 : 0));
  const open = at === undefined ? reportsOpen : at > 0;
  const moving = sensor.stateIs('opening') || sensor.stateIs('closing');
  const obstructed = sensor.read(CoverProperty.ObstructionDetected) === true;

  const state = PASSING_STATES.find((name) => sensor.stateIs(name)) ?? (open ? 'open' : 'closed');
  const text = sensor.text(obstructed ? 'obstructed' : state);
  const partly = at !== undefined && state === 'open' && at < 100 && !obstructed;
  return {
    text: partly ? `${text} · ${sensor.percent(at)}` : text,
    tone: obstructed ? 'alarm' : tone,
    active: open || obstructed,
    moving,
    fill: at === undefined ? Number(open) : at / 100,
    press: moving && stop ? { property: stop.property, value: true } : open ? sensor.command(states?.closed) : sensor.command(states?.open, hold),
    // a drag would get around the hold
    ...(position && !hold && { level: sensor.level(position.target, at ?? 0) }),
  };
}

function alarm(sensor: SensorReader): Look {
  const states = sensor.semantics.states ?? {};
  const triggered = sensor.stateIs('triggered');
  const shown = triggered ? sensor.state : sensor.wanted;
  const active = shown !== undefined && shown !== states.disarmed;
  const moving = !triggered && sensor.state !== undefined && sensor.wanted !== sensor.state;
  const name = Object.keys(states).find((state) => states[state] === shown) ?? 'disarmed';
  return {
    text: sensor.text(moving ? (active ? 'arming' : 'disarming') : ALARM_TEXTS[name]),
    tone: ALARM_TONES[name],
    active,
    moving,
    // arming needs a choice of mode, that stays in the app
    press: active ? sensor.command(states.disarmed, sensor.hint('securitySystem.hold_to_disarm')) : undefined,
  };
}

function humidifier(sensor: SensorReader): Look {
  const active = sensor.state === true;
  const target = sensor.semantics.humidifier!.target;
  const level = active ? sensor.level(target, sensor.number(target) ?? 50) : undefined;
  return {
    text: level ? sensor.text('keeping', { value: sensor.percent(level.value) }) : sensor.text('off'),
    tone: 'info',
    active,
    fill: level ? ratioOf(level) : 0,
    press: sensor.command(!active),
    level,
  };
}

function mediaPlayer(sensor: SensorReader): Look {
  const { mediaPlayer: names, commands, commandProperty } = sensor.semantics;
  const state = typeof sensor.state === 'string' && sensor.state ? sensor.state : 'off';
  const active = state !== 'off';
  const playing = state === 'playing' || state === 'buffering';
  const title = playing ? sensor.read(names?.title) : undefined;
  const volume = active && names?.volume ? sensor.level(names.volume, sensor.number(names.volume) ?? 0) : undefined;
  const command = playing ? (commands?.pause ?? commands?.stop) : commands?.play;
  return {
    text: typeof title === 'string' && title ? title : sensor.text(state),
    tone: 'info',
    active,
    fill: volume ? ratioOf(volume) : Number(active),
    press: names?.power ? { property: names.power, value: sensor.read(names.power) !== true } : command ? { property: commandProperty, value: command } : undefined,
    level: volume,
  };
}

function scene(sensor: SensorReader): Look {
  const active = sensor.state === true;
  return { text: sensor.text(active ? 'running' : 'ready'), tone: 'info', active, press: sensor.command(true) };
}

function binary(sensor: SensorReader): Look {
  const active = sensor.state === true;
  const zone = sensor.type === SensorType.Presence && !active ? sensor.read('zone') : undefined;
  const states = BINARY_STATES[sensor.type] ?? ['clear', 'detected'];
  const tone = sensor.type === SensorType.Power ? 'ok' : LOUD_BINARY.has(sensor.type) ? 'alarm' : CALM_BINARY.has(sensor.type) ? 'info' : 'warn';
  return { text: typeof zone === 'string' && zone ? zone : sensor.text(states[Number(active)]), tone, active, fill: Number(active && tone === 'alarm') };
}

function measurement(sensor: SensorReader): Look {
  const low = sensor.type === SensorType.Battery && sensor.read('low') === true;
  const { state } = sensor;
  const text = typeof state === 'string' && state ? sensor.text(state) : (sensor.reading(sensor.semantics.stateProperty) ?? '–');
  return { text, tone: 'alarm', active: low, fill: 0 };
}

function climate(sensor: SensorReader): Look {
  const names = sensor.semantics.climate;
  const mode = sensor.read(names?.mode ?? sensor.semantics.stateProperty);
  const active = typeof mode === 'string' && mode !== 'off';
  const temperature = names && sensor.reading(names.current);
  const doing = typeof mode === 'string' && mode ? sensor.text(mode) : undefined;
  return {
    text: [temperature, doing].filter(Boolean).join(' · ') || '–',
    tone: sensor.read(names?.action) === ThermostatAction.Cooling ? 'info' : 'warn',
    active,
    fill: 0,
  };
}

function robot(sensor: SensorReader, working: string, tone: TileTone): Look {
  const state = typeof sensor.state === 'string' ? sensor.state : undefined;
  const failed = state === 'error';
  return { text: state ? sensor.text(state) : '–', tone: failed ? 'alarm' : tone, active: failed || state === working, fill: 0 };
}
