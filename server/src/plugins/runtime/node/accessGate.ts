import { PromiseTimeout } from '@camera.ui/common/utils';
import { caller, ERROR_CODES, RPCException } from '@camera.ui/rpc';
import { CAMERA_RIGHTS, SERVER_RIGHTS } from '@camera.ui/sdk';
import { INTERFACE_METHODS } from '@camera.ui/sdk/internal';

import type { Logger } from '@camera.ui/common';
import type { RPCCaller } from '@camera.ui/rpc';
import type { AccessRight, CallerAccess, CameraRight, MethodAccess, ServerRight } from '@camera.ui/sdk';
import type { GrantedRights } from '../../../access/access.js';

type AccessLookup = (userId: string, access: string) => Promise<GrantedRights | undefined>;

const LOOKUP_TIMEOUT_MS = 5000;
const MAX_ENTRIES = 200;

const FULL_ACCESS: CallerAccess = { can: () => true, cameras: () => 'all' };

export class AccessGate {
  public readonly methods = new Map<string, MethodAccess>();

  private readonly loaded = new Map<string, CallerAccess>();
  private readonly loading = new Map<string, Promise<CallerAccess>>();

  constructor(
    private readonly lookup: AccessLookup,
    private readonly logger: Logger,
  ) {}

  public declare(methodAccess: Record<string, MethodAccess> = {}): void {
    for (const [method, right] of Object.entries(INTERFACE_METHODS)) {
      this.methods.set(method, { right, filters: true });
    }
    for (const [method, need] of Object.entries(methodAccess)) {
      const problem = problemOf(need);
      if (problem) {
        this.logger.error(`Method "${method}" stays with administrators: ${problem}`);
        this.methods.delete(method);
      } else {
        this.methods.set(method, need);
      }
    }
  }

  public async authorize(method: string, args: unknown[], current: RPCCaller): Promise<void> {
    if (isUnrestricted(current)) return;

    const need = this.methods.get(method);
    // the server checked its own call, the method only needs to know the user
    if (need || !current.viewer) {
      try {
        const access = await this.load(current);
        if (!current.viewer || allows(need!, access, args)) return;
      } catch (error: any) {
        this.logger.warn(`Could not read what a user may do, "${method}" refused: ${error.message}`);
      }
    }
    throw new RPCException(ERROR_CODES.FORBIDDEN, `Permission denied for "${method}"`);
  }

  public callerAccess(): CallerAccess {
    const current = caller();
    if (!current || isUnrestricted(current)) return FULL_ACCESS;
    return this.loaded.get(current.access ?? '') ?? grantedAccess({});
  }

  private async load({ userId, access }: RPCCaller): Promise<CallerAccess> {
    if (!userId || !access) throw new Error('the call names no access');

    const known = this.loaded.get(access) ?? this.loading.get(access);
    if (known) return known;

    const loading = this.fetch(userId, access).finally(() => this.loading.delete(access));
    this.loading.set(access, loading);
    return loading;
  }

  private async fetch(userId: string, access: string): Promise<CallerAccess> {
    const rights = await PromiseTimeout(this.lookup(userId, access), LOOKUP_TIMEOUT_MS, undefined, 'the server did not answer');
    if (!rights) throw new Error('the server does not know the access');

    const granted = grantedAccess(rights);
    this.loaded.set(access, granted);
    if (this.loaded.size > MAX_ENTRIES) {
      this.loaded.delete(this.loaded.keys().next().value!);
    }
    return granted;
  }
}

function grantedAccess(rights: GrantedRights): CallerAccess {
  const reaches = new Map(Object.entries(rights).map(([right, reach]) => [right, reach === 'all' ? reach : new Set(reach)]));

  return {
    can(right: AccessRight, cameraId?: string): boolean {
      const reach = reaches.get(right);
      return reach === 'all' || (cameraId !== undefined && !!reach?.has(cameraId));
    },
    cameras: (right) => reaches.get(right) ?? new Set(),
  };
}

function isUnrestricted({ viewer, userId, access }: RPCCaller): boolean {
  return !userId || (!viewer && !access);
}

function isServerRight(right: AccessRight): right is ServerRight {
  return SERVER_RIGHTS.includes(right as ServerRight);
}

function problemOf({ right, cameraArg, filters }: MethodAccess): string | undefined {
  if (isServerRight(right)) return undefined;
  if (!CAMERA_RIGHTS.includes(right)) return `unknown right "${right}"`;
  if (cameraArg === undefined) return filters ? undefined : `"${right}" needs cameraArg or filters`;
  return Number.isInteger(cameraArg) && cameraArg >= 0 ? undefined : 'cameraArg is not a position';
}

function allows({ right, cameraArg }: MethodAccess, access: CallerAccess, args: unknown[]): boolean {
  if (isServerRight(right)) return access.can(right);
  if (cameraArg === undefined) return isSomewhere(access, right);
  const cameraId = args[cameraArg];
  return typeof cameraId === 'string' && cameraId !== '' && access.can(right, cameraId);
}

function isSomewhere(access: CallerAccess, right: CameraRight): boolean {
  const cameras = access.cameras(right);
  return cameras === 'all' || cameras.size > 0;
}
