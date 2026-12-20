import { createHash } from 'node:crypto';

import type { X509Certificate } from 'node:crypto';

const PIN_LENGTH = 16;

export function caPin(ca: X509Certificate): string {
  return createHash('sha256').update(ca.raw).digest('base64url').slice(0, PIN_LENGTH);
}

export function splitPairingCode(code: string): { secret: string; pin?: string } {
  const [secret, pin] = code.split('.');
  return { secret, pin };
}
