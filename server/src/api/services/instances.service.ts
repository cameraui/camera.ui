import { randomUUID } from 'node:crypto';
import { cpus, loadavg, platform } from 'node:os';
import { currentLoad, mem } from 'systeminformation';
import { fetch as undiciFetch } from 'undici';

import { reachesServerItself } from '../../access/sources.js';
import { inject } from '../../container.js';
import { ConfigService } from '../../services/config/index.js';
import { decryptPassword, encryptPassword } from '../utils/encryption.js';
import { PinMismatchError, pinnedAgent, readPrivateIssuer, servedFingerprint } from '../utils/pinned-tls.js';
import { RemoteService } from './remote.service.js';

import type { Agent } from 'undici';
import type { Access } from '../../access/access.js';
import type { Database } from '../database/index.js';
import type { DBInstance, DBInstanceCachedUser, DBInstancesConfig } from '../database/types.js';
import type { CreateInstanceInput, UpdateInstanceInput } from '../schemas/instances.schema.js';
import type { UserData } from '../types/index.js';

type RemoteTarget = Pick<DBInstance, 'url' | 'certificateFingerprint'>;

type RemoteLoginOutcome = { userData: UserData } | { requires2fa: true; tempToken: string };

export class InstanceAddressError extends Error {}

function instanceUrl(entered: string): string {
  const { origin, pathname } = new URL(entered);
  return origin + pathname.replace(/\/+$/, '');
}

function pickCachedUser(userData: UserData): DBInstanceCachedUser {
  return {
    _id: userData._id,
    username: userData.username,
    role: userData.role,
    avatar: userData.avatar || undefined,
  };
}

interface RemoteTokens {
  access_token: string;
  refresh_token: string;
  access_token_expires_at: number;
  refresh_token_expires_at: number;
}

export type InstanceLoginResult = UserData | { requires2fa: true };

export interface InstanceMutationResult {
  instance: DBInstance;
  requires2fa: boolean;
}

export interface ServerStatus {
  name: string;
  version: string;
  cpuUsage: number;
  memUsed: number;
  memTotal: number;
  diskUsed: number;
  diskTotal: number;
  cameras: {
    total: number;
    online: number;
    recording: number;
  };
}

export class UntrustedCertificateError extends Error {}

export class CertificateConfirmationError extends Error {
  constructor(
    public readonly fingerprint: string,
    public readonly previous?: string,
  ) {
    super('Confirm the certificate of the server first');
  }
}

async function assertAddress(access: Access, url: string): Promise<void> {
  if (access.full) return;
  const host = new URL(url).hostname.replace(/^\[(.*)\]$/, '$1');
  if (await reachesServerItself(host)) throw new InstanceAddressError('Enter the address of another server');
}

function remoteUser(data: unknown): UserData {
  const user = data as UserData;
  if (typeof user?.access_token !== 'string' || typeof user.refresh_token !== 'string') throw new Error(NOT_CAMERA_UI);
  return user;
}

function remoteStatus(data: unknown): ServerStatus {
  const status = data as ServerStatus;
  if (typeof status?.version !== 'string' || typeof status.cameras?.total !== 'number') throw new Error(NOT_CAMERA_UI);
  return status;
}

let _localStatusCache: { data: ServerStatus; ts: number } | null = null;
const LOCAL_STATUS_TTL = 5_000;
const CONNECT_TIMEOUT_MS = 5_000;
const MAX_REDIRECTS = 3;
const NOT_CAMERA_UI = 'The answer does not come from a camera.ui server';
const UNTRUSTED_CERTIFICATE_ERRORS = new Set(['SELF_SIGNED_CERT_IN_CHAIN', 'DEPTH_ZERO_SELF_SIGNED_CERT']);
const pinnedAgents = new Map<string, Agent>();

export class InstancesService {
  private dbs: Database;
  private configService: ConfigService;

  constructor() {
    this.dbs = inject('dbs');
    this.configService = inject('configService');
  }

  public getHomeId(): string {
    return this.getConfig().homeId;
  }

  public getIdentity(): { homeId: string; name: string; certificateFingerprint: string } {
    return {
      homeId: this.getHomeId(),
      name: new RemoteService().serverName(),
      certificateFingerprint: servedFingerprint(this.configService.ssl.cert, this.configService.ROOT_CERT_FILE),
    };
  }

