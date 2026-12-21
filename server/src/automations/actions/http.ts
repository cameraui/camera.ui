import { fetchSignal, readBytes } from '../utilities/fetch-bytes.js';

import type { ActionContext } from './types.js';

const MAX_BODY_BYTES = 10 * 1024 * 1024;
const MAX_JSON_VARIABLES = 100;

export async function actionHttp(ctx: ActionContext, data: Record<string, unknown>): Promise<void> {
  const url = ctx.resolve(data.url as string);
  const method = data.method as string;
  const body = ctx.resolve(data.body as string);
  const headers = Object.fromEntries(Object.entries((data.headers as Record<string, string>) ?? {}).map(([key, value]) => [key, ctx.resolve(value)]));

  const response = await fetch(url, {
    method,
    headers,
    body: ['POST', 'PUT', 'PATCH'].includes(method) ? body : undefined,
    signal: fetchSignal(ctx.signal),
  });

  if (!ctx.suppressVariableWrites) {
    ctx.variables.set('http.status', String(response.status));
    ctx.variables.set('previous.success', String(response.ok));

    const contentType = response.headers.get('content-type') ?? '';

    if (contentType.includes('image/') || contentType.includes('application/octet-stream')) {
      const buffer = await readBytes(response, MAX_BODY_BYTES);
      ctx.variables.set('http.body', buffer.toString('base64'));
      ctx.variables.set('http.base64', `data:${contentType};base64,${buffer.toString('base64')}`);
    } else {
      const text = (await readBytes(response, MAX_BODY_BYTES)).toString('utf8');
      ctx.variables.set('http.body', text);

      try {
        const json = JSON.parse(text);
        ctx.variables.set('http.json', text);
        if (typeof json === 'object' && json !== null) {
          for (const [key, value] of Object.entries(json).slice(0, MAX_JSON_VARIABLES)) {
            if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
              ctx.variables.set(`http.${key}`, String(value));
            }
          }
        }
      } catch {
        // not json
      }
    }
  } else {
    // an unread body keeps the connection
    await response.body?.cancel();
  }
}
