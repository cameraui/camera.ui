import jwt from 'jsonwebtoken';

import { Access } from '../../access/access.js';
import { managesAccount } from '../../access/authority.js';
import { accessOf } from '../../access/grants.js';
import { inject } from '../../container.js';
import { isExpiredToken } from '../database/tokenSweep.js';
import { currentPasswordRefusal, remoteDefaultLogin, verifyLogin } from '../middlewares/authValidation.middleware.js';
import { AuthService, tokenHint } from '../services/auth.service.js';
import { ServerService } from '../services/server.service.js';
import { TwoFactorService } from '../services/twoFactor.service.js';
import { UsersService } from '../services/users.service.js';
import { TOKEN_LIFETIME } from '../types/index.js';
import { INGRESS_DEVICE_PREFIX, isManagedDevice } from '../utils/managed-device.js';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ConfigService } from '../../services/config/index.js';
import type { DBUser } from '../database/types.js';
import type { LoginUserInput } from '../schemas/users.schema.js';
import type {
  ApiTokenCreatedResponse,
  ApiTokenCreateRequest,
  PushTokenRequest,
  ApiTokenInfo,
  Auth2FADisableRequest,
  Auth2FAEnableRequest,
  Auth2FARegenerateBackupCodesRequest,
  Auth2FASetupRequest,
  Auth2FAVerifyRequest,
  AuthLoginRequest,
  AuthNewLoginRequest,
  AuthOAuthTokenRequest,
  AuthParamsRequest,
  AuthRefreshRequest,
  ClientKind,
  DBToken,
  JwtPayload,
  JwtTokenResponse,
  PaginationRequest,
  SessionInfo,
  SessionResponse,
  TwoFactorBackupCodesResponse,
  TwoFactorSetupResponse,
  TwoFactorStatusResponse,
  UserData,
} from '../types/index.js';

const MAX_SESSIONS_PER_USER = 100;

export class AuthController {
  private configService: ConfigService;
  private service: AuthService;
  private userService: UsersService;
  private twoFactorService: TwoFactorService;
  private serverService: ServerService;

  constructor(_app: FastifyInstance) {
    this.configService = inject('configService');
    this.service = new AuthService();
    this.userService = new UsersService();
    this.twoFactorService = new TwoFactorService();
    this.serverService = new ServerService();
  }

