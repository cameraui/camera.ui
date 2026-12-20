import { mergeWith } from '@camera.ui/common/utils';
import { randomBytes, randomUUID } from 'node:crypto';

import { inject, tryInject } from '../../container.js';
import { tokenIndex } from '../database/tokenIndex.js';
import { API_TOKEN_PREFIX, TOKEN_LIFETIME } from '../types/index.js';

import type { Database } from '../database/index.js';
import type { ClientKind, DBToken, DBTokenDevice } from '../types/index.js';

const MAX_USER_AGENT_LENGTH = 512;

export class AuthService {
  private dbs: Database;

  constructor() {
    this.dbs = inject('dbs');
  }

  public listTokens(): DBToken[] {
    return [...this.dbs.tokensDB.getRange()].map(({ value }) => value);
  }

  public listTokensByUserId(userId: string): DBToken[] {
    return this.listTokens().filter((t) => t.user_id === userId);
  }

  public listSessionsByUserId(userId: string): DBToken[] {
    return this.listTokensByUserId(userId).filter((t) => t.type !== 'api');
  }

  public listApiTokensByUserId(userId: string): DBToken[] {
    return this.listTokensByUserId(userId).filter((t) => t.type === 'api');
  }

  public findById(id: string): DBToken | undefined {
    return this.dbs.tokensDB.get(id);
  }

  public findByAccessToken(access_token: string): DBToken | undefined {
    return this.rowsWith(access_token).find((t) => t.access_token === access_token);
  }

  public findByRefreshToken(refresh_token: string): DBToken | undefined {
    return this.rowsWith(refresh_token).find((t) => t.refresh_token === refresh_token);
  }

  public resolveAccessToken(access_token: string): { token: DBToken; via: 'current' | 'previous' } | undefined {
    const rows = this.rowsWith(access_token);

    const current = rows.find((t) => t.access_token === access_token);
    if (current) return { token: current, via: 'current' };

    const previous = rows.find((t) => t.previous_access_token === access_token && this.withinRotationGrace(t));
    return previous ? { token: previous, via: 'previous' } : undefined;
  }

  public resolveRefreshToken(refresh_token: string): { token: DBToken; via: 'current' | 'previous' } | undefined {
    const rows = this.rowsWith(refresh_token);

    const current = rows.find((t) => t.refresh_token === refresh_token);
    if (current) return { token: current, via: 'current' };

    const previous = rows.find((t) => t.previous_refresh_token === refresh_token && this.withinRotationGrace(t));
    return previous ? { token: previous, via: 'previous' } : undefined;
  }

  public findByDeviceId(userId: string, deviceId: string): DBToken | undefined {
    for (const { value } of this.dbs.tokensDB.getRange()) {
      if (value.user_id === userId && value.device.id === deviceId) return value;
    }
    return undefined;
  }

  public async insert(token: DBToken): Promise<void> {
    await this.dbs.tokensDB.put(token.id, token);
  }

  public async invalidateById(id: string): Promise<void> {
    await this.dbs.tokensDB.remove(id);
    tryInject('rtspAccess')?.recheck();
  }

  public async invalidateByAccessToken(access_token: string): Promise<void> {
    const token = this.findByAccessToken(access_token);
    if (token) await this.invalidateById(token.id);
  }

  public async invalidateByUserId(userId: string): Promise<void> {
    const tokens = this.listTokensByUserId(userId);
    await Promise.all(tokens.map((t) => this.invalidateById(t.id)));
  }

  public async invalidateSessionsByUserId(userId: string): Promise<void> {
    const tokens = this.listSessionsByUserId(userId);
    await Promise.all(tokens.map((t) => this.invalidateById(t.id)));
  }

  public async invalidateAll(): Promise<void> {
    await this.dbs.tokensDB.clearAsync();
    tryInject('rtspAccess')?.recheck();
  }

  public async invalidateAllSessions(): Promise<void> {
    const tokens = this.listTokens().filter((t) => t.type !== 'api');
    await Promise.all(tokens.map((t) => this.invalidateById(t.id)));
  }

  public async revoke(tokens: DBToken[]): Promise<void> {
    await Promise.all(tokens.map((t) => this.invalidateById(t.id)));
    const ids = tokens.map((t) => t.id);
    tryInject('socketService')?.disconnectTokens(ids);
    tryInject('relayRegistry')?.closeTokens(ids);
  }

  public async revokeUsers(userIds: string[], { apiTokens = false }: { apiTokens?: boolean } = {}): Promise<void> {
    const users = new Set(userIds);
    const tokens = this.listTokens().filter((t) => users.has(t.user_id) && (apiTokens || t.type !== 'api'));
    await Promise.all(tokens.map((t) => this.invalidateById(t.id)));
    tryInject('socketService')?.disconnectOrphans([...users]);
    tryInject('relayRegistry')?.closeOrphans([...users], (id) => this.findById(id) !== undefined);
  }

