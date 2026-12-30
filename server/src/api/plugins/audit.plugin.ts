import { isEqual } from '@camera.ui/common/utils';
import fp from 'fastify-plugin';

import { fieldsOf, plainAddress, viaToken } from '../../audit/describe.js';
import { accountTargets, camerasOf, createsNamed, stateOf, targetsOf } from '../../audit/subjects.js';
import { inject } from '../../container.js';
import { isInternalCall } from '../utils/internal-call.js';

import type { FastifyInstance, FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { AuditSubject } from '../../audit/subjects.js';
import type { AuditRecord, AuditResult } from '../../audit/types.js';

const READING = new Set(['GET', 'HEAD', 'OPTIONS']);
const SIGN_INS = new Set(['POST /api/auth/login', 'POST /api/auth/token', 'POST /api/auth/verify-2fa']);

const summaries = new Map<string, string>();

export function actionSummary(action: string): string | undefined {
  return summaries.get(action);
}

export const AuditPlugin: FastifyPluginAsync = fp(async (app: FastifyInstance) => {
  const auditLog = inject('auditLog');

  app.addHook('onRoute', ({ method, url, schema }) => {
    const summary = schema?.summary;
    if (summary) for (const one of [method].flat()) summaries.set(`${one} ${url}`, summary);
  });

  app.decorateRequest('address', undefined);
  app.addHook('onRequest', async (req) => {
    req.address = plainAddress(req.ip);
  });

  app.addHook('preHandler', async (req) => {
    if (req.locals?.user && isAudited(req)) req.locals.audit ??= subjectOf(req);
  });

  app.addHook('onResponse', async (req, reply) => {
    const record = isAudited(req) ? recordOf(req, reply.statusCode) : undefined;
    if (record) auditLog.record(record);
  });
});

function isAudited({ method, routeOptions: { config }, locals }: FastifyRequest): boolean {
  if (config.audit !== undefined) return config.audit;
  const right = locals?.right;
  return !READING.has(method) && !!right?.endsWith(':write') && right !== 'assistant:write';
}

function recordOf(req: FastifyRequest, statusCode: number): AuditRecord | undefined {
  const { user, token, right } = req.locals ?? {};
  const action = `${req.method} ${req.routeOptions.url}`;
  const done = statusCode < 400;
  if (!user) return SIGN_INS.has(action) && !done ? { ...signInFailure(req), action, result: resultOf(statusCode) } : undefined;

  const before = req.locals.audit ?? subjectOf(req);
  const created = done && !before.targets.some(({ id }) => id);
  const targets = created ? targetsOf(req) : before.targets;
  const state = done ? stateOf(targets) : undefined;
  const cameras = new Map([...camerasOf(req, targets), ...before.cameras].map((camera) => [camera.id, camera]));
  const internal = isInternalCall(req);

  return {
    user: { id: user._id, name: user.username },
    via: internal ? { kind: 'assistant' } : viaToken(token),
    ...(!internal && { address: req.address }),
    ...(right && { right }),
    action,
    ...(cameras.size && { cameras: [...cameras.values()] }),
    ...(targets.length && { targets: targets.map(withoutSecretId) }),
    ...(before.fields.length && { fields: before.fields }),
    ...(done && !isEqual(before.state, state) && { change: { before: before.state, after: state } }),
    result: resultOf(statusCode),
  };
}

function subjectOf(req: FastifyRequest): AuditSubject {
  const targets = targetsOf(req);
  const fields = req.routeOptions.url?.startsWith('/api/auth/') || createsNamed(req) ? [] : fieldsOf(req.body);
  return { targets, cameras: camerasOf(req, targets), fields, state: stateOf(targets) };
}

function signInFailure(req: FastifyRequest): Pick<AuditRecord, 'address' | 'targets'> {
  const targets = req.locals?.audit?.targets ?? accountTargets((req.body as { username?: unknown } | undefined)?.username);
  return { address: req.address, ...(targets.length && { targets }) };
}

function resultOf(statusCode: number): AuditResult {
  if (statusCode < 400) return 'done';
  return statusCode === 401 || statusCode === 403 || statusCode === 429 ? 'refused' : 'failed';
}

function withoutSecretId({ id, ...target }: NonNullable<AuditRecord['targets']>[number]) {
  return target.type === 'share' || id === undefined ? target : { id, ...target };
}