  public check(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    try {
      const sessionStatus: SessionResponse = {
        status: 'OK',
        ...this.getAddresses(),
      };

      return reply.code(200).send(sessionStatus);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public me(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    try {
      const user = req.locals.user!;
      const previewed = this.previewedUser(req);
      return reply.code(200).send({
        _id: user._id,
        username: user.username,
        avatar: user.avatar,
        role: user.role,
        firstLogin: user.firstLogin,
        shared: !!(previewed ?? user).shared,
        language: user.preferences.language ?? 'auto',
        navLayout: user.preferences.navLayout ?? null,
        access: req.locals.access.view(),
        previewOf: previewed?.username,
      });
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async startPreview(req: FastifyRequest<AuthLoginRequest & { Body: { username: string } }>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { access, user: own, token } = req.locals;
      const user = this.userService.findByName(req.body.username);
      if (!user) return reply.code(404).send({ statusCode: 404, message: 'User not exists' });
      if (user._id === own!._id || token!.preview || !managesAccount(access, user._id)) return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });

      await this.service.setPreview(token!.id, user._id);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async endPreview(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      await this.service.setPreview(req.locals.token!.id, undefined);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public list(req: FastifyRequest<AuthLoginRequest & PaginationRequest>, reply: FastifyReply): FastifyReply | SessionInfo[] {
    try {
      const { user, token: own } = req.locals;
      const { shared } = this.previewedUser(req) ?? user!;
      const tokens = this.service.listSessionsByUserId(user!._id).filter((token) => !shared || token.id === own?.id);
      return this.toSessionInfos(tokens, req);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public listAll(req: FastifyRequest<AuthLoginRequest & PaginationRequest>, reply: FastifyReply): FastifyReply | SessionInfo[] {
    try {
      const tokens = this.service.listTokens().filter((t) => t.type !== 'api' && managesAccount(req.locals.access, t.user_id));
      return this.toSessionInfos(tokens, req);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async login(req: FastifyRequest<AuthNewLoginRequest>, reply: FastifyReply): Promise<FastifyReply | void> {
    try {
      const user = req.locals.user!;
      const body = req.body;

      const userData = await this.issueSession(user, body, req);
      return reply.code(201).send(userData);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async oauthToken(req: FastifyRequest<AuthOAuthTokenRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const user = verifyLogin(req.body.username, req.body.password, req.ip);
      if (user === 'limited') {
        return reply.code(429).send({ error: 'invalid_grant', error_description: 'Too many attempts. Try again later.' });
      }
      if (!user) {
        return reply.code(400).send({ error: 'invalid_grant', error_description: 'Invalid username or password' });
      }
      const remote = remoteDefaultLogin(req.body.password, req);
      if (remote) {
        return reply.code(400).send({ error: 'invalid_grant', error_description: remote });
      }

      if (user.twoFactor?.enabled) {
        return reply.code(400).send({
          error: 'invalid_grant',
          error_description: '2FA is enabled for this account!',
        });
      }

      const userData = await this.issueSession(
        user,
        {
          username: user.username,
          password: '',
          kind: 'web',
          persistent: false,
          device: { id: 'swagger-ui', name: 'Swagger UI' },
        },
        req,
      );

      return reply.code(200).send({
        access_token: userData.access_token,
        token_type: 'Bearer',
        expires_in: TOKEN_LIFETIME.ACCESS_SECONDS,
      });
    } catch (error: any) {
      return reply.code(500).send({ error: 'server_error', error_description: error.message });
    }
  }

  public async logout(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const authorization = req.headers.authorization?.split(/\s+/);
      const accessToken = authorization?.[0] === 'Bearer' ? authorization[1] : undefined;

      const token = accessToken ? this.service.findByAccessToken(accessToken) : undefined;
      const user = token && this.userService.findById(token.user_id);
      if (token && !(user?.shared && token.type === 'api')) {
        req.locals = { access: Access.NONE, user, token };
        await this.service.revoke([token]);
      }

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async logoutByToken(req: FastifyRequest<AuthLoginRequest & AuthParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const requester = req.locals.user!;
      const targetId = req.params.id;
      if (!targetId) {
        return reply.code(400).send({ statusCode: 400, message: 'Missing token id' });
      }

      const target = this.service.findById(targetId);
      const hidden = requester.shared && target?.user_id === requester._id && (target.id !== req.locals.token?.id || target.type === 'api');
      if (!target || hidden) {
        return reply.code(404).send({ statusCode: 404, message: 'Token not found' });
      }

      if (target.user_id !== requester._id && !(req.locals.access.can('users:write') && managesAccount(req.locals.access, target.user_id))) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }

      await this.service.revoke([target]);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async logoutOthers(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const requester = req.locals.user!;
      const authorization = req.headers.authorization?.split(/\s+/);
      const currentAccessToken = authorization?.[0] === 'Bearer' ? authorization[1] : undefined;
      const current = currentAccessToken ? this.service.findByAccessToken(currentAccessToken) : undefined;

      const tokens = this.service.listSessionsByUserId(requester._id).filter((t) => t.id !== current?.id && !isManagedDevice(t.device.id));
      await this.service.revoke(tokens);

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async logoutAll(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const requester = req.locals.user!;
      const userIds = req.locals.access.full ? [...this.userService.list().map((u) => u._id), ...this.service.listTokens().map((t) => t.user_id)] : [requester._id];
      await this.service.revokeUsers(userIds);

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async refresh(req: FastifyRequest<AuthRefreshRequest>, reply: FastifyReply): Promise<FastifyReply> {
    if (!req.body.refresh_token) {
      return reply.code(403).send({ statusCode: 403, message: 'Refresh token is required' });
    }

    try {
      const resolved = this.service.resolveRefreshToken(req.body.refresh_token);

      if (!resolved) {
        return reply.code(401).send({ statusCode: 401, message: 'Invalid refresh token' });
      }
      const oldToken = resolved.token;

      if (oldToken.refresh_token_expires_at < Date.now()) {
        await this.service.invalidateById(oldToken.id);
        return reply.code(401).send({ statusCode: 401, message: 'Refresh token expired' });
      }

      const user = this.userService.findById(oldToken.user_id);
      if (!user) {
        await this.service.invalidateById(oldToken.id);
        return reply.code(401).send({ statusCode: 401, message: 'User not found' });
      }

      if (resolved.via === 'previous' && this.service.withinRotationGrace(oldToken)) {
        const pair = this.service.gracePair(oldToken, req.body.refresh_token);
        if (!pair) return reply.code(401).send({ statusCode: 401, message: 'Invalid refresh token' });
        const response: JwtTokenResponse = {
          ...pair,
          access_token_expires_at: oldToken.access_token_expires_at ?? Date.now() + TOKEN_LIFETIME.ACCESS_SECONDS * 1000,
          refresh_token_expires_at: oldToken.refresh_token_expires_at,
        };
        return reply.code(200).send(response);
      }

      const newAccessToken = this.signAccessToken(user, oldToken.device.id);
      const rotated = await this.service.rotate(oldToken, newAccessToken, req.body.refresh_token);
      if (!rotated) {
        return reply.code(401).send({ statusCode: 401, message: 'Invalid refresh token' });
      }

      const response: JwtTokenResponse = {
        ...rotated.pair,
        access_token_expires_at: rotated.token.access_token_expires_at ?? Date.now() + TOKEN_LIFETIME.ACCESS_SECONDS * 1000,
        refresh_token_expires_at: rotated.token.refresh_token_expires_at,
      };

      return reply.code(200).send(response);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public twoFactorStatus(req: FastifyRequest, reply: FastifyReply): FastifyReply {
    try {
      const user = req.locals.user!;
      const status: TwoFactorStatusResponse = {
        enabled: user.twoFactor?.enabled ?? false,
        verifiedAt: user.twoFactor?.verifiedAt,
        backupCodesCount: user.twoFactor?.backupCodes?.length,
      };
      return reply.code(200).send(status);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async setup2FA(req: FastifyRequest<AuthLoginRequest & Auth2FASetupRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const user = req.locals.user!;

      if (user.twoFactor?.enabled) {
        return reply.code(400).send({
          statusCode: 400,
          message: '2FA already enabled',
        });
      }

      const refusal = currentPasswordRefusal(req, req.body.currentPassword);
      if (refusal) return reply.code(refusal.statusCode).send(refusal);

      const secret = this.twoFactorService.generateSecret();

      await this.userService.patchUser(user.username, {
        twoFactor: {
          enabled: false,
          secret: this.twoFactorService.encryptSecret(secret),
        },
      });

      const response: TwoFactorSetupResponse = { secret };
      return reply.code(200).send(response);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async enable2FA(req: FastifyRequest<AuthLoginRequest & Auth2FAEnableRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const user = req.locals.user!;

      if (!user.twoFactor?.secret) {
        return reply.code(400).send({
          statusCode: 400,
          message: 'Setup 2FA first',
        });
      }

      if (user.twoFactor.enabled) {
        return reply.code(400).send({
          statusCode: 400,
          message: '2FA already enabled',
        });
      }

      const secret = this.twoFactorService.decryptSecret(user.twoFactor.secret);
      const refusal = this.codeRefusal(user._id, () => this.twoFactorService.verifyToken(req.body.code, secret, user._id));
      if (refusal) return reply.code(refusal.statusCode).send(refusal);

      const backupCodes = this.twoFactorService.generateBackupCodes();
      const hashedBackupCodes = backupCodes.map((code) => this.twoFactorService.hashBackupCode(code));

      await this.userService.patchUser(user.username, {
        twoFactor: {
          enabled: true,
          secret: user.twoFactor.secret,
          backupCodes: hashedBackupCodes,
          verifiedAt: new Date(),
        },
      });

      const response: TwoFactorBackupCodesResponse = { backupCodes };
      return reply.code(200).send(response);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async disable2FA(req: FastifyRequest<AuthLoginRequest & Auth2FADisableRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const user = req.locals.user!;

      if (!user.twoFactor?.enabled) {
        return reply.code(400).send({
          statusCode: 400,
          message: '2FA not enabled',
        });
      }

      const passwordRefusal = currentPasswordRefusal(req, req.body.currentPassword);
      if (passwordRefusal) return reply.code(passwordRefusal.statusCode).send(passwordRefusal);

      const secret = this.twoFactorService.decryptSecret(user.twoFactor.secret!);
      const backupCodes = user.twoFactor.backupCodes;
      const refusal = this.codeRefusal(
        user._id,
        () =>
          this.twoFactorService.verifyToken(req.body.code, secret, user._id) ||
          (!!backupCodes && this.twoFactorService.verifyBackupCode(req.body.code, backupCodes) !== -1),
      );
      if (refusal) return reply.code(refusal.statusCode).send(refusal);

      await this.userService.patchUser(user.username, {
        twoFactor: {
          enabled: false,
          secret: undefined,
          backupCodes: undefined,
          verifiedAt: undefined,
        },
      });

      return reply.code(200).send({ message: '2FA disabled' });
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async regenerateBackupCodes(req: FastifyRequest<AuthLoginRequest & Auth2FARegenerateBackupCodesRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const user = req.locals.user!;

      if (!user.twoFactor?.enabled) {
        return reply.code(400).send({
          statusCode: 400,
          message: '2FA not enabled',
        });
      }

      const passwordRefusal = currentPasswordRefusal(req, req.body.currentPassword);
      if (passwordRefusal) return reply.code(passwordRefusal.statusCode).send(passwordRefusal);

      const secret = this.twoFactorService.decryptSecret(user.twoFactor.secret!);
      const refusal = this.codeRefusal(user._id, () => this.twoFactorService.verifyToken(req.body.code, secret, user._id));
      if (refusal) return reply.code(refusal.statusCode).send(refusal);

      const backupCodes = this.twoFactorService.generateBackupCodes();
      const hashedBackupCodes = backupCodes.map((code) => this.twoFactorService.hashBackupCode(code));

      await this.userService.patchUser(user.username, {
        twoFactor: {
          ...user.twoFactor,
          backupCodes: hashedBackupCodes,
        },
      });

      const response: TwoFactorBackupCodesResponse = { backupCodes };
      return reply.code(200).send(response);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async verify2FA(req: FastifyRequest<Auth2FAVerifyRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      interface TempTokenPayload {
        _id: string;
        purpose: string;
        kind: ClientKind;
        persistent: boolean;
        device: { id: string; name: string };
      }
      let decoded: TempTokenPayload;
      try {
        decoded = jwt.verify(req.body.tempToken, this.configService.SECRETS.jwt2faKey) as TempTokenPayload;
      } catch {
        return reply.code(401).send({
          statusCode: 401,
          message: 'Invalid or expired token',
        });
      }

      if (decoded.purpose !== '2fa_pending') {
        return reply.code(401).send({
          statusCode: 401,
          message: 'Invalid token',
        });
      }

      const user = this.userService.findById(decoded._id);
      if (!user?.twoFactor?.enabled) {
        return reply.code(401).send({
          statusCode: 401,
          message: 'Invalid request',
        });
      }

      req.locals = { access: Access.NONE, audit: { targets: [{ type: 'user', id: user._id, name: user.username }], cameras: [], fields: [] } };

      const rateLimit = this.twoFactorService.checkRateLimit(user._id);
      if (!rateLimit.allowed) {
        return reply.code(429).send({
          statusCode: 429,
          message: 'Too many attempts. Try again later.',
        });
      }

      const secret = this.twoFactorService.decryptSecret(user.twoFactor.secret!);
      let isValid = this.twoFactorService.verifyToken(req.body.code, secret, user._id);

      if (!isValid && user.twoFactor.backupCodes) {
        const backupIndex = this.twoFactorService.verifyBackupCode(req.body.code, user.twoFactor.backupCodes);
        if (backupIndex !== -1) {
          isValid = true;
          const newBackupCodes = [...user.twoFactor.backupCodes];
          newBackupCodes.splice(backupIndex, 1);
          await this.userService.patchUser(user.username, {
            twoFactor: { ...user.twoFactor, backupCodes: newBackupCodes },
          });
        }
      }

      if (!isValid) {
        this.twoFactorService.recordVerifyAttempt(user._id);
        return reply.code(401).send({
          statusCode: 401,
          message: 'Invalid code',
          remainingAttempts: rateLimit.remainingAttempts - 1,
        });
      }

      this.twoFactorService.resetVerifyAttempts(user._id);

      const userData = await this.issueSession(
        user,
        {
          username: user.username,
          password: '',
          kind: decoded.kind,
          persistent: decoded.persistent,
          device: decoded.device,
        },
        req,
      );
      return reply.code(201).send(userData);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public listApiTokens(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply | ApiTokenInfo[] {
    try {
      const user = req.locals.user!;
      return this.service
        .listApiTokensByUserId(user._id)
        .map((t) => this.toApiTokenInfo(t))
        .sort((a, b) => b.created_at - a.created_at);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async createApiToken(req: FastifyRequest<AuthLoginRequest & ApiTokenCreateRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const user = req.locals.user!;
      const { name, limit } = req.body;

      // a token of its own would keep a panel viewer in after Home Assistant removed the user
      if (user.role !== 'master' && req.locals.jwt?.device_id?.startsWith(INGRESS_DEVICE_PREFIX)) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden: the Home Assistant panel can not create API tokens for this account' });
      }

      const duplicate = this.service.listApiTokensByUserId(user._id).some((t) => t.name === name);
      if (duplicate) {
        return reply.code(409).send({ statusCode: 409, message: 'A token with this name already exists' });
      }

      const token = this.service.createApiToken({ userId: user._id, name, limit, ip: req.ip });
      await this.service.insert(token);

      const response: ApiTokenCreatedResponse = {
        ...this.toApiTokenInfo(token),
        token: token.access_token,
      };
      return reply.code(201).send(response);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async ensurePushToken(req: FastifyRequest<AuthLoginRequest & PushTokenRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const token = await this.service.ensurePushToken(req.locals.token!, req.body.current, req.ip);
      return reply.code(200).send({ token });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async deleteApiToken(req: FastifyRequest<AuthLoginRequest & AuthParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const requester = req.locals.user!;
      const target = this.service.findById(req.params.id);

      if (target?.type !== 'api' || target.scope) {
        return reply.code(404).send({ statusCode: 404, message: 'Token not found' });
      }

      if (target.user_id !== requester._id && !(req.locals.access.can('users:write') && managesAccount(req.locals.access, target.user_id))) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }

      await this.service.revoke([target]);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  private toApiTokenInfo(token: DBToken): ApiTokenInfo {
    return {
      id: token.id,
      name: token.name ?? '',
      token_hint: token.token_hint ?? tokenHint(token.access_token),
      limit: token.limit,
      created_at: token.device.created_at,
      last_seen_at: token.device.last_seen_at,
    };
  }

  private toSessionInfos(tokens: DBToken[], req: FastifyRequest): SessionInfo[] {
    const authorization = req.headers.authorization?.split(/\s+/);
    const currentToken = authorization?.[0] === 'Bearer' ? authorization[1] : undefined;

    return tokens
      .filter((t) => !isExpiredToken(t))
      .map((t) => ({
        id: t.id,
        device: t.device,
        is_current: this.service.holdsAccessToken(t, currentToken),
        managed: isManagedDevice(t.device.id),
        persistent: t.persistent,
        refresh_token_expires_at: t.refresh_token_expires_at,
      }))
      .sort((a, b) => {
        if (a.is_current) return -1;
        if (b.is_current) return 1;
        return b.device.last_seen_at - a.device.last_seen_at;
      });
  }

  private previewedUser({ locals: { token } }: FastifyRequest<AuthLoginRequest>): DBUser | undefined {
    return token?.preview ? this.userService.findById(token.preview) : undefined;
  }

  private async issueSession(user: DBUser, body: LoginUserInput, req: FastifyRequest): Promise<UserData> {
    const kind: ClientKind = body.kind;
    const persistent = kind === 'web' ? body.persistent : true;
    const access_token = this.signAccessToken(user, body.device.id);

    const existing = this.service.findByDeviceId(user._id, body.device.id);
    if (existing) {
      await this.service.invalidateById(existing.id);
    }

    const token: DBToken = this.service.createToken({
      userId: user._id,
      accessToken: access_token,
      persistent,
      kind,
      deviceId: body.device.id,
      deviceName: body.device.name,
      userAgent: req.headers['user-agent'] ?? '',
      ip: req.ip,
    });

    await this.service.insert(token);
    await this.dropStaleSessions(user._id);
    req.locals = { access: Access.NONE, user, token };

    return {
      _id: user._id,
      username: user.username,
      avatar: user.avatar,
      role: user.role,
      firstLogin: user.firstLogin,
      shared: !!user.shared,
      language: user.preferences.language ?? 'auto',
      navLayout: user.preferences.navLayout ?? null,
      access: accessOf(user).view(),
      access_token: token.access_token,
      refresh_token: token.refresh_token,
      token_type: 'Bearer',
      access_token_expires_at: Date.now() + TOKEN_LIFETIME.ACCESS_SECONDS * 1000,
      refresh_token_expires_at: token.refresh_token_expires_at,
      ...this.getAddresses(),
    };
  }

  private async dropStaleSessions(userId: string): Promise<void> {
    const sessions = this.service.listSessionsByUserId(userId).filter((t) => !isManagedDevice(t.device.id));
    if (sessions.length <= MAX_SESSIONS_PER_USER) return;
    sessions.sort((a, b) => a.device.last_seen_at - b.device.last_seen_at);
    await this.service.revoke(sessions.slice(0, sessions.length - MAX_SESSIONS_PER_USER));
  }

  private codeRefusal(userId: string, valid: () => boolean): { statusCode: number; message: string } | undefined {
    if (!this.twoFactorService.checkRateLimit(userId).allowed) return { statusCode: 429, message: 'Too many attempts. Try again later.' };
    if (!valid()) {
      this.twoFactorService.recordVerifyAttempt(userId);
      return { statusCode: 400, message: 'Invalid code' };
    }
    this.twoFactorService.resetVerifyAttempts(userId);
    return undefined;
  }

  private signAccessToken(user: DBUser, deviceId: string): string {
    const payload: JwtPayload = {
      _id: user._id,
      username: user.username,
      device_id: deviceId,
    };
    return jwt.sign(payload, this.configService.SECRETS.jwtAccessKey, { expiresIn: TOKEN_LIFETIME.ACCESS_SECONDS });
  }

  private getAddresses(): { internalAddresses: string[]; externalAddresses: string[] } {
    const { internalAddresses, externalAddresses } = this.serverService.networkEndpoints();
    return { internalAddresses, externalAddresses };
  }
}