  public getAll(): { instances: DBInstance[]; homeId: string } {
    const instances = this.getInstances().map((inst) => this.maskInstance(inst));
    return { instances, homeId: this.getHomeId() };
  }

  public getById(id: string): DBInstance | undefined {
    const instance = this.getInstances().find((i) => i.id === id);
    if (!instance) return undefined;
    return this.maskInstance(instance);
  }

  public async create(input: CreateInstanceInput, username: string, access: Access): Promise<InstanceMutationResult> {
    const url = instanceUrl(input.url);
    await assertAddress(access, url);
    const instances = this.getInstances();

    const instance: DBInstance = {
      id: randomUUID(),
      name: input.name,
      url,
      favorite: true,
      addedAt: Date.now(),
      addedBy: username,
    };

    await this.pinCertificate(instance, input.certificateFingerprint);
    const { encrypted, iv } = encryptPassword(input.credentials.password, this.secret);
    instance.credentials = {
      username: input.credentials.username,
      encryptedPassword: encrypted,
      iv,
    };

    let requires2fa = false;
    try {
      const outcome = await this.loginRemote(instance, input.credentials.username, input.credentials.password);
      if ('requires2fa' in outcome) {
        requires2fa = true;
        instance.pending2fa = Date.now();
      } else {
        const userData = outcome.userData;
        instance.tokenCache = {
          accessToken: userData.access_token,
          refreshToken: userData.refresh_token,
          cachedAt: Date.now(),
          user: pickCachedUser(userData),
        };

        try {
          const res = await this.remoteFetch(instance, '/api/instances/identity', {
            headers: { Authorization: `Bearer ${userData.access_token}` },
            signal: AbortSignal.timeout(5_000),
          });
          if (res.ok) {
            const data = (await res.json()) as { homeId: string };
            if (data.homeId) {
              instance.remoteHomeId = data.homeId;
            }
          }
        } catch {
          // older remotes have no identity endpoint
        }
      }
    } catch {
      // still saved, tokens are fetched later
    }

    instances.push(instance);
    await this.saveInstances(instances);

    return { instance: this.maskInstance(instance), requires2fa };
  }

  public async update(id: string, input: UpdateInstanceInput, access: Access): Promise<InstanceMutationResult | undefined> {
    const instances = this.getInstances();
    const instance = instances.find((i) => i.id === id);
    if (!instance) return undefined;

    const url = input.url && instanceUrl(input.url);
    if (url && url !== instance.url) {
      await assertAddress(access, url);
      if (!access.full && instance.credentials && input.credentials === undefined) throw new InstanceAddressError('Enter the login again for a new address');
    }
    if (url !== undefined || input.credentials) await this.pinCertificate(instance, input.certificateFingerprint, url);
    if (input.name !== undefined) instance.name = input.name;

    let requires2fa = false;

    if (input.credentials === null) {
      delete instance.credentials;
      delete instance.tokenCache;
    } else if (input.credentials) {
      const { encrypted, iv } = encryptPassword(input.credentials.password, this.secret);
      instance.credentials = {
        username: input.credentials.username,
        encryptedPassword: encrypted,
        iv,
      };
      delete instance.tokenCache;

      try {
        const outcome = await this.loginRemote(instance, input.credentials.username, input.credentials.password);
        if ('requires2fa' in outcome) {
          requires2fa = true;
          instance.pending2fa = Date.now();
        } else {
          delete instance.pending2fa;
          instance.tokenCache = {
            accessToken: outcome.userData.access_token,
            refreshToken: outcome.userData.refresh_token,
            cachedAt: Date.now(),
            user: pickCachedUser(outcome.userData),
          };
        }
      } catch {
        // tokens are fetched later
      }
    }

    await this.saveInstances(instances);

    return { instance: this.maskInstance(instance), requires2fa };
  }

  public async toggleFavorite(id: string): Promise<boolean | undefined> {
    const instances = this.getInstances();
    const instance = instances.find((i) => i.id === id);
    if (!instance) return undefined;

    instance.favorite = !(instance.favorite ?? true);
    await this.saveInstances(instances);
    return instance.favorite;
  }