  public dropAdminConnections(userId: string): void {
    tryInject('socketService')?.dropAdminNamespaces(userId);
    tryInject('relayRegistry')?.dropAdmin(userId);
    tryInject('rtspAccess')?.recheck();
  }

  public async invalidateFamily(parentTokenId: string): Promise<number> {
    const family = this.listTokens().filter((t) => t.parent_token_id === parentTokenId || t.id === parentTokenId);
    await Promise.all(family.map((t) => this.invalidateById(t.id)));
    return family.length;
  }

  public async bumpLastSeen(tokenId: string, ip: string): Promise<void> {
    await this.dbs.commit(this.dbs.tokensDB, tokenId, (current) => {
      if (!current) return undefined;

      const now = Date.now();
      if (now - current.device.last_seen_at < 60_000 && current.device.ip === ip) return undefined;

      current.device.last_seen_at = now;
      current.device.ip = ip;

      return current;
    });
  }

  public createToken(params: {
    userId: string;
    accessToken: string;
    persistent: boolean;
    kind: ClientKind;
    deviceId: string;
    deviceName: string;
    userAgent: string;
    ip: string;
    parentTokenId?: string;
  }): DBToken {
    const now = Date.now();
    const window = params.persistent ? TOKEN_LIFETIME.REFRESH_PERSISTENT_MS : TOKEN_LIFETIME.REFRESH_NON_PERSISTENT_MS;

    const device: DBTokenDevice = {
      id: params.deviceId,
      name: params.deviceName,
      kind: params.kind,
      user_agent: params.userAgent.slice(0, MAX_USER_AGENT_LENGTH),
      ip: params.ip,
      created_at: now,
      last_seen_at: now,
    };

    return {
      id: randomUUID(),
      user_id: params.userId,
      access_token: params.accessToken,
      access_token_expires_at: now + TOKEN_LIFETIME.ACCESS_SECONDS * 1000,
      refresh_token: this.generateRefreshToken(),
      refresh_token_expires_at: now + window,
      persistent: params.persistent,
      device,
      parent_token_id: params.parentTokenId,
    };
  }

  public createApiToken(params: { userId: string; name: string; ip: string }): DBToken {
    const now = Date.now();
    const id = randomUUID();

    return {
      id,
      user_id: params.userId,
      access_token: `${API_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`,
      refresh_token: '',
      refresh_token_expires_at: 0,
      persistent: true,
      type: 'api',
      name: params.name,
      device: {
        id: `api_${id}`,
        name: params.name,
        kind: 'web',
        user_agent: '',
        ip: params.ip,
        created_at: now,
        last_seen_at: now,
      },
    };
  }

  public async rotate(oldToken: DBToken, newAccessToken: string): Promise<DBToken | undefined> {
    const now = Date.now();
    const window = oldToken.persistent ? TOKEN_LIFETIME.REFRESH_PERSISTENT_MS : TOKEN_LIFETIME.REFRESH_NON_PERSISTENT_MS;
    const refreshToken = this.generateRefreshToken();

    const rotated = await this.dbs.commit(this.dbs.tokensDB, oldToken.id, (current) => {
      if (current?.refresh_token !== oldToken.refresh_token) return undefined;

      return {
        ...current,
        access_token: newAccessToken,
        access_token_expires_at: now + TOKEN_LIFETIME.ACCESS_SECONDS * 1000,
        refresh_token: refreshToken,
        refresh_token_expires_at: oldToken.persistent ? now + window : oldToken.refresh_token_expires_at,
        device: { ...oldToken.device, last_seen_at: now },
        parent_token_id: oldToken.parent_token_id ?? oldToken.id,
        previous_access_token: oldToken.access_token,
        previous_refresh_token: oldToken.refresh_token,
        rotated_at: now,
      };
    });

    return rotated ?? this.dbs.tokensDB.get(oldToken.id);
  }

  public mergeDevice(token: DBToken, patch: Partial<DBTokenDevice>): DBToken {
    mergeWith(token.device, patch, (source: any, target: any) => {
      if (Array.isArray(source)) return target;
    });
    return token;
  }

  private rowsWith(token: string): DBToken[] {
    return tokenIndex(this.dbs.tokensDB).rows(token);
  }

  private withinRotationGrace(token: DBToken): boolean {
    return token.rotated_at !== undefined && Date.now() - token.rotated_at <= TOKEN_LIFETIME.ROTATION_GRACE_MS;
  }

  private generateRefreshToken(): string {
    return randomBytes(48).toString('base64url');
  }
}
