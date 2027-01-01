import { isLanClientAddress } from '@camera.ui/common/network';
import jwt from 'jsonwebtoken';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import { Access } from '../../access/access.js';
import { accessOf } from '../../access/grants.js';
import { inject } from '../../container.js';
import { DEFAULT_MASTER_PASSWORD } from '../../services/config/constants.js';
import { addressList, listsAddress } from '../../utils/trusted-addresses.js';
import { streamTokenMatches } from '../../utils/utils.js';
import { AuthService } from '../services/auth.service.js';
import { MCP_RESOURCE_PATH, OAuthService, requestIssuer } from '../services/oauth.service.js';
import { UsersService } from '../services/users.service.js';
import { API_TOKEN_PREFIX, OAUTH_ACCESS_PREFIX, OAUTH_SCOPE, PUSH_TOKEN_PREFIX } from '../types/index.js';
import { AttemptLimiter, clientNetwork } from '../utils/attempt-limiter.js';
import { isInternalCall } from '../utils/internal-call.js';
import { isManagedDevice } from '../utils/managed-device.js';
import { mustSetPassword } from '../utils/utils.js';

import type { FastifyReply, FastifyRequest } from 'fastify';
import type { DBUser } from '../database/types.js';
import type { AuthLoginRequest, AuthNewLoginRequest, CamerasStreamRequest, JwtTokenDecoded, TwoFactorPendingResponse } from '../types/index.js';

const FIRST_LOGIN_ALLOWED_ROUTES: ReadonlySet<string> = new Set([
  'GET /api',
  'GET /api/',
  'GET /api/auth/check',
  'GET /api/auth/me',
  'GET /api/plugins/setup',
  'GET /api/plugins/search',
  'GET /api/plugins/progress',
  'GET /api/plugins/:pluginname/logo',
  'GET /api/plugins/@:scope/:pluginname/logo',
  'GET /api/plugins/:pluginname/readme',
  'GET /api/plugins/@:scope/:pluginname/readme',
  'GET /api/plugins/:pluginname/compat',
  'GET /api/plugins/@:scope/:pluginname/compat',
  'POST /api/backup/restore',
  'DELETE /api/backup/restore',
  'POST /api/backup/restore/confirm',
  'POST /api/backup/restore/uploads',
  'GET /api/backup/restore/uploads/:id',
  'PATCH /api/backup/restore/uploads/:id',
  'POST /api/backup/restore/uploads/:id/complete',
  'DELETE /api/backup/restore/uploads/:id',
  'POST /api/backup/restore/move',
  'GET /api/backup/restore/move',
  'DELETE /api/backup/restore/move',
]);

const LOGIN_FAILURE_WINDOW_MS = 15 * 60_000;
const LOGIN_MAX_FAILURES = 10;
const LOGIN_MAX_USER_FAILURES = 100;
const LOGIN_MAX_NETWORK_FAILURES = 30;
const UNKNOWN_USER_PASSWORD = '$';
const LOCAL_NETWORKS = addressList([
  '127.0.0.0/8',
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
  '169.254.0.0/16',
  '100.64.0.0/10',
  '::1/128',
  'fc00::/7',
  'fe80::/10',
]);
const REMOTE_DEFAULT_LOGIN = 'Sign in from your local network to set your own password first.';

const loginFailures = new AttemptLimiter(LOGIN_FAILURE_WINDOW_MS, LOGIN_MAX_FAILURES);
const userFailures = new AttemptLimiter(LOGIN_FAILURE_WINDOW_MS, LOGIN_MAX_USER_FAILURES);
const networkFailures = new AttemptLimiter(LOGIN_FAILURE_WINDOW_MS, LOGIN_MAX_NETWORK_FAILURES);

export function hashPassword(salt: string, password: string): string {
  return createHmac('sha512', salt).update(password).digest('base64');
}

export function storedPassword(password: string): string {
  const salt = randomBytes(16).toString('base64');
  return `${salt}$${hashPassword(salt, password)}`;
}