  public async remove(id: string): Promise<boolean> {
    const instances = this.getInstances();
    const index = instances.findIndex((i) => i.id === id);
    if (index === -1) return false;

    instances.splice(index, 1);
    await this.saveInstances(instances);
    return true;
  }

  public async removeMany(ids: string[]): Promise<{ succeeded: string[]; failed: { id: string; error: string }[] }> {
    const instances = this.getInstances();
    const succeeded: string[] = [];
    const failed: { id: string; error: string }[] = [];

    for (const id of ids) {
      const index = instances.findIndex((i) => i.id === id);
      if (index === -1) {
        failed.push({ id, error: 'Instance not found' });
        continue;
      }
      instances.splice(index, 1);
      succeeded.push(id);
    }

    if (succeeded.length > 0) await this.saveInstances(instances);
    return { succeeded, failed };
  }

  public getCredentials(id: string): { username: string; password: string } | null {
    const instance = this.getInstances().find((i) => i.id === id);
    if (!instance?.credentials) return null;

    const password = decryptPassword(instance.credentials.encryptedPassword, instance.credentials.iv, this.secret);
    return { username: instance.credentials.username, password };
  }

  public async loginToRemote(id: string, code?: string): Promise<InstanceLoginResult> {
    const instance = this.getInstances().find((i) => i.id === id);
    if (!instance) throw new Error('Instance not found');

    if (!code && instance.tokenCache?.refreshToken) {
      try {
        const tokens = await this.refreshToken(instance, instance.tokenCache.refreshToken);
        const user = instance.tokenCache.user;
        await this.cacheToken(id, tokens.access_token, tokens.refresh_token, user);
        return this.composeUserData(tokens, user, instance.credentials?.username);
      } catch {
        // fall through to the credentials login
      }
    }

    const credentials = this.getCredentials(id);
    if (!credentials) throw new Error('No credentials configured for this instance');

    const outcome = await this.loginRemote(instance, credentials.username, credentials.password);

    if ('requires2fa' in outcome) {
      if (!code) {
        return { requires2fa: true };
      }
      const userData = await this.verifyRemote2FA(instance, outcome.tempToken, code);
      await this.cacheToken(id, userData.access_token, userData.refresh_token, pickCachedUser(userData));
      return userData;
    }

    await this.cacheToken(id, outcome.userData.access_token, outcome.userData.refresh_token, pickCachedUser(outcome.userData));
    return outcome.userData;
  }

  public async getLocalStatus(): Promise<ServerStatus> {
    if (_localStatusCache && Date.now() - _localStatusCache.ts < LOCAL_STATUS_TTL) {
      return _localStatusCache.data;
    }

    const api = inject('api');
    const pluginManager = inject('pluginManager');

    let cpuUsage: number;
    if (platform() === 'freebsd') {
      cpuUsage = (loadavg()[0] * 100) / cpus().length;
    } else {
      cpuUsage = (await currentLoad()).currentLoad;
    }

    const memory = await mem();
    const memUsed = memory.total - memory.available;

    let diskUsed = 0;
    let diskTotal = 0;
    let recording = 0;

    const nvrPlugin = pluginManager.plugins.get('camera-ui-nvr') ?? pluginManager.plugins.get('@camera.ui/camera-ui-nvr');
    if (nvrPlugin?.worker) {
      try {
        const proxy = nvrPlugin.worker.pluginProxy as
          { getStorageStats?: () => Promise<{ diskTotalGB: number; diskUsedGB: number; cameras?: Record<string, { isRecording: boolean }> }> } | undefined;
        const storageStats = await proxy?.getStorageStats?.();
        if (storageStats) {
          diskTotal = Math.round(storageStats.diskTotalGB * 1000);
          diskUsed = Math.round(storageStats.diskUsedGB * 1000);
          const cameras = storageStats.cameras;
          if (cameras) {
            recording = Object.values(cameras).filter((c) => c.isRecording).length;
          }
        }
      } catch {
        // NVR not available
      }
    }

    const allCameras = api.getCameras();
    const onlineCameras = allCameras.filter((c) => c.connected).length;

    const status: ServerStatus = {
      name: 'Local',
      version: ConfigService.VERSION,
      cpuUsage: Math.round(cpuUsage * 100) / 100,
      memUsed: Math.round(memUsed / (1024 * 1024)),
      memTotal: Math.round(memory.total / (1024 * 1024)),
      diskUsed,
      diskTotal,
      cameras: {
        total: allCameras.length,
        online: onlineCameras,
        recording,
      },
    };

    _localStatusCache = { data: status, ts: Date.now() };
    return status;
  }

