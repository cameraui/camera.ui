import { ACCESS_AREAS } from '@camera.ui/sdk/internal';
import { createHash } from 'node:crypto';

import { ACCESS_AREA_NAMES, rightsOf } from './catalog.js';

import type { AccessRight, CameraRight, ServerRight } from '@camera.ui/sdk';
import type { AccessRights } from '@camera.ui/sdk/internal';

export type AccessScope = 'all' | { rooms: string[]; cameras: string[] };

export type GrantedRights = Partial<Record<AccessRight, 'all' | string[]>>;

export interface AccessView {
  id: string;
  full: boolean;
  rights: GrantedRights;
  rooms: Partial<Record<AccessRight, string[]>>;
}

export interface ScopedRights {
  rights: AccessRights;
  scope: AccessScope;
}

interface Reach {
  all: boolean;
  rooms: Set<string>;
  cameras: Set<string>;
}

type Reaches = Map<AccessRight, Reach>;

const EVERYWHERE: Reach = { all: true, rooms: new Set(), cameras: new Set() };
const NOWHERE: Reach = { all: false, rooms: new Set(), cameras: new Set() };

export class Access {
  public static readonly FULL = new Access(undefined, undefined);
  public static readonly NONE = new Access(new Map(), new Map());

  public readonly id: string;

  private shown?: Reach;

  private constructor(
    private readonly granted: Reaches | undefined,
    private readonly effective: Reaches | undefined,
    public readonly account?: Access,
  ) {
    this.id = effective ? fingerprint(effective) : 'full';
  }

  public static of(parts: readonly ScopedRights[], camerasIn: (roomId: string) => Iterable<string>): Access {
    const granted: Reaches = new Map();

    for (const { rights, scope } of parts) {
      const reach = reachOf(scope, camerasIn);

      for (const area of ACCESS_AREA_NAMES) {
        const level = rights[area];
        const meta = ACCESS_AREAS[area];
        if (!level || (meta.allCameras && !reach.all)) continue;

        const areaReach = meta.scope === 'server' ? EVERYWHERE : reach;
        if (!isEmpty(areaReach)) {
          for (const right of rightsOf(area, level)) granted.set(right, union(granted.get(right), areaReach));
        }
      }
    }

    return Access.from(granted);
  }

  private static from(granted: Reaches, account?: Access): Access {
    const effective: Reaches = new Map();

    for (const area of ACCESS_AREA_NAMES) {
      const { requires, scope } = ACCESS_AREAS[area];
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
      for (const right of rightsOf(area, ACCESS_AREAS[area].levels.at(-1)!)) {
        const reach = granted.get(right);
        const usable = reach && requires ? intersection(reach, effective.get(requires)) : reach;
        if (usable && !isEmpty(usable) && (usable.all || scope === 'camera')) effective.set(right, usable);
      }
    }

    return new Access(granted, effective, account);
  }

  public get full(): boolean {
    return !this.effective;
  }

  public can(right: ServerRight): boolean;
  public can(right: AccessRight, cameraId: string): boolean;
  public can(right: AccessRight, cameraId?: string): boolean {
    if (!this.effective) return true;
    const reach = this.effective.get(right);
    return !!reach && (reach.all || (cameraId !== undefined && reach.cameras.has(cameraId)));
  }

  public canInRoom(right: CameraRight, roomId: string): boolean {
    if (!this.effective) return true;
    const reach = this.effective.get(right);
    return !!reach && (reach.all || reach.rooms.has(roomId));
  }

  public gainsByMoving(cameraId: string, roomId: string): boolean {
    const gains = [...(this.granted?.values() ?? [])].some((reach) => !reach.all && reach.rooms.has(roomId) && !reach.cameras.has(cameraId));
    return gains || !!this.account?.gainsByMoving(cameraId, roomId);
  }

  public canSomewhere(right: AccessRight): boolean {
    return !this.effective || this.effective.has(right);
  }

  public cameras(right: CameraRight): 'all' | ReadonlySet<string> {
    if (!this.effective) return 'all';
    const reach = this.effective.get(right);
    if (!reach) return new Set();
    return reach.all ? 'all' : reach.cameras;
  }

