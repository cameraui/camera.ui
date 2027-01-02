import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthLoginRequest } from '../types/index.js';

export async function onlyMasterCanDoThisAction(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
  if (req.locals.user?.role !== 'master' || !req.locals.access.full) {
    return reply.code(403).send({
      statusCode: 403,
      message: 'Forbidden',
    });
  }

  return {} as FastifyReply;
}

export async function notOnSharedAccount(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply | undefined> {
  if (!req.locals.user?.shared) return undefined;
  return reply.code(403).send({
    statusCode: 403,
    message: 'Several people share this account, nobody can change it from the inside',
  });
}

export async function onlyTokenWithoutLimitCanDoThisAction(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
  if (req.locals.token?.limit) {
    return reply.code(403).send({
      statusCode: 403,
      message: 'This action concerns the whole account, the token is limited',
    });
  }

  return {} as FastifyReply;
}

export async function onlySessionCanDoThisAction(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
  if (req.locals.authKind !== 'session') {
    return reply.code(403).send({
      statusCode: 403,
      message: 'This action requires a logged-in session',
    });
  }

  return {} as FastifyReply;
}