  public async getRemoteStatus(id: string): Promise<ServerStatus> {
    const instance = this.getInstances().find((i) => i.id === id);
    if (!instance) throw new Error('Instance not found');

    const token = await this.getValidToken(id);

    const res = await this.remoteFetch(instance, '/api/instances/status', {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      throw new Error(`Remote status failed (${res.status})`);
    }

    return remoteStatus(await res.json());
  }

  private get secret(): string {
    return this.configService.SECRETS.jwtAccessKey;
  }

  private getInstances(): DBInstance[] {
    return [...this.dbs.instancesDB.getRange()].map(({ value }) => value);
  }

  private getConfig(): DBInstancesConfig {
    return this.dbs.instancesConfigDB.get('instancesConfig')!;
  }

  private maskInstance(inst: DBInstance): DBInstance {
    return {
      ...inst,
      favorite: inst.favorite ?? true,
      credentials: inst.credentials ? { username: inst.credentials.username, encryptedPassword: '***', iv: '' } : undefined,
      tokenCache: undefined,
    };
  }

  private async saveInstances(instances: DBInstance[]): Promise<void> {
    const newIds = new Set(instances.map((i) => i.id));

    await this.dbs.instancesDB.transaction(() => {
      for (const key of this.dbs.instancesDB.getKeys()) {
        if (!newIds.has(key)) {
          this.dbs.instancesDB.remove(key);
        }
      }
      for (const instance of instances) {
        this.dbs.instancesDB.put(instance.id, instance);
      }
    });
  }

  private async cacheToken(id: string, accessToken: string, refreshToken: string, user?: DBInstanceCachedUser): Promise<void> {
    const instances = this.getInstances();
    const instance = instances.find((i) => i.id === id);
    if (!instance) return;

    // a cached session proves the 2FA challenge was completed
    delete instance.pending2fa;
    instance.tokenCache = { accessToken, refreshToken, cachedAt: Date.now(), user: user ?? instance.tokenCache?.user };
    await this.saveInstances(instances);
  }

  private async getValidToken(id: string): Promise<string> {
    const instance = this.getInstances().find((i) => i.id === id);
    if (!instance) throw new Error('Instance not found');

    const cached = instance.tokenCache;

    if (cached?.accessToken) {
      const ok = await this.testToken(instance, cached.accessToken);
      if (ok) return cached.accessToken;

      if (cached.refreshToken) {
        try {
          const tokens = await this.refreshToken(instance, cached.refreshToken);
          await this.cacheToken(id, tokens.access_token, tokens.refresh_token);
          return tokens.access_token;
        } catch {
          // fall through to the re-login
        }
      }
    }

    const credentials = this.getCredentials(id);
    if (!credentials) throw new Error('No credentials configured for this instance');

    const outcome = await this.loginRemote(instance, credentials.username, credentials.password);
    if ('requires2fa' in outcome) {
      throw new Error('Remote account requires a 2FA code — open the instance to log in');
    }

    await this.cacheToken(id, outcome.userData.access_token, outcome.userData.refresh_token, pickCachedUser(outcome.userData));
    return outcome.userData.access_token;
  }

  private async testToken(target: RemoteTarget, token: string): Promise<boolean> {
    try {
      const res = await this.remoteFetch(target, '/api/auth/check', {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5_000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  private async refreshToken(target: RemoteTarget, refreshToken: string): Promise<RemoteTokens> {
    const res = await this.remoteFetch(target, '/api/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
      signal: AbortSignal.timeout(5_000),
    });

    if (!res.ok) throw new Error(`Refresh failed (${res.status})`);
    return (await res.json()) as RemoteTokens;
  }

  private async loginRemote(target: RemoteTarget, username: string, password: string): Promise<RemoteLoginOutcome> {
    const res = await this.remoteFetch(target, '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        password,
        kind: 'native',
        persistent: true,
        device: {
          id: `cui:server:${this.getHomeId()}`,
          name: 'camera.ui server',
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const { message } = (await res.json().catch(() => ({}))) as { message?: unknown };
      throw new Error(`Remote login failed (${res.status})${typeof message === 'string' ? `: ${message.slice(0, 200)}` : ''}`);
    }

    // 2FA accounts answer 200 with a pending challenge instead of tokens
    const data = (await res.json()) as UserData | { requires2fa: boolean; tempToken: string };
    if ('requires2fa' in data && data.requires2fa && data.tempToken) {
      return { requires2fa: true, tempToken: data.tempToken };
    }

    return { userData: remoteUser(data) };
  }

  private async verifyRemote2FA(target: RemoteTarget, tempToken: string, code: string): Promise<UserData> {
    const res = await this.remoteFetch(target, '/api/auth/verify-2fa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tempToken, code }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const { message } = (await res.json().catch(() => ({}))) as { message?: unknown };
      throw new Error(typeof message === 'string' ? message.slice(0, 200) : `Remote 2FA verification failed (${res.status})`);
    }

    return remoteUser(await res.json());
  }

  private async pinCertificate(instance: DBInstance, confirmed: string | undefined, url = instance.url): Promise<void> {
    const sameAddress = url === instance.url;
    const { protocol, hostname, port } = new URL(url);

    let fingerprint: string | undefined;
    if (protocol === 'https:') {
      try {
        fingerprint = await readPrivateIssuer(hostname.replace(/^\[(.*)\]$/, '$1'), Number(port) || 443, CONNECT_TIMEOUT_MS);
      } catch {
        if (sameAddress) return;
      }
    }

    const known = sameAddress ? instance.certificateFingerprint : undefined;
    if (fingerprint && fingerprint !== known && fingerprint !== confirmed) {
      throw new CertificateConfirmationError(fingerprint, instance.certificateFingerprint);
    }

    instance.url = url;
    if (fingerprint) instance.certificateFingerprint = fingerprint;
    else delete instance.certificateFingerprint;
  }

  private async remoteFetch(target: RemoteTarget, path: string, init: RequestInit): Promise<Response> {
    let url = `${target.url}${path}`;
    for (let hop = 0; ; hop++) {
      const response = await this.fetchOnce(target, url, { ...init, redirect: 'manual' });
      const location = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null;
      if (!location) return response;

      const next = new URL(location, url);
      if (hop >= MAX_REDIRECTS || next.hostname !== new URL(url).hostname || !['http:', 'https:'].includes(next.protocol)) {
        throw new Error(`${target.url} redirected to ${next.origin}, camera.ui only follows redirects on the same host`);
      }
      url = next.href;
    }
  }

  private async fetchOnce(target: RemoteTarget, url: string, init: RequestInit): Promise<Response> {
    try {
      if (!target.certificateFingerprint) return await fetch(url, init);

      let agent = pinnedAgents.get(target.certificateFingerprint);
      if (!agent) {
        agent = pinnedAgent(target.certificateFingerprint, CONNECT_TIMEOUT_MS);
        pinnedAgents.set(target.certificateFingerprint, agent);
      }
      return (await undiciFetch(url, { ...init, dispatcher: agent } as never)) as unknown as Response;
    } catch (error) {
      const cause = (error as { cause?: { code?: string } }).cause;
      if (cause instanceof PinMismatchError || UNTRUSTED_CERTIFICATE_ERRORS.has(cause?.code ?? '')) {
        throw new UntrustedCertificateError(`The certificate of ${target.url} is not trusted`);
      }
      throw error;
    }
  }

  private composeUserData(tokens: RemoteTokens, user: DBInstanceCachedUser | undefined, fallbackUsername?: string): UserData {
    return {
      _id: user?._id ?? '',
      username: user?.username ?? fallbackUsername ?? '',
      avatar: user?.avatar ?? '',
      role: user?.role ?? 'user',
      firstLogin: false,
      language: 'auto',
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      token_type: 'Bearer',
      access_token_expires_at: tokens.access_token_expires_at,
      refresh_token_expires_at: tokens.refresh_token_expires_at,
      internalAddresses: [],
      externalAddresses: [],
    };
  }
}