  public rights(): GrantedRights {
    return Object.fromEntries([...(this.effective ?? [])].map(([right, reach]) => [right, reach.all ? 'all' : [...reach.cameras]]));
  }

  public view(): AccessView {
    const rooms = [...(this.effective ?? [])].filter(([, reach]) => reach.rooms.size > 0).map(([right, reach]) => [right, [...reach.rooms]]);
    return { id: this.id, full: this.full, rights: this.rights(), rooms: Object.fromEntries(rooms) };
  }

  public get seesEverything(): boolean {
    return this.visible.all;
  }

  public sees(cameraId: string): boolean {
    return this.visible.all || this.visible.cameras.has(cameraId);
  }

  public hasRoom(roomId: string): boolean {
    return this.visible.all || this.visible.rooms.has(roomId);
  }

  public covers(other: Access, isGone: (cameraId: string) => boolean = () => false): boolean {
    if (!this.effective) return true;
    if (!other.granted) return false;
    return [...other.granted].every(([right, reach]) => {
      const own = this.effective!.get(right);
      const cameras = new Set([...reach.cameras].filter((id) => !isGone(id) || own?.cameras.has(id)));
      const left = { ...reach, cameras };
      return isEmpty(left) || contains(own, left);
    });
  }

  public limitedTo(limit: Access): Access {
    if (!limit.granted) return this;
    if (!this.granted) return new Access(limit.granted, limit.effective, this);

    const granted: Reaches = new Map();
    for (const [right, reach] of this.granted) {
      const both = intersection(reach, limit.granted.get(right));
      if (both && !isEmpty(both)) granted.set(right, both);
    }

    return Access.from(granted, this);
  }

  private get visible(): Reach {
    if (!this.effective) return EVERYWHERE;
    this.shown ??= [...this.effective].filter(([right]) => isCameraRight(right)).reduce((shown, [, reach]) => union(shown, reach), NOWHERE);
    return this.shown;
  }
}

export function isCameraRight(right: AccessRight): right is CameraRight {
  return ACCESS_AREAS[right.slice(0, right.indexOf(':')) as keyof AccessRights].scope === 'camera';
}

function reachOf(scope: AccessScope, camerasIn: (roomId: string) => Iterable<string>): Reach {
  if (scope === 'all') return EVERYWHERE;
  return { all: false, rooms: new Set(scope.rooms), cameras: new Set([...scope.cameras, ...scope.rooms.flatMap((roomId) => [...camerasIn(roomId)])]) };
}

function isEmpty(reach: Reach): boolean {
  return !reach.all && reach.rooms.size === 0 && reach.cameras.size === 0;
}

function union(a: Reach | undefined, b: Reach): Reach {
  if (!a || b.all) return b;
  if (a.all) return a;
  return { all: false, rooms: new Set([...a.rooms, ...b.rooms]), cameras: new Set([...a.cameras, ...b.cameras]) };
}

function intersection(a: Reach, b: Reach | undefined): Reach | undefined {
  if (!b) return undefined;
  if (b.all) return a;
  if (a.all) return b;
  return { all: false, rooms: shared(a.rooms, b.rooms), cameras: shared(a.cameras, b.cameras) };
}

function shared(a: Set<string>, b: Set<string>): Set<string> {
  return new Set([...a].filter((id) => b.has(id)));
}

function contains(own: Reach | undefined, other: Reach): boolean {
  if (!own) return false;
  if (own.all) return true;
  return !other.all && [...other.rooms].every((id) => own.rooms.has(id)) && [...other.cameras].every((id) => own.cameras.has(id));
}

function fingerprint(reaches: Reaches): string {
  const entries = [...reaches].map(([right, reach]) => (reach.all ? [right] : [right, [...reach.rooms].sort(), [...reach.cameras].sort()]));
  entries.sort(([a], [b]) => (a < b ? -1 : 1));
  return createHash('sha256').update(JSON.stringify(entries)).digest('base64url').slice(0, 22);
}