export function verifyLogin(username: string, password: string, ip: string): DBUser | 'limited' | undefined {
  const name = createHash('sha256').update(username).digest('base64url');
  const key = `${name}:${clientNetwork(ip)}`;
  const network = clientNetwork(ip, 3);
  if (loginFailures.isLimited(key) || userFailures.isLimited(name) || networkFailures.isLimited(network)) return 'limited';

  const user = new UsersService().findByName(username);
  const [salt, expected] = (user?.password ?? UNKNOWN_USER_PASSWORD).split('$');
  const hash = Buffer.from(hashPassword(salt, password));
  const wanted = Buffer.from(expected);

  if (!user || hash.length !== wanted.length || !timingSafeEqual(hash, wanted)) {
    loginFailures.recordFailure(key);
    userFailures.recordFailure(name);
    networkFailures.recordFailure(network);
    return undefined;
  }

  loginFailures.clear(key);
  return user;
}

export function isLocalRequest(req: FastifyRequest): boolean {
  const ip = req.ip.startsWith('::ffff:') ? req.ip.slice(7) : req.ip;
  return listsAddress(LOCAL_NETWORKS, ip) || isLanClientAddress(req.ip, req.socket.localAddress);
}

export function remoteDefaultLogin(password: string, req: FastifyRequest): string | undefined {
  return password !== DEFAULT_MASTER_PASSWORD || isLocalRequest(req) ? undefined : REMOTE_DEFAULT_LOGIN;
}

export function currentPasswordRefusal(req: FastifyRequest<AuthLoginRequest>, currentPassword: string | undefined): { statusCode: number; message: string } | undefined {
  // behind Home Assistant or a proxy the account never typed a password
  if (isManagedDevice(req.locals.jwt?.device_id)) return undefined;
  if (!currentPassword) return { statusCode: 403, message: 'Current password is required' };

  const verified = verifyLogin(req.locals.user!.username, currentPassword, req.ip);
  if (verified === 'limited') return { statusCode: 429, message: 'Too many attempts. Try again later.' };
  if (!verified) return { statusCode: 403, message: 'Current password is wrong' };
  return undefined;
}

export async function isPasswordAndUserMatch(req: FastifyRequest<AuthNewLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
  const configService = inject('configService');
  req.locals = { access: Access.NONE };

  const user = verifyLogin(req.body.username, req.body.password, req.ip);

  if (user === 'limited') {
    return reply.code(429).send({
      statusCode: 429,
      message: 'Too many attempts. Try again later.',
    });
  }

  if (!user) {
    return reply.code(401).send({
      statusCode: 401,
      message: 'Invalid username or password',
    });
  }

  const remote = remoteDefaultLogin(req.body.password, req);
  if (remote) {
    return reply.code(403).send({ statusCode: 403, message: remote });
  }

  if (user.twoFactor?.enabled) {
    const tempToken = jwt.sign(
      {
        _id: user._id,
        purpose: '2fa_pending',
        kind: req.body.kind,
        persistent: req.body.persistent,
        device: req.body.device,
      },
      configService.SECRETS.jwt2faKey,
      { expiresIn: '5m' },
    );
    const response: TwoFactorPendingResponse = {
      requires2fa: true,
      tempToken,
    };
    return reply.code(200).send(response);
  }

  req.locals.user = user;
  return {} as FastifyReply;
}

export async function validJWTIfSent(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
  req.locals = { access: Access.NONE };
  return req.headers.authorization?.startsWith('Bearer ') ? validJWTNeeded(req, reply) : ({} as FastifyReply);
}

