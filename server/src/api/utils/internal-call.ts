import { randomBytes, timingSafeEqual } from 'node:crypto';

import type { FastifyRequest } from 'fastify';

const INTERNAL_CALL_HEADER = 'x-cui-internal-call';
const secret = Buffer.from(randomBytes(32).toString('base64url'));

export function internalCallHeaders(): Record<string, string> {
  return { [INTERNAL_CALL_HEADER]: secret.toString() };
}

export function isInternalCall(req: FastifyRequest): boolean {
  const value = req.headers[INTERNAL_CALL_HEADER];
  if (typeof value !== 'string') return false;

  const given = Buffer.from(value);
  return given.length === secret.length && timingSafeEqual(given, secret);
}
