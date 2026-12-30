import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { isIPv4, isIPv6 } from 'node:net';

import { inject } from '../../container.js';
import { oauthRegisterSchema } from '../schemas/oauth.schema.js';
import { OAUTH_ACCESS_PREFIX, OAUTH_LIFETIME, OAUTH_REFRESH_PREFIX, OAUTH_SCOPE } from '../types/index.js';

import type { OAuthClientInformationFull, OAuthMetadata, OAuthProtectedResourceMetadata, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js';
import type { FastifyRequest } from 'fastify';
import type { Database } from '../database/index.js';
import type { OAuthAuthorizeInput, OAuthRegisterInput } from '../schemas/oauth.schema.js';
import type { AccountAppInfo, ConnectedAppInfo, DBOAuthClient, DBOAuthGrant, OAuthClientAuthMethod, OAuthConsentRequest, OAuthRedirectTarget } from '../types/index.js';

export const MCP_RESOURCE_PATH = '/api/assistant/mcp';

export interface OAuthError {
  error: string;
  error_description: string;
  status: number;
}

export interface OAuthClientCredentials {
  clientId?: string;
  clientSecret?: string;
}

export type OAuthAuthorizeOutcome = { request: string } | { failure: 'unknown_client' | 'invalid_redirect' | 'invalid_request' | 'busy' };

interface PendingRequest {
  clientId: string;
  redirectUri: string;
  redirectUriGiven: boolean;
  state?: string;
  codeChallenge: string;
  issuer: string;
  expiresAt: number;
}

interface AuthorizationCode {
  clientId: string;
  userId: string;
  redirectUri: string;
  redirectUriGiven: boolean;
  codeChallenge: string;
  expiresAt: number;
  grantId?: string;
}

const AUTH_METHODS: OAuthClientAuthMethod[] = ['none', 'client_secret_post', 'client_secret_basic'];
const BLOCKED_SCHEMES = new Set(['javascript:', 'data:', 'vbscript:', 'file:', 'blob:', 'about:', 'ws:', 'wss:', 'ftp:']);
const MAX_CLIENTS = 100;
const MAX_PENDING_REQUESTS = 500;
const MAX_PENDING_PER_CLIENT = 20;
const MAX_APPS_PER_USER = 10;
const REGISTRATIONS_PER_HOUR = 20;
const TOUCH_INTERVAL_MS = 60_000;

const pendingRequests = new Map<string, PendingRequest>();
const codes = new Map<string, AuthorizationCode>();
const registrations = new Map<string, number[]>();
let registering: Promise<unknown> = Promise.resolve();

export class OAuthService {
  private dbs: Database;

  constructor() {
    this.dbs = inject('dbs');
  }

  public authorizationServerMetadata(issuer: string): OAuthMetadata & { authorization_response_iss_parameter_supported: boolean } {
    return {
      issuer,
      authorization_endpoint: `${issuer}/api/oauth/authorize`,
      token_endpoint: `${issuer}/api/oauth/token`,
      registration_endpoint: `${issuer}/api/oauth/register`,
      revocation_endpoint: `${issuer}/api/oauth/revoke`,
      scopes_supported: [OAUTH_SCOPE],
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_methods_supported: AUTH_METHODS,
      revocation_endpoint_auth_methods_supported: AUTH_METHODS,
      code_challenge_methods_supported: ['S256'],
      authorization_response_iss_parameter_supported: true,
    };
  }

  public protectedResourceMetadata(issuer: string): OAuthProtectedResourceMetadata {
    return {
      resource: `${issuer}${MCP_RESOURCE_PATH}`,
      authorization_servers: [issuer],
      scopes_supported: [OAUTH_SCOPE],
      bearer_methods_supported: ['header'],
      resource_name: 'camera.ui',
    };
  }

  public async register(body: unknown, ip: string): Promise<OAuthClientInformationFull | OAuthError> {
    const parsed = oauthRegisterSchema.safeParse(body);
    if (!parsed.success) return oauthError('invalid_client_metadata', parsed.error.issues.map((issue) => issue.message).join(', '));

    const input = parsed.data;
    const invalidUri = input.redirect_uris.find((uri) => !allowedRedirectUri(uri));
    if (invalidUri) return oauthError('invalid_redirect_uri', `${invalidUri} is not allowed, use https, a loopback address or an app scheme`);

    const grantTypes = input.grant_types ?? ['authorization_code', 'refresh_token'];
    if (!grantTypes.includes('authorization_code') || grantTypes.some((type) => type !== 'authorization_code' && type !== 'refresh_token')) {
      return oauthError('invalid_client_metadata', 'Only the authorization_code and refresh_token grants are supported');
    }
    if (input.response_types?.some((type) => type !== 'code')) return oauthError('invalid_client_metadata', 'Only the code response type is supported');

    const method = (input.token_endpoint_auth_method ?? 'client_secret_basic') as OAuthClientAuthMethod;
    if (!AUTH_METHODS.includes(method)) return oauthError('invalid_client_metadata', `token_endpoint_auth_method ${method} is not supported`);

    const now = Date.now();
    if (!allowRegistration(registrationKey(ip), now)) return oauthError('invalid_request', 'Too many registrations, try again later', 429);

    const done = registering.then(() => this.addClient(input, method, ip, now));
    registering = done.catch(() => {});
    return done;
  }

  public authorize(query: OAuthAuthorizeInput, issuer: string): OAuthAuthorizeOutcome {
    const client = query.client_id ? this.dbs.oauthClientsDB.get(query.client_id) : undefined;
    if (!client) return { failure: 'unknown_client' };

    const redirectUri = resolveRedirect(client, query.redirect_uri);
    if (!redirectUri) return { failure: 'invalid_redirect' };

    if (query.response_type !== 'code' || query.code_challenge_method !== 'S256') return { failure: 'invalid_request' };
    if (!query.code_challenge || !/^[A-Za-z0-9_-]{43}$/.test(query.code_challenge)) return { failure: 'invalid_request' };
    if (query.resource !== undefined && !isMcpResource(query.resource)) return { failure: 'invalid_request' };

    const now = Date.now();
    prune(pendingRequests, now);
    const open = [...pendingRequests.values()];
    if (open.length >= MAX_PENDING_REQUESTS || open.filter((request) => request.clientId === client.client_id).length >= MAX_PENDING_PER_CLIENT) {
      return { failure: 'busy' };
    }
    const id = randomToken();
    pendingRequests.set(id, {
      clientId: client.client_id,
      redirectUri,
      redirectUriGiven: query.redirect_uri !== undefined,
      state: query.state,
      codeChallenge: query.code_challenge,
      issuer,
      expiresAt: now + OAUTH_LIFETIME.REQUEST_MS,
    });

    return { request: id };
  }

  public consentRequest(id: string, writes: boolean): OAuthConsentRequest | undefined {
    const request = pendingRequest(id);
    const client = request && this.dbs.oauthClientsDB.get(request.clientId);
    if (!request || !client) return undefined;

    return { client_name: client.client_name, redirect: redirectTarget(request.redirectUri), writes };
  }

  public async answer(id: string, userId: string, approve: boolean): Promise<string | undefined> {
    const request = pendingRequest(id);
    if (!request) return undefined;
    pendingRequests.delete(id);

    if (!approve) {
      return withParams(request.redirectUri, { error: 'access_denied', error_description: 'The user denied access', state: request.state, iss: request.issuer });
    }
    const apps = new Set(this.grantsOf(userId).map((grant) => grant.client_id));
    if (!apps.has(request.clientId) && apps.size >= MAX_APPS_PER_USER) {
      return withParams(request.redirectUri, {
        error: 'access_denied',
        error_description: 'This account has too many connected apps, remove one in camera.ui first',
        state: request.state,
        iss: request.issuer,
      });
    }

    const now = Date.now();
    prune(codes, now);
    const code = randomToken();
    codes.set(code, {
      clientId: request.clientId,
      userId,
      redirectUri: request.redirectUri,
      redirectUriGiven: request.redirectUriGiven,
      codeChallenge: request.codeChallenge,
      expiresAt: now + OAUTH_LIFETIME.CODE_MS,
    });
    await this.touchClient(request.clientId, now);

    return withParams(request.redirectUri, { code, state: request.state, iss: request.issuer });
  }

  public async token(body: Record<string, unknown>, credentials: OAuthClientCredentials, ip: string): Promise<OAuthTokens | OAuthError> {
    const client = this.authenticateClient(credentials);
    if (!client) return oauthError('invalid_client', 'Unknown client or wrong client secret', 401);

    const grantType = field(body, 'grant_type');
    if (grantType === 'authorization_code') return this.exchangeCode(body, client, ip);
    if (grantType === 'refresh_token') return this.refresh(body, client, ip);
    return oauthError('unsupported_grant_type', 'Only authorization_code and refresh_token are supported');
  }

  public async revoke(token: string | undefined, credentials: OAuthClientCredentials): Promise<OAuthError | undefined> {
    const client = this.authenticateClient(credentials);
    if (!client) return oauthError('invalid_client', 'Unknown client or wrong client secret', 401);

    const parsed = token ? (parseToken(token, OAUTH_ACCESS_PREFIX) ?? parseToken(token, OAUTH_REFRESH_PREFIX)) : undefined;
    const grant = parsed && this.dbs.oauthGrantsDB.get(parsed.id);
    if (!parsed || grant?.client_id !== client.client_id) return undefined;

    const presented = hashToken(parsed.secret);
    if ([grant.access_hash, grant.refresh_hash, grant.previous_refresh_hash].some((hash) => hash && sameHash(presented, hash))) {
      await this.dbs.oauthGrantsDB.remove(grant.id);
    }
    return undefined;
  }

  public verifyAccessToken(token: string, ip: string): DBOAuthGrant | undefined {
    const parsed = parseToken(token, OAUTH_ACCESS_PREFIX);
    const grant = parsed && this.dbs.oauthGrantsDB.get(parsed.id);
    if (!parsed || !grant || grant.access_expires_at < Date.now() || !sameHash(hashToken(parsed.secret), grant.access_hash)) return undefined;

    this.touchGrant(grant, ip);
    return grant;
  }

  public listApps(userId: string): ConnectedAppInfo[] {
    return this.grantsOf(userId)
      .map((grant) => this.appInfo(grant))
      .sort((a, b) => b.created_at - a.created_at);
  }

  public listAllApps(shown: (userId: string) => boolean): AccountAppInfo[] {
    return [...this.dbs.oauthGrantsDB.getRange()]
      .filter(({ value: grant }) => shown(grant.user_id))
      .map(({ value: grant }) => ({ ...this.appInfo(grant), username: this.dbs.usersDB.get(grant.user_id)?.username ?? '' }))
      .sort((a, b) => b.created_at - a.created_at);
  }

  public async removeApp(id: string, allowed: (userId: string) => boolean): Promise<boolean> {
    const grant = this.dbs.oauthGrantsDB.get(id);
    if (!grant || !allowed(grant.user_id)) return false;

    await this.dbs.oauthGrantsDB.remove(id);
    return true;
  }

  public async sweep(now = Date.now()): Promise<number> {
    const grants = [...this.dbs.oauthGrantsDB.getRange()]
      .filter(({ value }) => value.refresh_expires_at < now || !this.dbs.usersDB.get(value.user_id))
      .map(({ key }) => key);
    await Promise.all(grants.map((key) => this.dbs.oauthGrantsDB.remove(key)));

    const inUse = this.clientsInUse();
    const clients = [...this.dbs.oauthClientsDB.getRange()]
      .filter(({ key, value }) => !inUse.has(key) && now - value.last_used_at >= OAUTH_LIFETIME.UNUSED_CLIENT_MS)
      .map(({ key }) => key);
    await Promise.all(clients.map((key) => this.dbs.oauthClientsDB.remove(key)));

    prune(pendingRequests, now);
    prune(codes, now);
    for (const [ip, times] of registrations) {
      if (times.every((at) => now - at >= 3_600_000)) registrations.delete(ip);
    }
    return grants.length + clients.length;
  }

  private async exchangeCode(body: Record<string, unknown>, client: DBOAuthClient, ip: string): Promise<OAuthTokens | OAuthError> {
    const value = field(body, 'code');
    const code = value ? codes.get(value) : undefined;
    if (!value || !code || code.expiresAt < Date.now() || code.clientId !== client.client_id) {
      return oauthError('invalid_grant', 'The authorization code is invalid or expired');
    }

    if (code.grantId) {
      codes.delete(value);
      await this.dbs.oauthGrantsDB.remove(code.grantId);
      return oauthError('invalid_grant', 'The authorization code was already used');
    }

    const redirectUri = field(body, 'redirect_uri');
    if (code.redirectUriGiven ? redirectUri !== code.redirectUri : redirectUri !== undefined && redirectUri !== code.redirectUri) {
      codes.delete(value);
      return oauthError('invalid_grant', 'redirect_uri does not match the authorization request');
    }
    if (!pkceMatches(field(body, 'code_verifier'), code.codeChallenge)) {
      codes.delete(value);
      return oauthError('invalid_grant', 'code_verifier does not match the code_challenge');
    }

    const resource = field(body, 'resource');
    if (resource !== undefined && !isMcpResource(resource)) return oauthError('invalid_target', 'Tokens are only issued for the MCP endpoint');

    const issued = await this.issue(client.client_id, code.userId, ip);
    code.grantId = issued.grantId;
    return issued.tokens;
  }

  private async refresh(body: Record<string, unknown>, client: DBOAuthClient, ip: string): Promise<OAuthTokens | OAuthError> {
    const value = field(body, 'refresh_token');
    const parsed = value ? parseToken(value, OAUTH_REFRESH_PREFIX) : undefined;
    const grant = parsed && this.dbs.oauthGrantsDB.get(parsed.id);
    if (!parsed || grant?.client_id !== client.client_id) return oauthError('invalid_grant', 'The refresh token is invalid');

    const now = Date.now();
    const presented = hashToken(parsed.secret);

    if (sameHash(presented, grant.refresh_hash)) {
      if (grant.refresh_expires_at < now) {
        await this.dbs.oauthGrantsDB.remove(grant.id);
        return oauthError('invalid_grant', 'The refresh token expired');
      }
      return this.rotate(grant, ip);
    }

    if (grant.previous_refresh_hash && sameHash(presented, grant.previous_refresh_hash)) {
      if (grant.rotated_at !== undefined && now - grant.rotated_at <= OAUTH_LIFETIME.ROTATION_GRACE_MS) return this.rotate(grant, ip);
      await this.dbs.oauthGrantsDB.remove(grant.id);
    }

    return oauthError('invalid_grant', 'The refresh token is invalid');
  }

  private async rotate(grant: DBOAuthGrant, ip: string): Promise<OAuthTokens | OAuthError> {
    const now = Date.now();
    const access = randomToken();
    const refresh = randomToken();

    const rotated = await this.dbs.commit(this.dbs.oauthGrantsDB, grant.id, (current) => {
      if (current?.refresh_hash !== grant.refresh_hash) return undefined;
      return {
        ...current,
        access_hash: hashToken(access),
        access_expires_at: now + OAUTH_LIFETIME.ACCESS_SECONDS * 1000,
        refresh_hash: hashToken(refresh),
        refresh_expires_at: now + OAUTH_LIFETIME.REFRESH_MS,
        previous_refresh_hash: current.refresh_hash,
        rotated_at: now,
        last_used_at: now,
        ip,
      };
    });
    if (!rotated) return oauthError('invalid_grant', 'The refresh token is invalid');

    await this.touchClient(grant.client_id, now);
    return tokenResponse(grant.id, access, refresh);
  }

  private async issue(clientId: string, userId: string, ip: string): Promise<{ grantId: string; tokens: OAuthTokens }> {
    // a new sign-in of the same app replaces its older grant
    for (const grant of this.grantsOf(userId)) {
      if (grant.client_id === clientId) await this.dbs.oauthGrantsDB.remove(grant.id);
    }

    const now = Date.now();
    const access = randomToken();
    const refresh = randomToken();
    const grant: DBOAuthGrant = {
      id: randomUUID(),
      client_id: clientId,
      user_id: userId,
      scope: OAUTH_SCOPE,
      access_hash: hashToken(access),
      access_expires_at: now + OAUTH_LIFETIME.ACCESS_SECONDS * 1000,
      refresh_hash: hashToken(refresh),
      refresh_expires_at: now + OAUTH_LIFETIME.REFRESH_MS,
      created_at: now,
      last_used_at: now,
      ip,
    };
    await this.dbs.oauthGrantsDB.put(grant.id, grant);
    await this.touchClient(clientId, now);

    return { grantId: grant.id, tokens: tokenResponse(grant.id, access, refresh) };
  }

  private authenticateClient({ clientId, clientSecret }: OAuthClientCredentials): DBOAuthClient | undefined {
    const client = clientId ? this.dbs.oauthClientsDB.get(clientId) : undefined;
    if (!client?.client_secret_hash) return client;
    return clientSecret && sameHash(hashToken(clientSecret), client.client_secret_hash) ? client : undefined;
  }

  private appInfo(grant: DBOAuthGrant): ConnectedAppInfo {
    const client = this.dbs.oauthClientsDB.get(grant.client_id);
    return {
      id: grant.id,
      name: client?.client_name ?? '',
      redirect: redirectTarget(client?.redirect_uris[0] ?? ''),
      created_at: grant.created_at,
      last_used_at: grant.last_used_at,
    };
  }

  private grantsOf(userId: string): DBOAuthGrant[] {
    return [...this.dbs.oauthGrantsDB.getRange()].map(({ value }) => value).filter((grant) => grant.user_id === userId);
  }

  private clientsInUse(): Set<string> {
    return new Set([...this.dbs.oauthGrantsDB.getRange()].map(({ value }) => value.client_id));
  }

  private async addClient(input: OAuthRegisterInput, method: OAuthClientAuthMethod, ip: string, now: number): Promise<OAuthClientInformationFull | OAuthError> {
    if (!(await this.makeRoomForClient(now))) return oauthError('invalid_request', 'Too many registered clients');

    const secret = method === 'none' ? undefined : randomToken();
    const client: DBOAuthClient = {
      client_id: randomUUID(),
      client_secret_hash: secret ? hashToken(secret) : undefined,
      client_name: cleanName(input.client_name),
      redirect_uris: input.redirect_uris,
      token_endpoint_auth_method: method,
      created_at: now,
      last_used_at: now,
      ip,
    };
    await this.dbs.oauthClientsDB.put(client.client_id, client);

    return {
      client_id: client.client_id,
      client_id_issued_at: Math.floor(now / 1000),
      ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
      client_name: client.client_name || undefined,
      redirect_uris: client.redirect_uris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: method,
      scope: OAUTH_SCOPE,
    };
  }

  private async makeRoomForClient(now: number): Promise<boolean> {
    const clients = [...this.dbs.oauthClientsDB.getRange()].map(({ value }) => value);
    const excess = clients.length - MAX_CLIENTS + 1;
    if (excess <= 0) return true;

    const busy = new Set([
      ...this.clientsInUse(),
      ...[...pendingRequests.values(), ...codes.values()].filter((entry) => entry.expiresAt >= now).map((entry) => entry.clientId),
    ]);
    const fresh = now - OAUTH_LIFETIME.REQUEST_MS - OAUTH_LIFETIME.CODE_MS;
    const evictable = clients.filter((client) => !busy.has(client.client_id) && client.created_at < fresh).sort((a, b) => a.last_used_at - b.last_used_at);
    if (evictable.length < excess) return false;

    for (const client of evictable.slice(0, excess)) await this.dbs.oauthClientsDB.remove(client.client_id);
    return true;
  }

  private async touchClient(clientId: string, now: number): Promise<void> {
    await this.dbs.commit(this.dbs.oauthClientsDB, clientId, (current) => current && { ...current, last_used_at: now });
  }

  private touchGrant(grant: DBOAuthGrant, ip: string): void {
    const now = Date.now();
    if (now - grant.last_used_at < TOUCH_INTERVAL_MS && grant.ip === ip) return;

    this.dbs.commit(this.dbs.oauthGrantsDB, grant.id, (current) => current && { ...current, last_used_at: now, ip }).catch(() => {});
  }
}

export function requestIssuer(req: FastifyRequest): string {
  return `${req.protocol}://${req.host}`.toLowerCase();
}

export function clientCredentials(req: FastifyRequest, body: Record<string, unknown>): OAuthClientCredentials {
  const basic = /^Basic\s+(.+)$/i.exec(req.headers.authorization ?? '')?.[1];
  if (basic) {
    const decoded = Buffer.from(basic, 'base64').toString('utf8');
    const separator = decoded.indexOf(':');
    if (separator > 0) {
      return { clientId: safeDecode(decoded.slice(0, separator)), clientSecret: safeDecode(decoded.slice(separator + 1)) };
    }
  }
  return { clientId: field(body, 'client_id'), clientSecret: field(body, 'client_secret') };
}

export function field(body: Record<string, unknown>, name: string): string | undefined {
  const value = body[name];
  return typeof value === 'string' ? value : undefined;
}

function oauthError(error: string, description: string, status = 400): OAuthError {
  return { error, error_description: description, status };
}

function tokenResponse(grantId: string, access: string, refresh: string): OAuthTokens {
  return {
    access_token: `${OAUTH_ACCESS_PREFIX}${grantId}.${access}`,
    token_type: 'Bearer',
    expires_in: OAUTH_LIFETIME.ACCESS_SECONDS,
    refresh_token: `${OAUTH_REFRESH_PREFIX}${grantId}.${refresh}`,
    scope: OAUTH_SCOPE,
  };
}

function pendingRequest(id: string): PendingRequest | undefined {
  const request = pendingRequests.get(id);
  if (!request || request.expiresAt < Date.now()) return undefined;
  return request;
}

function prune(entries: Map<string, { expiresAt: number }>, now: number): void {
  for (const [key, entry] of entries) {
    if (entry.expiresAt < now) entries.delete(key);
  }
}

function allowRegistration(key: string, now: number): boolean {
  const recent = (registrations.get(key) ?? []).filter((at) => now - at < 3_600_000);
  const allowed = recent.length < REGISTRATIONS_PER_HOUR;
  if (allowed) recent.push(now);
  registrations.set(key, recent);
  return allowed;
}

function registrationKey(ip: string): string {
  if (isIPv4(ip) || !isIPv6(ip)) return ip;
  if (ip.toLowerCase().startsWith('::ffff:') && isIPv4(ip.slice(7))) return ip.slice(7);
  const [head, tail = ''] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = ip.includes('::') ? [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right] : left;
  return `${groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(':')}::/64`;
}

function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

function hashToken(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function sameHash(a: string, b: string): boolean {
  return a.length === b.length && timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

function parseToken(token: string, prefix: string): { id: string; secret: string } | undefined {
  if (!token.startsWith(prefix)) return undefined;

  const rest = token.slice(prefix.length);
  const dot = rest.indexOf('.');
  if (dot !== 36 || dot === rest.length - 1) return undefined;
  return { id: rest.slice(0, dot), secret: rest.slice(dot + 1) };
}

function pkceMatches(verifier: string | undefined, challenge: string): boolean {
  if (!verifier || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;

  const computed = createHash('sha256').update(verifier).digest('base64url');
  return computed.length === challenge.length && timingSafeEqual(Buffer.from(computed), Buffer.from(challenge));
}

function isMcpResource(resource: string): boolean {
  const url = safeUrl(resource);
  return url?.pathname.replace(/\/+$/, '') === MCP_RESOURCE_PATH;
}

function cleanName(name: string | undefined): string {
  return (name ?? '')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim()
    .slice(0, 100);
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
}

function safeUrl(value: string): URL | undefined {
  try {
    return new URL(value);
  } catch {
    return undefined;
  }
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '[::1]' || /^127(\.\d{1,3}){3}$/.test(hostname);
}

function allowedRedirectUri(uri: string): boolean {
  const url = safeUrl(uri);
  if (!url || url.hash) return false;
  if (url.protocol === 'https:') return true;
  if (url.protocol === 'http:') return isLoopbackHost(url.hostname);
  return !BLOCKED_SCHEMES.has(url.protocol);
}

function resolveRedirect(client: DBOAuthClient, requested: string | undefined): string | undefined {
  if (requested === undefined) return client.redirect_uris.length === 1 ? client.redirect_uris[0] : undefined;
  return client.redirect_uris.some((uri) => uri === requested || sameLoopbackRedirect(uri, requested)) ? requested : undefined;
}

function sameLoopbackRedirect(registered: string, requested: string): boolean {
  const a = safeUrl(registered);
  const b = safeUrl(requested);
  if (a?.protocol !== 'http:' || b?.protocol !== 'http:' || !isLoopbackHost(a.hostname)) return false;
  return a.hostname === b.hostname && a.pathname === b.pathname && a.search === b.search;
}

function redirectTarget(uri: string): OAuthRedirectTarget {
  const url = safeUrl(uri);
  if (!url) return { host: uri, local: false };
  if (url.protocol === 'http:' || url.protocol === 'https:') return { host: url.host, local: isLoopbackHost(url.hostname) };
  return { host: `${url.protocol}//${url.host}`, local: true };
}

function withParams(uri: string, params: Record<string, string | undefined>): string {
  const url = new URL(uri);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, value);
  }
  return url.toString();
}