export async function validJWTNeeded(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
  const configService = inject('configService');
  const authService = new AuthService();
  const userService = new UsersService();

  req.locals = { access: Access.NONE };

  const authHeader = req.headers.authorization ?? (req.query.token ? `Bearer ${req.query.token}` : undefined);
  if (!authHeader) {
    return unauthorized(req, reply, 'Unauthorized');
  }

  const authorization = authHeader.split(/\s+/);
  if (authorization[0] !== 'Bearer' || !authorization[1]) {
    return unauthorized(req, reply, 'Unauthorized');
  }

  const accessToken = authorization[1];

  if (accessToken.startsWith(OAUTH_ACCESS_PREFIX)) {
    const allowed = req.headers.authorization !== undefined && (req.routeOptions.config.oauthResource === true || isInternalCall(req));
    const grant = allowed ? new OAuthService().verifyAccessToken(accessToken, req.ip) : undefined;
    if (!grant) {
      return unauthorized(req, reply, 'Token expired or revoked', 'invalid_token');
    }

    const user = userService.findById(grant.user_id);
    if (!user) {
      return reply.code(403).send({ statusCode: 403, message: 'User is not in database' });
    }

    req.locals = { user, authKind: 'oauth', access: accessOf(user) };
    return {} as FastifyReply;
  }

  if (accessToken.startsWith(API_TOKEN_PREFIX)) {
    const dbToken = authService.findByAccessToken(accessToken);
    if (dbToken?.type !== 'api') {
      return unauthorized(req, reply, 'Token revoked');
    }

    const user = userService.findById(dbToken.user_id);
    if (!user) {
      return reply.code(403).send({ statusCode: 403, message: 'User is not in database' });
    }

    req.locals = { user, authKind: 'api', token: dbToken, access: accessOf(user, dbToken) };
    authService.bumpLastSeen(dbToken.id, req.ip);

    return {} as FastifyReply;
  }

  if (accessToken.startsWith(PUSH_TOKEN_PREFIX)) {
    const allowed = req.headers.authorization !== undefined && req.routeOptions.config.pushToken === true;
    const dbToken = allowed ? authService.findPushToken(accessToken) : undefined;
    const user = dbToken && userService.findById(dbToken.user_id);
    if (!user) {
      return unauthorized(req, reply, 'Token revoked');
    }

    req.locals = { user, authKind: 'push', token: dbToken, access: accessOf(user, dbToken) };
    return {} as FastifyReply;
  }

  let decoded: JwtTokenDecoded;
  try {
    decoded = jwt.verify(accessToken, configService.SECRETS.jwtAccessKey) as JwtTokenDecoded;
  } catch (error: any) {
    const expired = error?.name === 'TokenExpiredError';
    return unauthorized(req, reply, expired ? 'Token expired' : 'Unauthorized');
  }

  const dbToken = authService.resolveAccessToken(accessToken)?.token;
  if (!dbToken) {
    return unauthorized(req, reply, 'Token revoked');
  }

  const user = userService.findById(decoded._id);
  if (!user) {
    return reply.code(403).send({ statusCode: 403, message: 'User is not in database' });
  }

  req.locals = { user, jwt: decoded, authKind: 'session', token: dbToken, access: accessOf(user, dbToken) };

  if (mustSetPassword(user, dbToken)) {
    const routeUrl = req.routeOptions?.url;
    const params = req.params as Record<string, string | undefined>;
    const isOwnUserRoute = routeUrl === '/api/users/:username' && params.username === user.username;
    const isGloballyAllowed = routeUrl ? FIRST_LOGIN_ALLOWED_ROUTES.has(`${req.method} ${routeUrl}`) : false;
    const allowed = isGloballyAllowed || ((req.method === 'PATCH' || req.method === 'GET') && isOwnUserRoute);
    if (!allowed) {
      return reply.code(403).send({ statusCode: 403, message: 'Password change required before first use' });
    }
  }

  authService.bumpLastSeen(dbToken.id, req.ip);

  return {} as FastifyReply;
}

function unauthorized(req: FastifyRequest, reply: FastifyReply, message: string, error?: string): FastifyReply {
  if (req.routeOptions.config.oauthResource) {
    const metadata = `${requestIssuer(req)}/.well-known/oauth-protected-resource${MCP_RESOURCE_PATH}`;
    reply.header('www-authenticate', `Bearer resource_metadata="${metadata}", scope="${OAUTH_SCOPE}"${error ? `, error="${error}"` : ''}`);
  }
  return reply.code(401).send({ statusCode: 401, message });
}

export async function validStreamTokenNeeded(req: FastifyRequest<CamerasStreamRequest>, reply: FastifyReply): Promise<FastifyReply> {
  const configService = inject('configService');

  if (!streamTokenMatches(req.query.token, configService.STREAM_URL_TOKEN)) {
    return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
  }

  return {} as FastifyReply;
}
