import { fetch } from 'undici';

import { outboundAgent } from '../../utils/outbound.js';

import type { Agent, RequestInit, Response } from 'undici';

const FETCH_TIMEOUT_MS = 30_000;

let agent: Agent | undefined;

export function fetchOutside(url: string, { signal, ...init }: Omit<RequestInit, 'signal'> & { signal?: AbortSignal }): Promise<Response> {
  const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  agent ??= outboundAgent();
  return fetch(url, { ...init, dispatcher: agent, signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
}

export async function readBytes(response: Response, maxBytes: number): Promise<Buffer> {
  const tooLarge = `${response.url} answered with more than ${maxBytes} bytes`;
  if (Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw new Error(tooLarge);
  }

  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    if (size > maxBytes) throw new Error(tooLarge);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function fetchBytes(url: string, maxBytes: number, signal?: AbortSignal): Promise<Buffer> {
  const response = await fetchOutside(url, { signal });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }
  return readBytes(response, maxBytes);
}
