import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { connect } from 'node:tls';
import { Agent } from 'undici';

import { certificateFingerprint } from '../../services/config/move.js';

import type { DetailedPeerCertificate, TLSSocket } from 'node:tls';

const PRIVATE_ROOT_ERRORS = new Set(['SELF_SIGNED_CERT_IN_CHAIN', 'DEPTH_ZERO_SELF_SIGNED_CERT']);
const PEM_CERTIFICATE = /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g;

export class PinMismatchError extends Error {}

export async function connectPinned(host: string, port: number, fingerprint: string, timeoutMs: number): Promise<TLSSocket> {
  const socket = await connectUnverified(host, port, timeoutMs);
  if (presentsPinned(socket, fingerprint)) return socket;

  socket.destroy();
  throw new PinMismatchError(`${host}:${port} is not the server that created this code`);
}

export async function readPrivateIssuer(host: string, port: number, timeoutMs: number): Promise<string | undefined> {
  const socket = await connectUnverified(host, port, timeoutMs);
  const chain = socket.getPeerCertificate(true);
  const reason = String(socket.authorizationError ?? '');
  socket.destroy();

  if (!chain?.raw || !PRIVATE_ROOT_ERRORS.has(reason)) return undefined;
  const issuer = chain.issuerCertificate?.raw ? chain.issuerCertificate : chain;
  return certificateFingerprint(issuer.raw);
}

export function servedFingerprint(cert: string | Buffer, rootCertFile: string): string {
  const [served, ...chain] = (cert.toString().match(PEM_CERTIFICATE) ?? [cert]).map((pem) => new X509Certificate(pem));
  let candidates = chain;
  try {
    candidates = [new X509Certificate(readFileSync(rootCertFile)), ...chain];
  } catch {
    // no own CA to pin
  }
  const issuer = candidates.find((ca) => served.checkIssued(ca) && served.verify(ca.publicKey));
  return certificateFingerprint((issuer ?? served).raw);
}

export function pinnedAgent(fingerprint: string, timeoutMs: number): Agent {
  return new Agent({
    connect: (options, callback) => {
      connectPinned(unbracket(options.hostname), Number(options.port) || 443, fingerprint, timeoutMs).then(
        (socket) => callback(null, socket),
        (error: Error) => callback(error, null),
      );
    },
  });
}

function connectUnverified(host: string, port: number, timeoutMs: number): Promise<TLSSocket> {
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port, servername: isIP(host) ? undefined : host, rejectUnauthorized: false });
    const fail = (error: Error): void => {
      socket.destroy();
      reject(error);
    };

    socket.setTimeout(timeoutMs, () => fail(new Error(`${host}:${port} did not answer`)));
    socket.once('error', fail);
    socket.once('secureConnect', () => {
      socket.setTimeout(0);
      socket.off('error', fail);
      resolve(socket);
    });
  });
}

function presentsPinned(socket: TLSSocket, fingerprint: string): boolean {
  const chain = socket.getPeerCertificate(true);
  if (!chain?.raw) return false;
  if (certificateFingerprint(chain.raw) === fingerprint) return true;

  const leaf = new X509Certificate(chain.raw);
  const seen = new Set<DetailedPeerCertificate>([chain]);
  for (let cert = chain.issuerCertificate; cert && !seen.has(cert); cert = cert.issuerCertificate) {
    seen.add(cert);
    if (certificateFingerprint(cert.raw) !== fingerprint) continue;

    const ca = new X509Certificate(cert.raw);
    return leaf.checkIssued(ca) && leaf.verify(ca.publicKey);
  }
  return false;
}

function unbracket(host: string): string {
  return host.replace(/^\[(.*)\]$/, '$1');
}
