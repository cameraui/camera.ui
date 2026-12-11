import { createCipheriv, createECDH, createHash, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign } from 'node:crypto';

export interface VapidKeys {
  publicKey: string;
  privateKey: JsonWebKey;
}

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

const RECORD_SIZE = 4096;
const HEADER_SIZE = 86;
const TAG_SIZE = 16;

export const MAX_PUSH_PLAINTEXT = RECORD_SIZE - HEADER_SIZE - TAG_SIZE - 1;

export function createVapidKeys(): VapidKeys {
  const privateKey = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'jwk' });
  const publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(privateKey.x!, 'base64url'), Buffer.from(privateKey.y!, 'base64url')]);
  return { publicKey: publicKey.toString('base64url'), privateKey };
}

export function webPushDeviceId(endpoint: string): string {
  return createHash('sha256').update(endpoint).digest('base64url').slice(0, 22);
}

export function encryptPushPayload(plaintext: Buffer, keys: PushSubscriptionKeys): Buffer {
  const browserKey = Buffer.from(keys.p256dh, 'base64url');
  const ecdh = createECDH('prime256v1');
  const serverKey = ecdh.generateKeys();
  const salt = randomBytes(16);

  const ikm = hkdf(ecdh.computeSecret(browserKey), Buffer.from(keys.auth, 'base64url'), Buffer.concat([Buffer.from('WebPush: info\0'), browserKey, serverKey]), 32);
  const cek = hkdf(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12);

  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  // 0x02 marks the last record
  const sealed = Buffer.concat([cipher.update(Buffer.concat([plaintext, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);

  const header = Buffer.alloc(21);
  salt.copy(header);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(serverKey.length, 20);
  return Buffer.concat([header, serverKey, sealed]);
}

export function vapidAuthorization(endpoint: string, keys: VapidKeys, subject: string): string {
  const header = Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })).toString('base64url');
  const claims = Buffer.from(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })).toString('base64url');
  const signature = sign('sha256', Buffer.from(`${header}.${claims}`), { key: createPrivateKey({ key: keys.privateKey, format: 'jwk' }), dsaEncoding: 'ieee-p1363' });
  return `vapid t=${header}.${claims}.${signature.toString('base64url')}, k=${keys.publicKey}`;
}

function hkdf(ikm: Buffer, salt: Buffer, info: Buffer, length: number): Buffer {
  return Buffer.from(hkdfSync('sha256', ikm, salt, info, length));
}
