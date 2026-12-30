import { mergeWith } from '@camera.ui/common/utils';
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';

import { accessChanged } from '../../access/effective.js';
import { inject, tryInject } from '../../container.js';
import { tokenIndex } from '../database/tokenIndex.js';
import { isExpiredToken } from '../database/tokenSweep.js';
import { API_TOKEN_PREFIX, PUSH_TOKEN_PREFIX, TOKEN_LIFETIME } from '../types/index.js';

import type { ScopedRights } from '../../access/access.js';
import type { Database } from '../database/index.js';
import type { ClientKind, DBToken, DBTokenDevice, DBTokenScope } from '../types/index.js';

const MAX_USER_AGENT_LENGTH = 512;

export interface TokenPair {
  access_token: string;
  refresh_token: string;
}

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
    return this.listTokensByUserId(userId).filter((t) => t.type === 'api' && !t.scope);
  }

  public findById(id: string): DBToken | undefined {
    return this.dbs.tokensDB.get(id);
  }

  public findByAccessToken(access_token: string): DBToken | undefined {
    return this.rowsWith(access_token).find((t) => holds(t, t.access_token, access_token));
  }

  public findPushToken(access_token: string): DBToken | undefined {
    const token = this.rowsWith(access_token, 'push').find((t) => holds(t, t.access_token, access_token));
    const session = token?.session_id ? this.findById(token.session_id) : undefined;
    // it lives as long as the sign-in on that phone
    return session && !isExpiredToken(session) ? token : undefined;
  }

  public findByRefreshToken(refresh_token: string): DBToken | undefined {
    return this.rowsWith(refresh_token).find((t) => holds(t, t.refresh_token, refresh_token));
  }

  public holdsAccessToken(token: DBToken, access_token: string | undefined): boolean {
    return !!access_token && holds(token, token.access_token, access_token);
  }

  public resolveAccessToken(access_token: string): { token: DBToken; via: 'current' | 'previous' } | undefined {
    const rows = this.rowsWith(access_token);

    const current = rows.find((t) => holds(t, t.access_token, access_token));
    if (current) {
      this.markPairUsed(current);
      return { token: current, via: 'current' };
    }

    const previous = rows.find((t) => holds(t, t.previous_access_token, access_token) && this.withinRotationGrace(t));
    return previous ? { token: previous, via: 'previous' } : undefined;
  }

  public resolveRefreshToken(refresh_token: string): { token: DBToken; via: 'current' | 'previous' } | undefined {
    const rows = this.rowsWith(refresh_token);

    const current = rows.find((t) => holds(t, t.refresh_token, refresh_token));
    if (current) {
      this.markPairUsed(current);
      return { token: current, via: 'current' };
    }

    // a pair nobody used never arrived, a phone may ask again hours later
    const previous = rows.find((t) => holds(t, t.previous_refresh_token, refresh_token) && (t.pair_unused === true || this.withinRotationGrace(t)));
    return previous ? { token: previous, via: 'previous' } : undefined;
  }

  public withinRotationGrace(token: DBToken): boolean {
    return token.rotated_at !== undefined && Date.now() - token.rotated_at <= TOKEN_LIFETIME.ROTATION_GRACE_MS;
  }

  public gracePair(token: DBToken, previousRefreshToken: string): TokenPair | undefined {
    if (!token.hashed) return { access_token: token.access_token, refresh_token: token.refresh_token };
    return token.grace_pair ? openPair(token.grace_pair, previousRefreshToken) : undefined;
  }

  public findByDeviceId(userId: string, deviceId: string): DBToken | undefined {
    for (const { value } of this.dbs.tokensDB.getRange()) {
      if (value.user_id === userId && value.device.id === deviceId) return value;
    }
    return undefined;
  }

  public async insert(token: DBToken): Promise<void> {
    await this.dbs.tokensDB.put(token.id, stored(token));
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
    const sessions = new Set(tokens.map((t) => t.id));
    const bound = this.listTokens().filter((t) => t.session_id && sessions.has(t.session_id));
    const ids = [...tokens, ...bound].map((t) => t.id);
    await Promise.all(ids.map((id) => this.invalidateById(id)));
    tryInject('socketService')?.disconnectTokens(ids);
    tryInject('relayRegistry')?.closeTokens(ids);
  }

  public async revokeUsers(userIds: string[], { apiTokens = false }: { apiTokens?: boolean } = {}): Promise<void> {
    const users = new Set(userIds);
    const tokens = this.listTokens().filter((t) => users.has(t.user_id) && (apiTokens || t.type !== 'api' || t.scope));
    await Promise.all(tokens.map((t) => this.invalidateById(t.id)));
    tryInject('socketService')?.disconnectOrphans([...users]);
    tryInject('relayRegistry')?.closeOrphans([...users], (id) => this.findById(id) !== undefined);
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

  public createApiToken(params: { userId: string; name: string; limit?: ScopedRights; ip: string }): DBToken {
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
      limit: params.limit,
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

  public async setPreview(tokenId: string, userId: string | undefined): Promise<void> {
    await this.dbs.commit(this.dbs.tokensDB, tokenId, (current) => current && { ...current, preview: userId });
    accessChanged();
  }

  public async ensurePushToken(session: DBToken, current: string | undefined, ip: string): Promise<string> {
    const known = current ? this.findPushToken(current) : undefined;
    if (current && known?.session_id === session.id) return current;

    const token: DBToken = {
      ...this.createApiToken({ userId: session.user_id, name: session.device.name, ip }),
      access_token: `${PUSH_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`,
      scope: 'push',
      session_id: session.id,
    };
    await this.revoke(this.listTokens().filter((t) => t.session_id === session.id));
    await this.insert(token);
    return token.access_token;
  }

  public async rotate(oldToken: DBToken, newAccessToken: string, presentedRefreshToken: string): Promise<{ token: DBToken; pair: TokenPair } | undefined> {
    const now = Date.now();
    const window = oldToken.persistent ? TOKEN_LIFETIME.REFRESH_PERSISTENT_MS : TOKEN_LIFETIME.REFRESH_NON_PERSISTENT_MS;
    const pair: TokenPair = { access_token: newAccessToken, refresh_token: this.generateRefreshToken() };

    const rotated = await this.dbs.commit(this.dbs.tokensDB, oldToken.id, (current) => {
      if (current?.refresh_token !== oldToken.refresh_token) return undefined;

      return {
        ...current,
        hashed: true,
        access_token: hashToken(pair.access_token),
        access_token_expires_at: now + TOKEN_LIFETIME.ACCESS_SECONDS * 1000,
        refresh_token: hashToken(pair.refresh_token),
        refresh_token_expires_at: oldToken.persistent ? now + window : oldToken.refresh_token_expires_at,
        device: { ...oldToken.device, last_seen_at: now },
        parent_token_id: oldToken.parent_token_id ?? oldToken.id,
        previous_access_token: oldToken.hashed ? oldToken.access_token : hashToken(oldToken.access_token),
        previous_refresh_token: hashToken(presentedRefreshToken),
        grace_pair: sealPair(pair, presentedRefreshToken),
        pair_unused: true,
        rotated_at: now,
      };
    });
    if (rotated) return { token: rotated, pair };

    const winner = this.dbs.tokensDB.get(oldToken.id);
    const handedOut = winner && this.gracePair(winner, presentedRefreshToken);
    return winner && handedOut ? { token: winner, pair: handedOut } : undefined;
  }

  public mergeDevice(token: DBToken, patch: Partial<DBTokenDevice>): DBToken {
    mergeWith(token.device, patch, (source: any, target: any) => {
      if (Array.isArray(source)) return target;
    });
    return token;
  }

  private rowsWith(token: string, scope?: DBTokenScope): DBToken[] {
    const index = tokenIndex(this.dbs.tokensDB);
    return [...index.rows(hashToken(token)), ...index.rows(token)].filter((row) => row.scope === scope);
  }

  private markPairUsed(token: DBToken): void {
    if (!token.pair_unused) return;
    this.dbs.commit(this.dbs.tokensDB, token.id, (current) => {
      if (!current?.pair_unused || current.refresh_token !== token.refresh_token) return undefined;
      return { ...current, pair_unused: undefined };
    });
  }

  private generateRefreshToken(): string {
    return randomBytes(48).toString('base64url');
  }
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

function holds(row: DBToken, stored: string | undefined, presented: string): boolean {
  if (!stored) return false;
  return row.hashed ? stored === hashToken(presented) : stored === presented;
}

function stored(token: DBToken): DBToken {
  if (token.hashed) return token;
  return {
    ...token,
    hashed: true,
    access_token: hashToken(token.access_token),
    refresh_token: token.refresh_token ? hashToken(token.refresh_token) : '',
    ...(token.type === 'api' && { token_hint: tokenHint(token.access_token) }),
  };
}

export function tokenHint(token: string): string {
  return `${token.slice(0, 8)}…${token.slice(-4)}`;
}

function graceKey(refreshToken: string): Buffer {
  return createHash('sha256').update(`grace:${refreshToken}`).digest();
}

function sealPair(pair: TokenPair, refreshToken: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', graceKey(refreshToken), iv);
  const sealed = Buffer.concat([cipher.update(JSON.stringify(pair), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString('base64url');
}

function openPair(sealed: string, refreshToken: string): TokenPair | undefined {
  try {
    const data = Buffer.from(sealed, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', graceKey(refreshToken), data.subarray(0, 12));
    decipher.setAuthTag(data.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8')) as TokenPair;
  } catch {
    return undefined;
  }
}
