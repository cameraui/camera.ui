import { managesAccount } from '../../access/authority.js';
import { inject } from '../../container.js';
import { INGRESS_DEVICE_PREFIX } from '../utils/managed-device.js';
import { clientCredentials, field, OAuthService, requestIssuer } from '../services/oauth.service.js';

import type { FastifyReply, FastifyRequest } from 'fastify';
import type { OAuthAnswerInput, OAuthAppParamsInput, OAuthAuthorizeInput, OAuthRequestParamsInput } from '../schemas/oauth.schema.js';
import type { OAuthError } from '../services/oauth.service.js';
import type { AuthLoginRequest } from '../types/index.js';

const CONSENT_PAGE = '/authorize';

export class OAuthController {
  private service: OAuthService;

  constructor() {
    this.service = new OAuthService();
  }

  public protectedResource(req: FastifyRequest, reply: FastifyReply): FastifyReply {
    if (!mcpEnabled()) return mcpDisabled(reply);
    return reply.send(this.service.protectedResourceMetadata(requestIssuer(req)));
  }

  public authorizationServer(req: FastifyRequest, reply: FastifyReply): FastifyReply {
    if (!mcpEnabled()) return mcpDisabled(reply);
    return reply.send(this.service.authorizationServerMetadata(requestIssuer(req)));
  }

  public async register(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    if (!mcpEnabled()) return mcpDisabled(reply);

    const result = await this.service.register(req.body, req.ip);
    if ('error' in result) return sendError(reply, result);
    return reply.code(201).header('cache-control', 'no-store').send(result);
  }

  public authorize(req: FastifyRequest<{ Querystring: OAuthAuthorizeInput }>, reply: FastifyReply): FastifyReply {
    if (!mcpEnabled()) return reply.redirect(`${CONSENT_PAGE}?error=mcp_disabled`);

    const outcome = this.service.authorize(req.query, requestIssuer(req));
    if ('request' in outcome) return reply.redirect(`${CONSENT_PAGE}?request=${encodeURIComponent(outcome.request)}`);
    return reply.redirect(`${CONSENT_PAGE}?error=${outcome.failure}`);
  }

  public async token(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    reply.header('cache-control', 'no-store').header('pragma', 'no-cache');
    if (!mcpEnabled()) return mcpDisabled(reply);

    const body = formBody(req.body);
    const result = await this.service.token(body, clientCredentials(req, body), req.ip);
    if ('error' in result) return sendError(reply, result, req);
    return reply.send(result);
  }

  public async revoke(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    if (!mcpEnabled()) return mcpDisabled(reply);

    const body = formBody(req.body);
    const error = await this.service.revoke(field(body, 'token'), clientCredentials(req, body));
    if (error) return sendError(reply, error, req);
    return reply.code(200).send();
  }

  public consentRequest(req: FastifyRequest<AuthLoginRequest & { Params: OAuthRequestParamsInput }>, reply: FastifyReply): FastifyReply {
    const settings = inject('assistantManager').settings();
    const request = settings.mcpEnabled ? this.service.consentRequest(req.params.id, settings.mcpWrites) : undefined;
    if (!request) return reply.code(404).send({ statusCode: 404, message: 'The request expired' });
    return reply.send(request);
  }

  public async answer(req: FastifyRequest<AuthLoginRequest & { Params: OAuthRequestParamsInput; Body: OAuthAnswerInput }>, reply: FastifyReply): Promise<FastifyReply> {
    const user = req.locals.user!;

    if (user.role !== 'master' && req.locals.jwt?.device_id?.startsWith(INGRESS_DEVICE_PREFIX)) {
      return reply.code(403).send({ statusCode: 403, message: 'Forbidden: the Home Assistant panel can not connect apps for this account' });
    }

    const redirect = mcpEnabled() ? await this.service.answer(req.params.id, user._id, req.body.approve) : undefined;
    if (!redirect) return reply.code(404).send({ statusCode: 404, message: 'The request expired' });
    return reply.send({ redirect });
  }

  public listApps(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    return reply.send(this.service.listApps(req.locals.user!._id));
  }

  public listAllApps(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    return reply.send(this.service.listAllApps((userId) => managesAccount(req.locals.access, userId)));
  }

  public async removeApp(req: FastifyRequest<AuthLoginRequest & { Params: OAuthAppParamsInput }>, reply: FastifyReply): Promise<FastifyReply> {
    const { access, user } = req.locals;
    const removed = await this.service.removeApp(req.params.id, (userId) => userId === user!._id || (access.can('users:write') && managesAccount(access, userId)));
    if (!removed) return reply.code(404).send({ statusCode: 404, message: 'App not found' });
    return reply.code(204).send();
  }
}

function mcpEnabled(): boolean {
  return inject('assistantManager').settings().mcpEnabled;
}

function mcpDisabled(reply: FastifyReply): FastifyReply {
  return reply.code(404).send({ statusCode: 404, message: 'MCP is disabled' });
}

function formBody(body: unknown): Record<string, unknown> {
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

function sendError(reply: FastifyReply, { error, error_description, status }: OAuthError, req?: FastifyRequest): FastifyReply {
  if (status === 401 && req?.headers.authorization?.startsWith('Basic')) reply.header('www-authenticate', 'Basic realm="camera.ui"');
  return reply.code(status).send({ error, error_description });
}
